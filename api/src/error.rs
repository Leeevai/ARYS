//! One error type for every endpoint, rendered as `{ "ok": false, "error": "..." }`.

use axum::{
    Json,
    http::{HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
};
use serde_json::json;

pub enum ApiError {
    BadRequest(String),
    Unauthorized,
    /// 401 with a specific message (e.g. wrong password)
    Auth(&'static str),
    Forbidden(&'static str),
    NotFound,
    Conflict(&'static str),
    TooMany,
    TooLarge,
    Internal(String),
}

pub type ApiResult<T = Response> = Result<T, ApiError>;

pub fn bad(msg: impl Into<String>) -> ApiError {
    ApiError::BadRequest(msg.into())
}

impl From<worker::Error> for ApiError {
    fn from(e: worker::Error) -> Self {
        ApiError::Internal(e.to_string())
    }
}

impl From<worker::kv::KvError> for ApiError {
    fn from(e: worker::kv::KvError) -> Self {
        ApiError::Internal(e.to_string())
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, msg) = match self {
            ApiError::BadRequest(m) => (StatusCode::BAD_REQUEST, m),
            ApiError::Unauthorized => (StatusCode::UNAUTHORIZED, "Please sign in".into()),
            ApiError::Auth(m) => (StatusCode::UNAUTHORIZED, m.into()),
            ApiError::Forbidden(m) => (StatusCode::FORBIDDEN, m.into()),
            ApiError::NotFound => (StatusCode::NOT_FOUND, "Not found".into()),
            ApiError::Conflict(m) => (StatusCode::CONFLICT, m.into()),
            ApiError::TooMany => (
                StatusCode::TOO_MANY_REQUESTS,
                "Too many attempts. Please wait a few minutes.".into(),
            ),
            ApiError::TooLarge => (
                StatusCode::PAYLOAD_TOO_LARGE,
                "That file is too large".into(),
            ),
            ApiError::Internal(m) => {
                worker::console_error!("internal error: {m}");
                (StatusCode::INTERNAL_SERVER_ERROR, "Server error".into())
            }
        };
        let mut res = (status, Json(json!({ "ok": false, "error": msg }))).into_response();
        res.headers_mut()
            .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
        res
    }
}

/// `200 { ... }` with `cache-control: no-store`.
pub fn ok_json(body: serde_json::Value) -> Response {
    let mut res = Json(body).into_response();
    res.headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    res
}

pub fn created() -> Response {
    let mut res = (StatusCode::CREATED, Json(json!({ "ok": true }))).into_response();
    res.headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    res
}
