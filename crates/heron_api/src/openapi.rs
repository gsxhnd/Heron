//! OpenAPI document for the management API.
//!
//! Handler functions are annotated with `#[utoipa::path]`; the JSON shapes are
//! mirrored here as documentation-only schemas because the handlers build
//! `serde_json` values directly. When a response shape changes, update the
//! matching schema in this file together with the handler.
#![expect(
    dead_code,
    reason = "schemas document the JSON wire format; handlers build serde_json values directly"
)]

use serde_json::Value;
use utoipa::{OpenApi, ToSchema};

/// Generates the OpenAPI document served at `GET /api/v1/openapi.json`.
#[derive(OpenApi)]
#[openapi(
    info(
        title = "Heron Management API",
        description = "Single-node Heron broker management API: clients, topics, \
            subscriptions, rules, system status, Prometheus metrics and a \
            WebSocket event stream.",
    ),
    paths(
        crate::health,
        crate::system_health,
        crate::metrics,
        crate::openapi_json,
        crate::list_clients,
        crate::get_client,
        crate::delete_client,
        crate::clear_client_session,
        crate::system_info,
        crate::list_topics,
        crate::get_topic,
        crate::publish_topic,
        crate::list_subscriptions,
        crate::system_status,
        crate::events::events,
        crate::rules::list_rules,
        crate::rules::create_rule,
        crate::rules::update_rule,
        crate::rules::delete_rule,
    ),
    components(schemas(
        Health,
        SystemStatus,
        SystemInfo,
        Limits,
        crate::BrokerInfo,
        crate::ListenerInfo,
        crate::ResourceUsage,
        ClientDto,
        ClientsPage,
        ClientEnvelope,
        DisconnectedDto,
        DisconnectedEnvelope,
        SessionClearedDto,
        SessionClearedEnvelope,
        TopicDto,
        TopicDetail,
        TopicsEnvelope,
        TopicEnvelope,
        SubscriptionDto,
        SubscriptionsEnvelope,
        crate::PublishBody,
        PublishAck,
        PublishEnvelope,
        RuleInputDto,
        RuleRecordDto,
        RuleDeletedDto,
        RuleListEnvelope,
        RuleEnvelope,
        RuleDeletedEnvelope,
        ApiError,
        ApiErrorResponse,
        EventSnapshot,
        EventClientNotice,
    )),
    tags(
        (name = "system", description = "Health, broker status and the OpenAPI document"),
        (name = "clients", description = "Session listing, inspection and disconnect"),
        (name = "topics", description = "Topic tree, retained messages and admin publish"),
        (name = "subscriptions", description = "Active subscription listing"),
        (name = "rules", description = "Rule engine configuration"),
        (name = "metrics", description = "Prometheus text exposition"),
        (name = "events", description = "WebSocket snapshots and client notices"),
    )
)]
pub(crate) struct ApiDoc;

// ---------------------------------------------------------------------------
// Shared shapes
// ---------------------------------------------------------------------------

/// Field surfaced by every JSON response; `null` on success.
#[derive(ToSchema)]
pub(crate) struct ApiError {
    /// Stable machine-readable error code, for example `not_found`.
    pub code: String,
    /// Human-readable description.
    pub message: String,
}

/// Shape returned by the error helpers: `data` is always `null`.
#[derive(ToSchema)]
pub(crate) struct ApiErrorResponse {
    /// Always `null` on errors.
    pub data: Value,
    /// Error details.
    pub error: ApiError,
}

// ---------------------------------------------------------------------------
// System
// ---------------------------------------------------------------------------

#[derive(ToSchema)]
pub(crate) struct Health {
    /// Always `ok` while the process serves requests.
    pub status: String,
}

#[derive(ToSchema)]
pub(crate) struct SystemStatus {
    /// Seconds since the broker opened.
    pub uptime: u64,
    /// Sessions with a live connection.
    pub connections: u64,
    /// Sessions resident in memory, including offline persistent sessions.
    pub sessions: u64,
    /// PUBLISH packets accepted from clients and the management API.
    pub messages_received: u64,
    /// PUBLISH packets queued toward subscribers.
    pub messages_sent: u64,
    /// Host and process resource usage.
    pub resources: crate::ResourceUsage,
}

/// Response of `GET /api/v1/system/info`.
#[derive(ToSchema)]
pub(crate) struct SystemInfo {
    /// Broker version.
    pub version: String,
    /// Durable storage kind: `memory` or `postgres`.
    pub storage: String,
    /// True when the process installed an authenticator.
    pub authentication: bool,
    /// True when topic access is restricted by ACL rules.
    pub acl: bool,
    /// Listeners bound by this process.
    pub listeners: Vec<crate::ListenerInfo>,
    /// Limits the broker applies to every session.
    pub limits: Limits,
}

/// Session limits from `heron_core::BrokerConfig`.
#[derive(ToSchema)]
pub(crate) struct Limits {
    /// Maximum QoS 0 plus unacked QoS 1/2 messages queued for one session.
    pub max_queued_messages: usize,
    /// Advertised server receive maximum.
    pub receive_maximum: u16,
    /// Default maximum packet size advertised to clients, in bytes.
    pub max_packet_size: u32,
}

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------

// `ClientQuery` lives next to its handler in `lib.rs` and derives `IntoParams`
// there so the path macro can document the query parameters.

#[derive(ToSchema)]
pub(crate) struct ClientDto {
    /// Client identifier from CONNECT.
    pub client_id: String,
    /// Protocol level, 4 or 5.
    pub protocol_version: u8,
    /// Peer IP address without the port, when known.
    pub ip_address: Option<String>,
    /// True while a connection owns the session.
    pub connected: bool,
    /// RFC 3339 timestamp of the current connection.
    pub connected_at: Option<String>,
    /// Authenticated username; absent for anonymous clients.
    pub username: Option<String>,
    /// Keep-alive seconds from CONNECT.
    pub keep_alive: u16,
    /// MQTT 3.1.1 Clean Session or MQTT 5.0 Clean Start.
    pub clean_start: bool,
    /// Session expiry interval in seconds; `0` ends the session on disconnect.
    pub session_expiry: Option<u32>,
    /// Messages not yet written to the connection.
    pub queued_messages: usize,
    /// QoS 1 and 2 messages written and awaiting acknowledgement.
    pub inflight_messages: usize,
}

#[derive(ToSchema)]
pub(crate) struct ClientsPage {
    /// Total number of sessions matching the filters.
    pub total: usize,
    /// Current page number, starting at 1.
    pub page: usize,
    /// Requested page size.
    pub page_size: usize,
    /// Sessions on this page.
    pub data: Vec<ClientDto>,
}

#[derive(ToSchema)]
pub(crate) struct ClientsEnvelope {
    /// Page of sessions.
    pub data: Vec<ClientDto>,
    /// Always `null` on success.
    pub error: Option<ApiError>,
}

/// Success envelope of `GET /api/v1/clients/{client_id}`.
#[derive(ToSchema)]
pub(crate) struct ClientEnvelope {
    /// Session snapshot.
    pub data: Option<ClientDto>,
    /// Always `null` on success.
    pub error: Option<ApiError>,
}

#[derive(ToSchema)]
pub(crate) struct DisconnectedDto {
    /// Client identifier that was asked to disconnect.
    pub client_id: String,
    /// Always `true` after a successful disconnect.
    pub disconnected: bool,
}

#[derive(ToSchema)]
pub(crate) struct DisconnectedEnvelope {
    /// Disconnect acknowledgement.
    pub data: Option<DisconnectedDto>,
    /// Always `null` on success.
    pub error: Option<ApiError>,
}

#[derive(ToSchema)]
pub(crate) struct SessionClearedDto {
    /// Client identifier whose session was cleared.
    pub client_id: String,
    /// Always `true` after a successful clear.
    pub cleared: bool,
}

/// Success envelope of `DELETE /api/v1/clients/{client_id}/session`.
#[derive(ToSchema)]
pub(crate) struct SessionClearedEnvelope {
    /// Clear acknowledgement.
    pub data: Option<SessionClearedDto>,
    /// Always `null` on success.
    pub error: Option<ApiError>,
}

// ---------------------------------------------------------------------------
// Topics and subscriptions
// ---------------------------------------------------------------------------

#[derive(ToSchema)]
pub(crate) struct TopicDto {
    /// Topic name.
    pub topic: String,
    /// Number of active subscription filters matching the topic.
    pub subscribers: usize,
    /// True when a retained message is stored at the topic.
    pub retained: bool,
    /// Publications matched by the filter since the broker opened; 0 for
    /// retained-only topics.
    pub messages: u64,
}

#[derive(ToSchema)]
pub(crate) struct TopicsEnvelope {
    /// Topic entries.
    pub data: Vec<TopicDto>,
    /// Always `null` on success.
    pub error: Option<ApiError>,
}

#[derive(ToSchema)]
pub(crate) struct TopicDetail {
    /// Topic name.
    pub topic: String,
    /// Number of active subscription filters matching the topic.
    pub subscribers: usize,
    /// True when a retained message is stored at the topic.
    pub retained: bool,
    /// Publications matched by the filter since the broker opened; 0 for
    /// retained-only topics.
    pub messages: u64,
    /// Retained payload as UTF-8 text, when decodable.
    pub payload_text: Option<String>,
    /// Retained payload as lowercase hex.
    pub payload_hex: Option<String>,
    /// QoS level of the retained message.
    pub qos: Option<u8>,
}

#[derive(ToSchema)]
pub(crate) struct TopicEnvelope {
    /// Topic detail with retained payload.
    pub data: Option<TopicDetail>,
    /// Always `null` on success.
    pub error: Option<ApiError>,
}

#[derive(ToSchema)]
pub(crate) struct SubscriptionDto {
    /// Client identifier holding the subscription.
    pub client_id: String,
    /// Subscription filter, may contain `+` and `#` wildcards.
    pub topic: String,
    /// Granted QoS level, 0, 1 or 2.
    pub qos: u8,
}

#[derive(ToSchema)]
pub(crate) struct SubscriptionsEnvelope {
    /// Active subscriptions across all sessions.
    pub data: Vec<SubscriptionDto>,
    /// Always `null` on success.
    pub error: Option<ApiError>,
}

// ---------------------------------------------------------------------------
// Admin publish
// ---------------------------------------------------------------------------

#[derive(ToSchema)]
pub(crate) struct PublishAck {
    /// Topic the message was published to.
    pub topic: String,
    /// Requested QoS level, 0, 1 or 2.
    pub qos: u8,
    /// Whether the message was stored as retained.
    pub retain: bool,
}

#[derive(ToSchema)]
pub(crate) struct PublishEnvelope {
    /// Publish acknowledgement.
    pub data: Option<PublishAck>,
    /// Always `null` on success.
    pub error: Option<ApiError>,
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

#[derive(ToSchema)]
pub(crate) struct RuleInputDto {
    /// Unique rule name, 1 to 255 characters.
    pub name: String,
    /// Optional description, at most 2000 characters.
    pub description: Option<String>,
    /// Defaults to enabled.
    pub enabled: bool,
    /// Higher values run first.
    pub priority: i32,
    /// MQTT topic filter, including `$events/...` lifecycle topics.
    pub topic_filter: String,
    /// Condition object: `null`, `{"sql":"..."}`, `{"all":[...]}` or `{"any":[...]}`.
    pub conditions: Value,
    /// Action array, for example `log`, `drop`, `reject`, `republish`,
    /// `transform` or `webhook`.
    pub actions: Value,
}

#[derive(ToSchema)]
pub(crate) struct RuleRecordDto {
    /// Identifier assigned by the engine.
    pub id: u64,
    /// Unique rule name.
    pub name: String,
    /// Optional description.
    pub description: Option<String>,
    /// Disabled rules stay stored and do not run.
    pub enabled: bool,
    /// Higher values run first.
    pub priority: i32,
    /// MQTT topic filter, including `$events/...` lifecycle topics.
    pub topic_filter: String,
    /// Condition object: `null`, `{"sql":"..."}`, `{"all":[...]}` or `{"any":[...]}`.
    pub conditions: Value,
    /// Action objects.
    pub actions: Value,
    /// RFC 3339 timestamp.
    pub created_at: String,
    /// RFC 3339 timestamp.
    pub updated_at: String,
}

#[derive(ToSchema)]
pub(crate) struct RuleDeletedDto {
    /// Identifier of the removed rule.
    pub id: u64,
    /// Always `true` after a successful delete.
    pub deleted: bool,
}

/// Success envelope of `GET /api/v1/rules`; `data` carries every rule.
#[derive(ToSchema)]
pub(crate) struct RuleListEnvelope {
    /// All configured rules.
    pub data: Vec<RuleRecordDto>,
    /// Always `null` on success.
    pub error: Option<ApiError>,
    /// Always `active`: the same engine is installed on the broker.
    pub engine: String,
}

/// Success envelope of `POST /api/v1/rules` and `PUT /api/v1/rules/{rule_id}`.
#[derive(ToSchema)]
pub(crate) struct RuleEnvelope {
    /// Stored rule.
    pub data: Option<RuleRecordDto>,
    /// Always `null` on success.
    pub error: Option<ApiError>,
    /// Always `active`: the same engine is installed on the broker.
    pub engine: String,
}

/// Success envelope of `DELETE /api/v1/rules/{rule_id}`.
#[derive(ToSchema)]
pub(crate) struct RuleDeletedEnvelope {
    /// Delete acknowledgement.
    pub data: Option<RuleDeletedDto>,
    /// Always `null` on success.
    pub error: Option<ApiError>,
    /// Always `active`: the same engine is installed on the broker.
    pub engine: String,
}

// ---------------------------------------------------------------------------
// WebSocket events
// ---------------------------------------------------------------------------

#[derive(ToSchema)]
pub(crate) struct EventSnapshot {
    /// Always `snapshot` for this message kind.
    #[serde(rename = "type")]
    pub kind: String,
    /// Seconds since the broker opened.
    pub uptime: u64,
    /// Sessions with a live connection.
    pub connections: u64,
    /// Sessions resident in memory, including offline persistent sessions.
    pub sessions: u64,
    /// PUBLISH packets accepted so far.
    pub messages_received: u64,
    /// PUBLISH packets queued so far.
    pub messages_sent: u64,
    /// Receive rate of the last interval, messages per second.
    pub receive_per_sec: f64,
    /// Send rate of the last interval, messages per second.
    pub send_per_sec: f64,
    /// Number of topics in the tree.
    pub topics: usize,
    /// Number of active subscriptions.
    pub subscriptions: usize,
    /// Host and process resource usage.
    pub resources: crate::ResourceUsage,
}

#[derive(ToSchema)]
pub(crate) struct EventClientNotice {
    /// Always `client` for this message kind.
    #[serde(rename = "type")]
    pub kind: String,
    /// `connected` or `disconnected`.
    pub action: String,
    /// Affected client identifier.
    pub client_id: String,
    /// Protocol level; present on `connected` notices only.
    pub protocol_version: Option<u8>,
}
