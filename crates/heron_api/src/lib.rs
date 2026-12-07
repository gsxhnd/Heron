//! Management HTTP API for a single Heron node.
//!
//! Authenticated routes live under `/api/v1` and use a bearer token when one is
//! configured. `GET /health` and `GET /api/v1/system/health` stay open for probes.
//! `GET /metrics` exposes Prometheus text and follows the same bearer rule as the
//! management routes. `GET /api/v1/events` is a WebSocket that also accepts
//! `?token=` because browsers cannot set `Authorization` on the upgrade.
//! `GET /api/v1/openapi.json` serves the utoipa-generated OpenAPI document.

mod events;
mod openapi;
mod rules;

use std::future::Future;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use axum::Json;
use axum::Router;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, put};
use bytes::Bytes;
use chrono::{DateTime, SecondsFormat};
use heron_core::{Broker, ClientSnapshot, IncomingPublish, PublishError, QoS};
use heron_rules::RuleEngine;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sysinfo::{MINIMUM_CPU_UPDATE_INTERVAL, Pid, ProcessesToUpdate, System};
use utoipa::{IntoParams, OpenApi, ToSchema};

/// Static facts about this broker process, reported by `GET /api/v1/system/info`.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, ToSchema)]
pub struct BrokerInfo {
    /// Broker version.
    pub version: String,
    /// Durable storage kind: `memory` or `postgres`.
    pub storage: String,
    /// True when the process installed an authenticator. Whether anonymous
    /// clients are accepted then depends on that authenticator's configuration.
    pub authentication: bool,
    /// True when topic access is restricted by ACL rules.
    pub acl: bool,
    /// Listeners bound by this process.
    pub listeners: Vec<ListenerInfo>,
}

/// One listener bound by the broker process.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
pub struct ListenerInfo {
    /// `tcp`, `websocket`, `mqtts`, `wss` or `api`.
    pub kind: String,
    /// Socket address the listener is bound to.
    pub bind: String,
}

/// Host and process resource usage.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, ToSchema)]
pub struct ResourceUsage {
    /// CPU used by the broker process, as a percentage of one core.
    pub process_cpu_percent: f64,
    /// Resident memory of the broker process, in bytes.
    pub process_memory_bytes: u64,
    /// CPU used across the whole host, as a percentage.
    pub host_cpu_percent: f64,
    /// Memory in use across the whole host, in bytes.
    pub host_memory_used_bytes: u64,
    /// Total memory of the host, in bytes.
    pub host_memory_total_bytes: u64,
}

/// Samples [`ResourceUsage`] through sysinfo.
///
/// CPU percentages are computed between two refreshes, so they are only
/// meaningful once at least [`MINIMUM_CPU_UPDATE_INTERVAL`] has passed since the
/// previous one. [`ApiServer::serve`] refreshes once a second from a background
/// task; callers that arrive early refresh synchronously instead of reading a
/// never-sampled `System`.
#[derive(Debug)]
struct Resources {
    /// `None` when sysinfo could not initialise on this host; usage then reads as zero.
    inner: Mutex<Option<(System, Option<Instant>)>>,
}

impl Resources {
    fn new() -> Self {
        Self {
            inner: Mutex::new(System::new().ok().map(|system| (system, None))),
        }
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, Option<(System, Option<Instant>)>> {
        match self.inner.lock() {
            Ok(guard) => guard,
            Err(poisoned) => poisoned.into_inner(),
        }
    }

    /// Refresh unless the last sample is still fresh.
    fn refresh(&self) {
        let mut guard = self.lock();
        let Some((system, last)) = guard.as_mut() else {
            return;
        };
        if last.is_some_and(|at| at.elapsed() < MINIMUM_CPU_UPDATE_INTERVAL) {
            return;
        }
        system.refresh_cpu_all();
        system.refresh_memory();
        let pid = Pid::from_u32(std::process::id());
        system.refresh_processes(ProcessesToUpdate::Some(&[pid]), true);
        *last = Some(Instant::now());
    }

    /// Keep the samples fresh for one-second readings.
    async fn run(self: Arc<Self>) {
        let mut interval = tokio::time::interval(Duration::from_secs(1));
        interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            interval.tick().await;
            self.refresh();
        }
    }

    fn usage(&self) -> ResourceUsage {
        self.refresh();
        let guard = self.lock();
        let Some((system, _)) = guard.as_ref() else {
            return ResourceUsage {
                process_cpu_percent: 0.0,
                process_memory_bytes: 0,
                host_cpu_percent: 0.0,
                host_memory_used_bytes: 0,
                host_memory_total_bytes: 0,
            };
        };
        let process = system.process(Pid::from_u32(std::process::id()));
        ResourceUsage {
            process_cpu_percent: process.map_or(0.0, |process| f64::from(process.cpu_usage())),
            process_memory_bytes: process.map_or(0, sysinfo::Process::memory),
            host_cpu_percent: f64::from(system.global_cpu_usage()),
            host_memory_used_bytes: system.used_memory(),
            host_memory_total_bytes: system.total_memory(),
        }
    }
}

/// HTTP listener for the management API.
pub struct ApiServer {
    broker: Broker,
    engine: RuleEngine,
    token: Option<String>,
    info: BrokerInfo,
    resources: Arc<Resources>,
    listener: tokio::net::TcpListener,
}

impl ApiServer {
    /// Bind `addr`. `token` is the bearer secret; `None` leaves the API open.
    ///
    /// The rule engine is supplied by the caller so hooks stay installed even when
    /// the API itself is disabled. `info` describes the process for
    /// `GET /api/v1/system/info`.
    pub async fn bind(
        broker: Broker,
        engine: RuleEngine,
        addr: SocketAddr,
        token: Option<String>,
        info: BrokerInfo,
    ) -> std::io::Result<Self> {
        let listener = tokio::net::TcpListener::bind(addr).await?;
        Ok(Self {
            broker,
            engine,
            token,
            info,
            resources: Arc::new(Resources::new()),
            listener,
        })
    }

    /// Address after the kernel assigns a port.
    pub fn local_addr(&self) -> std::io::Result<SocketAddr> {
        self.listener.local_addr()
    }

    /// Serve until `shutdown` completes.
    pub async fn serve(
        self,
        shutdown: impl Future<Output = ()> + Send + 'static,
    ) -> std::io::Result<()> {
        let app = build_router(
            self.broker,
            self.engine,
            self.token,
            self.info,
            Arc::clone(&self.resources),
        );
        tokio::spawn(Arc::clone(&self.resources).run());
        axum::serve(self.listener, app)
            .with_graceful_shutdown(shutdown)
            .await
    }
}

/// Router used by [`ApiServer`] and tests.
///
/// The engine must already be installed on the broker (`install_hooks`) by the
/// owner; the router only exposes its CRUD API.
pub fn router(
    broker: Broker,
    engine: RuleEngine,
    token: Option<String>,
    info: BrokerInfo,
) -> Router {
    build_router(broker, engine, token, info, Arc::new(Resources::new()))
}

fn build_router(
    broker: Broker,
    engine: RuleEngine,
    token: Option<String>,
    info: BrokerInfo,
    resources: Arc<Resources>,
) -> Router {
    let state = AppState {
        broker,
        token,
        rules: engine,
        info,
        resources,
    };
    let protected = Router::new()
        .route("/metrics", get(metrics))
        .route("/api/v1/clients", get(list_clients))
        .route(
            "/api/v1/clients/{client_id}",
            get(get_client).delete(delete_client),
        )
        .route(
            "/api/v1/clients/{client_id}/session",
            delete(clear_client_session),
        )
        .route("/api/v1/topics", get(list_topics))
        .route("/api/v1/topics/{*path}", get(get_topic).post(publish_topic))
        .route("/api/v1/subscriptions", get(list_subscriptions))
        .route(
            "/api/v1/rules",
            get(rules::list_rules).post(rules::create_rule),
        )
        .route(
            "/api/v1/rules/{rule_id}",
            put(rules::update_rule).delete(rules::delete_rule),
        )
        .route("/api/v1/system/status", get(system_status))
        .route("/api/v1/system/info", get(system_info))
        .route("/api/v1/events", get(events::events))
        .route("/api/v1/openapi.json", get(openapi_json))
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            require_bearer,
        ))
        .with_state(state.clone());
    let open = Router::new()
        .route("/health", get(health))
        .route("/api/v1/system/health", get(system_health))
        .with_state(state);
    Router::new()
        .merge(open)
        .merge(protected)
        .layer(middleware::from_fn(cors))
}

#[derive(Clone)]
pub(crate) struct AppState {
    pub(crate) broker: Broker,
    pub(crate) token: Option<String>,
    pub(crate) rules: RuleEngine,
    pub(crate) info: BrokerInfo,
    pub(crate) resources: Arc<Resources>,
}

#[derive(Debug, Deserialize, IntoParams)]
struct ClientQuery {
    /// Page number, starting at 1.
    page: Option<u32>,
    /// Items per page, capped at 200.
    page_size: Option<u32>,
    /// Filter by connection state.
    connected: Option<bool>,
    /// Exact client identifier match.
    client_id: Option<String>,
    /// Filter by protocol level, 4 (MQTT 3.1.1) or 5 (MQTT 5.0).
    protocol: Option<u8>,
}

/// JSON body of `POST /api/v1/topics/{path}/publish`.
#[derive(Debug, Deserialize, ToSchema)]
struct PublishBody {
    /// Payload bytes, sent as UTF-8 text.
    payload: String,
    /// QoS level, 0, 1 or 2. Defaults to 0.
    #[serde(default)]
    qos: u8,
    /// Store the message as retained. Defaults to false.
    #[serde(default)]
    retain: bool,
}

async fn require_bearer(
    State(state): State<AppState>,
    request: axum::extract::Request,
    next: Next,
) -> Response {
    let Some(expected) = state.token.as_deref() else {
        return next.run(request).await;
    };
    let presented = presented_token(&request);
    match presented.as_deref() {
        Some(token) if constant_time_eq(token.as_bytes(), expected.as_bytes()) => {
            next.run(request).await
        }
        _ => error_response(
            StatusCode::UNAUTHORIZED,
            "unauthorized",
            "bearer token required",
        ),
    }
}

/// Liveness probe, kept open without authentication.
#[utoipa::path(
    get,
    path = "/health",
    tag = "system",
    responses(
        (status = 200, description = "Process is alive", body = openapi::Health),
    ),
)]
async fn health() -> Json<Value> {
    Json(json!({ "status": "ok" }))
}

/// Same probe as [`health`], mounted under `/api/v1/system/health`.
#[utoipa::path(
    get,
    path = "/api/v1/system/health",
    tag = "system",
    responses(
        (status = 200, description = "Process is alive", body = openapi::Health),
    ),
)]
async fn system_health() -> Json<Value> {
    Json(json!({ "status": "ok" }))
}

/// Prometheus text exposition of broker counters.
#[utoipa::path(
    get,
    path = "/metrics",
    tag = "metrics",
    responses(
        (
            status = 200,
            description = "Prometheus text exposition, version 0.0.4",
            content_type = "text/plain",
            body = String,
        ),
        (status = 401, description = "Bearer token missing or invalid", body = openapi::ApiErrorResponse),
    ),
)]
async fn metrics(State(state): State<AppState>) -> Response {
    let status = state.broker.status();
    let body = format!(
        "# HELP heron_uptime_seconds Seconds since the broker process started.\n\
         # TYPE heron_uptime_seconds gauge\n\
         heron_uptime_seconds {uptime}\n\
         # HELP heron_connections Current connected MQTT sessions.\n\
         # TYPE heron_connections gauge\n\
         heron_connections {connections}\n\
         # HELP heron_messages_received_total MQTT PUBLISH packets accepted.\n\
         # TYPE heron_messages_received_total counter\n\
         heron_messages_received_total {received}\n\
         # HELP heron_messages_sent_total MQTT PUBLISH packets queued to subscribers.\n\
         # TYPE heron_messages_sent_total counter\n\
         heron_messages_sent_total {sent}\n",
        uptime = status.uptime_secs,
        connections = status.connections,
        received = status.messages_received,
        sent = status.messages_sent,
    );
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "text/plain; version=0.0.4")],
        body,
    )
        .into_response()
}

/// Broker counters: uptime, connections and message totals.
#[utoipa::path(
    get,
    path = "/api/v1/system/status",
    tag = "system",
    responses(
        (status = 200, description = "Current counters", body = openapi::SystemStatus),
        (status = 401, description = "Bearer token missing or invalid", body = openapi::ApiErrorResponse),
    ),
)]
async fn system_status(State(state): State<AppState>) -> Json<Value> {
    let status = state.broker.status();
    let usage = state.resources.usage();
    Json(json!({
        "uptime": status.uptime_secs,
        "connections": status.connections,
        "sessions": status.sessions,
        "messages_received": status.messages_received,
        "messages_sent": status.messages_sent,
        "resources": usage,
    }))
}

/// Static facts about the process plus the limits the broker enforces.
#[utoipa::path(
    get,
    path = "/api/v1/system/info",
    tag = "system",
    responses(
        (status = 200, description = "Broker version, listeners, storage, security and limits", body = openapi::SystemInfo),
        (status = 401, description = "Bearer token missing or invalid", body = openapi::ApiErrorResponse),
    ),
)]
async fn system_info(State(state): State<AppState>) -> Json<Value> {
    let config = state.broker.config();
    Json(json!({
        "version": state.info.version,
        "storage": state.info.storage,
        "authentication": state.info.authentication,
        "acl": state.info.acl,
        "listeners": state.info.listeners,
        "limits": {
            "max_queued_messages": config.max_queued_messages,
            "receive_maximum": config.receive_maximum,
            "max_packet_size": config.max_packet_size,
        },
    }))
}

/// Paginated session list with optional filters.
#[utoipa::path(
    get,
    path = "/api/v1/clients",
    tag = "clients",
    params(ClientQuery),
    responses(
        (status = 200, description = "One page of sessions", body = openapi::ClientsPage),
        (status = 401, description = "Bearer token missing or invalid", body = openapi::ApiErrorResponse),
    ),
)]
async fn list_clients(
    State(state): State<AppState>,
    Query(query): Query<ClientQuery>,
) -> Json<Value> {
    let page = usize::try_from(query.page.unwrap_or(1).max(1)).unwrap_or(1);
    let page_size = usize::try_from(query.page_size.unwrap_or(20).max(1)).unwrap_or(20);
    let (total, clients) = state.broker.list_clients(
        query.connected,
        query.client_id.as_deref(),
        query.protocol,
        page,
        page_size,
    );
    let data: Vec<Value> = clients.iter().map(client_json).collect();
    Json(json!({
        "total": total,
        "page": page,
        "page_size": page_size,
        "data": data,
    }))
}

/// Fetch one session by client identifier.
#[utoipa::path(
    get,
    path = "/api/v1/clients/{client_id}",
    tag = "clients",
    params(("client_id", description = "Client identifier from CONNECT")),
    responses(
        (status = 200, description = "Session snapshot", body = openapi::ClientEnvelope),
        (status = 401, description = "Bearer token missing or invalid", body = openapi::ApiErrorResponse),
        (status = 404, description = "Unknown client", body = openapi::ApiErrorResponse),
    ),
)]
async fn get_client(State(state): State<AppState>, Path(client_id): Path<String>) -> Response {
    match state.broker.client(&client_id) {
        Some(client) => Json(json!({
            "data": client_json(&client),
            "error": null,
        }))
        .into_response(),
        None => error_response(StatusCode::NOT_FOUND, "not_found", "resource not found"),
    }
}

/// Ask a connected client to disconnect. Offline sessions answer 404.
#[utoipa::path(
    delete,
    path = "/api/v1/clients/{client_id}",
    tag = "clients",
    params(("client_id", description = "Client identifier from CONNECT")),
    responses(
        (status = 200, description = "Disconnect requested", body = openapi::DisconnectedEnvelope),
        (status = 401, description = "Bearer token missing or invalid", body = openapi::ApiErrorResponse),
        (status = 404, description = "Client is not connected", body = openapi::ApiErrorResponse),
    ),
)]
async fn delete_client(State(state): State<AppState>, Path(client_id): Path<String>) -> Response {
    if !state.broker.disconnect_client(&client_id) {
        return error_response(StatusCode::NOT_FOUND, "not_found", "resource not found");
    }
    Json(json!({
        "data": { "client_id": client_id, "disconnected": true },
        "error": null,
    }))
    .into_response()
}

/// Forget a session: subscriptions, queued and inflight messages and any will.
///
/// A connected client is disconnected first. Offline sessions answer 404 to
/// `DELETE /api/v1/clients/{client_id}` but are still cleared here.
#[utoipa::path(
    delete,
    path = "/api/v1/clients/{client_id}/session",
    tag = "clients",
    params(("client_id", description = "Client identifier from CONNECT")),
    responses(
        (status = 200, description = "Session cleared", body = openapi::SessionClearedEnvelope),
        (status = 401, description = "Bearer token missing or invalid", body = openapi::ApiErrorResponse),
        (status = 404, description = "No such session", body = openapi::ApiErrorResponse),
        (status = 500, description = "The clear could not be persisted", body = openapi::ApiErrorResponse),
    ),
)]
async fn clear_client_session(
    State(state): State<AppState>,
    Path(client_id): Path<String>,
) -> Response {
    match state.broker.clear_session(&client_id).await {
        Ok(true) => Json(json!({
            "data": { "client_id": client_id, "cleared": true },
            "error": null,
        }))
        .into_response(),
        Ok(false) => error_response(StatusCode::NOT_FOUND, "not_found", "resource not found"),
        Err(_) => error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal",
            "session cleared but storage write failed",
        ),
    }
}

/// Topic detail, including the retained payload when one is stored.
#[utoipa::path(
    get,
    path = "/api/v1/topics/{path}",
    tag = "topics",
    params(("path", description = "Topic name; use `{*path}` wildcards for topics with slashes")),
    responses(
        (status = 200, description = "Topic detail with retained payload", body = openapi::TopicEnvelope),
        (status = 401, description = "Bearer token missing or invalid", body = openapi::ApiErrorResponse),
        (status = 404, description = "Unknown or reserved path", body = openapi::ApiErrorResponse),
    ),
)]
async fn get_topic(State(state): State<AppState>, Path(path): Path<String>) -> Response {
    if path.is_empty() || path.ends_with("/publish") {
        return error_response(StatusCode::NOT_FOUND, "not_found", "resource not found");
    }
    let Some(topic) = state
        .broker
        .list_topics()
        .into_iter()
        .find(|topic| topic.topic == path)
    else {
        return error_response(StatusCode::NOT_FOUND, "not_found", "resource not found");
    };
    let retained = state.broker.retained(&topic.topic);
    let (payload_text, payload_hex, qos) = match retained {
        Some(message) => {
            let text = std::str::from_utf8(&message.payload)
                .ok()
                .map(str::to_owned);
            (text, Some(hex_encode(&message.payload)), Some(message.qos))
        }
        None => (None, None, None),
    };
    Json(json!({
        "data": {
            "topic": topic.topic,
            "subscribers": topic.subscribers,
            "retained": topic.retained,
            "messages": topic.messages,
            "payload_text": payload_text,
            "payload_hex": payload_hex,
            "qos": qos,
        },
        "error": null,
    }))
    .into_response()
}

/// Every topic that has at least one subscriber or a retained message.
#[utoipa::path(
    get,
    path = "/api/v1/topics",
    tag = "topics",
    responses(
        (status = 200, description = "Topic list", body = openapi::TopicsEnvelope),
        (status = 401, description = "Bearer token missing or invalid", body = openapi::ApiErrorResponse),
    ),
)]
async fn list_topics(State(state): State<AppState>) -> Json<Value> {
    let data: Vec<Value> = state
        .broker
        .list_topics()
        .into_iter()
        .map(|topic| {
            json!({
                "topic": topic.topic,
                "subscribers": topic.subscribers,
                "retained": topic.retained,
                "messages": topic.messages,
            })
        })
        .collect();
    Json(json!({ "data": data, "error": null }))
}

/// Every active subscription across all sessions.
#[utoipa::path(
    get,
    path = "/api/v1/subscriptions",
    tag = "subscriptions",
    responses(
        (status = 200, description = "Subscription list", body = openapi::SubscriptionsEnvelope),
        (status = 401, description = "Bearer token missing or invalid", body = openapi::ApiErrorResponse),
    ),
)]
async fn list_subscriptions(State(state): State<AppState>) -> Json<Value> {
    let data: Vec<Value> = state
        .broker
        .list_subscriptions()
        .into_iter()
        .map(|subscription| {
            json!({
                "client_id": subscription.client_id,
                "topic": subscription.topic,
                "qos": subscription.qos,
            })
        })
        .collect();
    Json(json!({ "data": data, "error": null }))
}

/// Publish a message through the broker as the administrator.
///
/// The route matches `/api/v1/topics/{path}/publish`; the topic name is the
/// request path without the `/publish` suffix.
#[utoipa::path(
    post,
    path = "/api/v1/topics/{path}/publish",
    tag = "topics",
    request_body(content = PublishBody, description = "Payload and delivery options"),
    params(("path", description = "Topic name followed by /publish")),
    responses(
        (status = 200, description = "Message accepted", body = openapi::PublishEnvelope),
        (status = 400, description = "Invalid JSON body, empty topic or QoS", body = openapi::ApiErrorResponse),
        (status = 401, description = "Bearer token missing or invalid", body = openapi::ApiErrorResponse),
        (status = 404, description = "Path does not end in /publish", body = openapi::ApiErrorResponse),
    ),
)]
async fn publish_topic(
    State(state): State<AppState>,
    Path(path): Path<String>,
    body: Result<Json<PublishBody>, axum::extract::rejection::JsonRejection>,
) -> Response {
    let Json(body) = match body {
        Ok(body) => body,
        Err(_) => {
            return error_response(StatusCode::BAD_REQUEST, "bad_request", "invalid JSON body");
        }
    };
    let Some(topic) = path.strip_suffix("/publish") else {
        return error_response(StatusCode::NOT_FOUND, "not_found", "resource not found");
    };
    let topic = topic.trim_end_matches('/');
    if topic.is_empty() {
        return error_response(StatusCode::BAD_REQUEST, "bad_request", "topic is empty");
    }
    let Ok(qos) = QoS::try_from(body.qos) else {
        return error_response(
            StatusCode::BAD_REQUEST,
            "bad_request",
            "qos must be 0, 1, or 2",
        );
    };
    let publish = IncomingPublish {
        topic: topic.to_owned(),
        payload: Bytes::from(body.payload.into_bytes()),
        qos,
        retain: body.retain,
        packet_id: None,
    };
    match state.broker.publish_admin(publish).await {
        Ok(()) => Json(json!({
            "data": { "topic": topic, "qos": body.qos, "retain": body.retain },
            "error": null,
        }))
        .into_response(),
        Err(PublishError::InvalidTopic) => {
            error_response(StatusCode::BAD_REQUEST, "bad_request", "invalid topic")
        }
        Err(_) => error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal",
            "publish failed",
        ),
    }
}

fn client_json(client: &ClientSnapshot) -> Value {
    json!({
        "client_id": client.client_id,
        "protocol_version": client.protocol_version,
        "ip_address": ip_address(client.peer.as_deref()),
        "connected": client.connected,
        "connected_at": client.connected_at_ms.and_then(rfc3339),
        "username": client.username,
        "keep_alive": client.keep_alive,
        "clean_start": client.clean_start,
        "session_expiry": client.session_expiry,
        "queued_messages": client.queued_messages,
        "inflight_messages": client.inflight_messages,
    })
}

fn ip_address(peer: Option<&str>) -> Option<String> {
    let peer = peer?;
    peer.parse::<SocketAddr>()
        .ok()
        .map(|addr| addr.ip().to_string())
        .or_else(|| Some(peer.to_owned()))
}

fn rfc3339(millis: i64) -> Option<String> {
    DateTime::from_timestamp_millis(millis)
        .map(|time| time.to_rfc3339_opts(SecondsFormat::Secs, true))
}

pub(crate) fn error_response(status: StatusCode, code: &'static str, message: &str) -> Response {
    (
        status,
        Json(json!({
            "data": null,
            "error": { "code": code, "message": message },
        })),
    )
        .into_response()
}

/// Machine-readable OpenAPI document for this API.
///
/// The document version follows the crate version. utoipa 6 emits OpenAPI 3.1 by default.
#[utoipa::path(
    get,
    path = "/api/v1/openapi.json",
    tag = "system",
    responses(
        (status = 200, description = "OpenAPI 3.1 document describing this API"),
        (status = 401, description = "Bearer token missing or invalid", body = openapi::ApiErrorResponse),
    ),
)]
async fn openapi_json() -> Json<utoipa::openapi::OpenApi> {
    let mut doc = openapi::ApiDoc::openapi();
    doc.info.version = env!("CARGO_PKG_VERSION").to_owned();
    Json(doc)
}

fn presented_token(request: &axum::extract::Request) -> Option<String> {
    if let Some(token) = request
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
    {
        return Some(token.to_owned());
    }
    if request.uri().path() == "/api/v1/events" {
        return request
            .uri()
            .query()
            .and_then(|query| query_value(query, "token"));
    }
    None
}

fn query_value(query: &str, key: &str) -> Option<String> {
    query.split('&').find_map(|pair| {
        let (name, value) = pair.split_once('=').unwrap_or((pair, ""));
        if name == key {
            Some(percent_decode(value))
        } else {
            None
        }
    })
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%'
            && let Some(high) = index.checked_add(1).and_then(|next| bytes.get(next))
            && let Some(low) = index.checked_add(2).and_then(|next| bytes.get(next))
            && let Some(high) = hex_value(*high)
            && let Some(low) = hex_value(*low)
        {
            out.push((high << 4) | low);
            index += 3;
            continue;
        }
        out.push(if bytes[index] == b'+' {
            b' '
        } else {
            bytes[index]
        });
        index += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_value(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

fn hex_encode(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len().saturating_mul(2));
    for byte in bytes {
        out.push(HEX[usize::from(byte >> 4)] as char);
        out.push(HEX[usize::from(byte & 0x0f)] as char);
    }
    out
}

async fn cors(request: axum::extract::Request, next: Next) -> Response {
    if request.method() == Method::OPTIONS {
        let mut headers = HeaderMap::new();
        apply_cors(&mut headers);
        return (StatusCode::NO_CONTENT, headers).into_response();
    }
    let mut response = next.run(request).await;
    apply_cors(response.headers_mut());
    response
}

fn apply_cors(headers: &mut HeaderMap) {
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_ORIGIN,
        HeaderValue::from_static("*"),
    );
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_METHODS,
        HeaderValue::from_static("GET, POST, PUT, DELETE, OPTIONS"),
    );
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_HEADERS,
        HeaderValue::from_static("authorization, content-type"),
    );
    headers.insert(
        header::ACCESS_CONTROL_MAX_AGE,
        HeaderValue::from_static("600"),
    );
}

fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    if left.len() != right.len() {
        return false;
    }
    let mut diff = 0u8;
    for (left, right) in left.iter().zip(right) {
        diff |= left ^ right;
    }
    diff == 0
}
