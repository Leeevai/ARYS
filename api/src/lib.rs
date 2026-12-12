//! ARYS API: Rust (axum) on Cloudflare Workers, backed by a D1 database.
//!
//! The static website (GitHub Pages) posts its forms here, and the ARYS team
//! manages everything from the password-protected dashboard at /admin.

use axum::{
    Router,
    http::{StatusCode, header},
    response::{IntoResponse, Redirect, Response},
    routing::{any, get, post},
};
use tower_service::Service;
use worker::{Context, Env, HttpRequest, event};

mod admin;
mod api;
mod data;
mod util;

#[derive(Clone)]
pub struct AppState {
    pub env: Env,
}

fn router(env: Env) -> Router {
    Router::new()
        .route("/api/health", get(api::health))
        .route("/api/signups", post(api::signups).options(api::preflight))
        .route(
            "/api/tent-requests",
            post(api::tent_requests).options(api::preflight),
        )
        .route("/api/{*rest}", any(api::not_found))
        .route("/admin", get(admin::dashboard))
        .route("/admin/", get(admin::dashboard))
        .route("/admin/export/{file}", get(admin::export))
        .route("/admin/tent-requests/{id}", post(admin::update_tent))
        .route("/admin/tent-requests/{id}/delete", post(admin::delete_tent))
        .route("/admin/signups/{id}/delete", post(admin::delete_signup))
        .route("/", get(home))
        .route(
            "/robots.txt",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "text/plain")],
                    "User-agent: *\nDisallow: /\n",
                )
            }),
        )
        .fallback(|| async { (StatusCode::NOT_FOUND, "Not found") })
        .with_state(AppState { env })
}

/// Visiting the API's root sends people to the website.
async fn home(axum::extract::State(state): axum::extract::State<AppState>) -> Response {
    match state.env.var("SITE_URL") {
        Ok(url) => Redirect::to(&url.to_string()).into_response(),
        Err(_) => (StatusCode::NOT_FOUND, "Not found").into_response(),
    }
}

#[event(fetch)]
async fn fetch(
    req: HttpRequest,
    env: Env,
    _ctx: Context,
) -> worker::Result<axum::http::Response<axum::body::Body>> {
    Ok(router(env).call(req).await?)
}
