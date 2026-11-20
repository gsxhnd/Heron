//! Rule configuration backed by [`heron_rules::RuleEngine`].
//!
//! The engine is supplied by the broker owner; records persist through
//! [`heron_core::Storage`] when one is attached to the engine. Successful
//! responses include `"engine": "active"` because the same engine is installed
//! on the broker.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use heron_rules::{RuleError, RuleInput};
use serde_json::{Value, json};

use crate::{AppState, error_response};

/// List every configured rule.
#[utoipa::path(
    get,
    path = "/api/v1/rules",
    tag = "rules",
    responses(
        (status = 200, description = "All rules", body = crate::openapi::RuleListEnvelope),
        (status = 401, description = "Bearer token missing or invalid", body = crate::openapi::ApiErrorResponse),
    ),
)]
pub(crate) async fn list_rules(State(state): State<AppState>) -> Response {
    rule_ok(json!(state.rules.list()))
}

/// Create a rule and install it on the engine.
#[utoipa::path(
    post,
    path = "/api/v1/rules",
    tag = "rules",
    request_body(content = crate::openapi::RuleInputDto, description = "Rule definition"),
    responses(
        (status = 200, description = "Stored rule", body = crate::openapi::RuleEnvelope),
        (status = 400, description = "Invalid JSON body or rule definition", body = crate::openapi::ApiErrorResponse),
        (status = 401, description = "Bearer token missing or invalid", body = crate::openapi::ApiErrorResponse),
    ),
)]
pub(crate) async fn create_rule(
    State(state): State<AppState>,
    body: Result<Json<RuleInput>, axum::extract::rejection::JsonRejection>,
) -> Response {
    let Json(body) = match body {
        Ok(body) => body,
        Err(_) => {
            return error_response(StatusCode::BAD_REQUEST, "bad_request", "invalid JSON body");
        }
    };
    match state.rules.insert(body) {
        Ok(rule) => rule_ok(json!(rule)),
        Err(err) => rule_err(err),
    }
}

/// Replace an existing rule by identifier.
#[utoipa::path(
    put,
    path = "/api/v1/rules/{rule_id}",
    tag = "rules",
    request_body(content = crate::openapi::RuleInputDto, description = "New rule definition"),
    params(("rule_id", description = "Numeric rule identifier")),
    responses(
        (status = 200, description = "Updated rule", body = crate::openapi::RuleEnvelope),
        (status = 400, description = "Invalid rule id, JSON body or rule definition", body = crate::openapi::ApiErrorResponse),
        (status = 401, description = "Bearer token missing or invalid", body = crate::openapi::ApiErrorResponse),
        (status = 404, description = "Unknown rule", body = crate::openapi::ApiErrorResponse),
    ),
)]
pub(crate) async fn update_rule(
    State(state): State<AppState>,
    Path(rule_id): Path<String>,
    body: Result<Json<RuleInput>, axum::extract::rejection::JsonRejection>,
) -> Response {
    let Ok(rule_id) = rule_id.parse::<u64>() else {
        return error_response(StatusCode::BAD_REQUEST, "bad_request", "invalid rule id");
    };
    let Json(body) = match body {
        Ok(body) => body,
        Err(_) => {
            return error_response(StatusCode::BAD_REQUEST, "bad_request", "invalid JSON body");
        }
    };
    match state.rules.update(rule_id, body) {
        Ok(rule) => rule_ok(json!(rule)),
        Err(err) => rule_err(err),
    }
}

/// Remove a rule by identifier.
#[utoipa::path(
    delete,
    path = "/api/v1/rules/{rule_id}",
    tag = "rules",
    params(("rule_id", description = "Numeric rule identifier")),
    responses(
        (status = 200, description = "Rule removed", body = crate::openapi::RuleDeletedEnvelope),
        (status = 400, description = "Invalid rule id", body = crate::openapi::ApiErrorResponse),
        (status = 401, description = "Bearer token missing or invalid", body = crate::openapi::ApiErrorResponse),
        (status = 404, description = "Unknown rule", body = crate::openapi::ApiErrorResponse),
    ),
)]
pub(crate) async fn delete_rule(
    State(state): State<AppState>,
    Path(rule_id): Path<String>,
) -> Response {
    let Ok(rule_id) = rule_id.parse::<u64>() else {
        return error_response(StatusCode::BAD_REQUEST, "bad_request", "invalid rule id");
    };
    match state.rules.delete(rule_id) {
        Ok(()) => rule_ok(json!({ "id": rule_id, "deleted": true })),
        Err(err) => rule_err(err),
    }
}

fn rule_err(err: RuleError) -> Response {
    match err {
        RuleError::NotFound => {
            error_response(StatusCode::NOT_FOUND, "not_found", "resource not found")
        }
        RuleError::Invalid(message) => {
            error_response(StatusCode::BAD_REQUEST, "bad_request", &message)
        }
    }
}

fn rule_ok(data: Value) -> Response {
    Json(json!({
        "data": data,
        "error": null,
        "engine": "active",
    }))
    .into_response()
}
