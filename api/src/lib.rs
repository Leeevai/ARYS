//! ARYS API: Rust (axum) on Cloudflare Workers, backed by D1 (data) and KV (photos).
//!
//! The website is served by Cloudflare Pages (arys-lb.pages.dev); its
//! `/api/*` requests are handed to this Worker through a service binding, so
//! the site, the API and the login cookie all share one origin.

use axum::{
    Router,
    extract::DefaultBodyLimit,
    routing::{any, delete, get, post, put},
};
use tower_service::Service;
use worker::{Context, Env, HttpRequest, event};

mod admin;
mod auth;
mod catalog;
mod crypto;
mod data;
mod email;
mod error;
mod input;
mod public;
mod util;

#[derive(Clone)]
pub struct AppState {
    pub env: Env,
}

fn router(env: Env) -> Router {
    Router::new()
        // public
        .route("/api/health", get(public::health))
        .route("/api/events", get(public::events))
        .route("/api/img/{key}", get(public::image))
        .route(
            "/api/signups",
            post(public::signups).options(public::preflight),
        )
        .route(
            "/api/tent-requests",
            post(public::tent_requests).options(public::preflight),
        )
        // accounts
        .route("/api/auth/config", get(auth::config))
        .route("/api/auth/login", post(auth::login))
        .route("/api/auth/register", post(auth::register))
        .route("/api/auth/logout", post(auth::logout))
        .route("/api/auth/code", post(auth::request_code))
        .route("/api/auth/code/verify", post(auth::verify_code))
        .route(
            "/api/me",
            get(auth::me).patch(auth::update_me).delete(auth::delete_me),
        )
        .route("/api/me/password", post(auth::change_password))
        // admin
        .route("/api/admin/overview", get(admin::overview))
        .route(
            "/api/admin/events",
            get(admin::list_events).post(admin::create_event),
        )
        .route(
            "/api/admin/events/{id}",
            put(admin::update_event).delete(admin::delete_event),
        )
        .route(
            "/api/admin/events/{id}/images",
            post(admin::upload_image).layer(DefaultBodyLimit::max(3 * 1024 * 1024)),
        )
        .route("/api/admin/events/{id}/cover", put(admin::set_cover))
        .route("/api/admin/images/{id}", delete(admin::delete_image))
        .route("/api/admin/tent-requests", get(admin::list_tents))
        .route(
            "/api/admin/tent-requests/{id}",
            axum::routing::patch(admin::update_tent).delete(admin::delete_tent),
        )
        .route(
            "/api/admin/users",
            get(admin::list_users).post(admin::create_user),
        )
        .route(
            "/api/admin/users/{id}",
            axum::routing::patch(admin::update_user).delete(admin::delete_user),
        )
        .route(
            "/api/admin/users/{id}/password",
            post(admin::reset_password),
        )
        .route("/api/admin/catalog", get(catalog::get_catalog))
        .route("/api/admin/settings", put(catalog::update_settings))
        .route("/api/admin/tent-types", post(catalog::create_tent_type))
        .route(
            "/api/admin/tent-types/{id}",
            put(catalog::update_tent_type).delete(catalog::delete_tent_type),
        )
        .route("/api/admin/services", post(catalog::create_service))
        .route(
            "/api/admin/services/{id}",
            put(catalog::update_service).delete(catalog::delete_service),
        )
        .route("/api/admin/audit", get(admin::audit_log))
        .route("/api/admin/export/{file}", get(admin::export))
        .route("/api/{*rest}", any(public::not_found))
        .fallback(public::not_found)
        .with_state(AppState { env })
}

#[event(fetch)]
async fn fetch(
    req: HttpRequest,
    env: Env,
    _ctx: Context,
) -> worker::Result<axum::http::Response<axum::body::Body>> {
    Ok(router(env).call(req).await?)
}
