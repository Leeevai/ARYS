//! Password-protected admin dashboard (HTTP Basic auth: user "admin",
//! password = the ADMIN_PASSWORD secret).
//!
//!   GET  /admin                              overview · tent requests · ARYS family
//!   POST /admin/tent-requests/{id}           update status + private note
//!   POST /admin/tent-requests/{id}/delete    remove a request
//!   POST /admin/signups/{id}/delete          remove a sign-up
//!   GET  /admin/export/{tent-requests|signups}.csv

use std::collections::HashMap;
use std::fmt::Write as _;

use axum::{
    Form,
    extract::{Path, State},
    http::{HeaderMap, HeaderValue, StatusCode, Uri, header},
    response::{IntoResponse, Response},
};
use base64::Engine as _;
use serde::Deserialize;

use crate::AppState;
use crate::api::self_origin;
use crate::data::{
    INTEREST_IDS, TENT_STATUSES, TENT_TYPE_IDS, event_title, events, label, status_color,
    tent_label,
};
use crate::util::{
    beirut, beirut_short, csv_cell, ct_eq, esc, fmt_date, is_email, iso_day, now_ms, parse_ms,
    wa_link,
};

#[derive(Deserialize)]
struct TentRow {
    id: f64,
    name: String,
    phone: String,
    brand: Option<String>,
    category: String,
    event_slug: String,
    tent_type: String,
    lang: String,
    status: String,
    note: Option<String>,
    created_at: String,
}

#[derive(Deserialize)]
struct SignupRow {
    id: f64,
    name: String,
    contact: String,
    interests: String,
    lang: String,
    created_at: String,
}

#[derive(Deserialize)]
struct Count {
    k: String,
    n: f64,
}

#[derive(Deserialize, Default)]
struct Kpi {
    tents: f64,
    fresh: f64,
    confirmed: f64,
    signups: f64,
    week: f64,
}

#[derive(Deserialize)]
pub struct TentForm {
    status: String,
    #[serde(default)]
    note: String,
}

const PALETTE: [&str; 6] = [
    "#ff3c8e", "#ff7a1a", "#ffc83d", "#1fd1a1", "#47b8ff", "#7c4dff",
];

/* ---------------- auth & responses ---------------- */

fn plain(status: StatusCode, msg: &'static str) -> Response {
    (status, [(header::CACHE_CONTROL, "no-store")], msg).into_response()
}

fn auth(state: &AppState, headers: &HeaderMap) -> Result<(), Response> {
    let Ok(password) = state.env.secret("ADMIN_PASSWORD").map(|s| s.to_string()) else {
        return Err(plain(
            StatusCode::SERVICE_UNAVAILABLE,
            "Admin is not set up yet: set the ADMIN_PASSWORD secret.",
        ));
    };
    let decoded = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Basic "))
        .and_then(|b| base64::engine::general_purpose::STANDARD.decode(b).ok())
        .and_then(|b| String::from_utf8(b).ok());
    let ok = decoded
        .as_deref()
        .and_then(|d| d.split_once(':'))
        .is_some_and(|(user, pass)| user == "admin" && ct_eq(pass, &password));
    if ok {
        Ok(())
    } else {
        Err((
            StatusCode::UNAUTHORIZED,
            [
                (
                    header::WWW_AUTHENTICATE,
                    "Basic realm=\"ARYS admin\", charset=\"UTF-8\"",
                ),
                (header::CACHE_CONTROL, "no-store"),
            ],
            "Login required",
        )
            .into_response())
    }
}

/// Only accept form posts made by the dashboard itself (blocks cross-site tricks).
fn same_site_post(uri: &Uri, headers: &HeaderMap) -> Result<(), Response> {
    let origin = headers.get(header::ORIGIN).and_then(|v| v.to_str().ok());
    let site = headers.get("sec-fetch-site").and_then(|v| v.to_str().ok());
    let bad_origin = origin.is_some_and(|o| o != "null" && o != self_origin(uri, headers));
    let bad_site = site.is_some_and(|s| s != "same-origin" && s != "none");
    if bad_origin || bad_site {
        Err(plain(StatusCode::FORBIDDEN, "Forbidden"))
    } else {
        Ok(())
    }
}

fn back(hash: &str) -> Response {
    (
        StatusCode::SEE_OTHER,
        [(header::LOCATION, format!("/admin#{hash}"))],
    )
        .into_response()
}

fn server_error(e: worker::Error) -> Response {
    worker::console_error!("admin error: {e}");
    plain(
        StatusCode::INTERNAL_SERVER_ERROR,
        "Something went wrong. Please try again.",
    )
}

fn html(body: String) -> Response {
    let mut res = (StatusCode::OK, body).into_response();
    let h = res.headers_mut();
    for (k, v) in [
        ("content-type", "text/html; charset=utf-8"),
        ("cache-control", "no-store"),
        ("x-robots-tag", "noindex, nofollow"),
        ("x-frame-options", "DENY"),
        ("referrer-policy", "same-origin"),
        (
            "content-security-policy",
            "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
        ),
    ] {
        h.insert(k, HeaderValue::from_static(v));
    }
    res
}

fn csv(filename: &'static str, rows: Vec<Vec<String>>) -> Response {
    let mut body = String::from("\u{feff}");
    body.push_str(
        &rows
            .iter()
            .map(|r| r.iter().map(|c| csv_cell(c)).collect::<Vec<_>>().join(","))
            .collect::<Vec<_>>()
            .join("\r\n"),
    );
    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "text/csv; charset=utf-8".to_string()),
            (
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"{filename}\""),
            ),
            (header::CACHE_CONTROL, "no-store".to_string()),
        ],
        body,
    )
        .into_response()
}

fn interests_of(s: &str) -> Vec<String> {
    serde_json::from_str::<Vec<String>>(s).unwrap_or_default()
}

/* ---------------- handlers ---------------- */

#[worker::send]
pub async fn dashboard(State(state): State<AppState>, headers: HeaderMap) -> Response {
    if let Err(r) = auth(&state, &headers) {
        return r;
    }
    match render(&state).await {
        Ok(page) => html(page),
        Err(e) => server_error(e),
    }
}

#[worker::send]
pub async fn export(
    State(state): State<AppState>,
    Path(file): Path<String>,
    headers: HeaderMap,
) -> Response {
    if let Err(r) = auth(&state, &headers) {
        return r;
    }
    let result = async {
        let db = state.env.d1("DB")?;
        match file.as_str() {
            "tent-requests.csv" => {
                let rows = db
                    .prepare("SELECT * FROM tent_requests ORDER BY created_at DESC")
                    .all()
                    .await?
                    .results::<TentRow>()?;
                let mut out = vec![
                    [
                        "id",
                        "received_beirut",
                        "status",
                        "name",
                        "phone",
                        "brand",
                        "sells",
                        "festival",
                        "tent",
                        "language",
                        "note",
                    ]
                    .map(String::from)
                    .to_vec(),
                ];
                out.extend(rows.into_iter().map(|r| {
                    vec![
                        (r.id as i64).to_string(),
                        beirut_short(&r.created_at),
                        r.status,
                        r.name,
                        r.phone,
                        r.brand.unwrap_or_default(),
                        label(&r.category).to_string(),
                        event_title(&r.event_slug),
                        tent_label(&r.tent_type).to_string(),
                        r.lang,
                        r.note.unwrap_or_default(),
                    ]
                }));
                Ok(csv("arys-tent-requests.csv", out))
            }
            "signups.csv" => {
                let rows = db
                    .prepare("SELECT * FROM signups ORDER BY created_at DESC")
                    .all()
                    .await?
                    .results::<SignupRow>()?;
                let mut out = vec![
                    [
                        "id",
                        "joined_beirut",
                        "name",
                        "contact",
                        "interests",
                        "language",
                    ]
                    .map(String::from)
                    .to_vec(),
                ];
                out.extend(rows.into_iter().map(|r| {
                    let ints = interests_of(&r.interests)
                        .iter()
                        .map(|i| label(i).to_string())
                        .collect::<Vec<_>>()
                        .join(", ");
                    vec![
                        (r.id as i64).to_string(),
                        beirut_short(&r.created_at),
                        r.name,
                        r.contact,
                        ints,
                        r.lang,
                    ]
                }));
                Ok(csv("arys-signups.csv", out))
            }
            _ => Ok(plain(StatusCode::NOT_FOUND, "Not found")),
        }
    }
    .await;
    result.unwrap_or_else(server_error)
}

#[worker::send]
pub async fn update_tent(
    State(state): State<AppState>,
    Path(id): Path<u32>,
    uri: Uri,
    headers: HeaderMap,
    Form(form): Form<TentForm>,
) -> Response {
    if let Err(r) = auth(&state, &headers).and_then(|_| same_site_post(&uri, &headers)) {
        return r;
    }
    if !TENT_STATUSES.contains(&form.status.as_str()) {
        return plain(StatusCode::BAD_REQUEST, "Bad status");
    }
    let note: String = form.note.trim().chars().take(500).collect();
    let note = if note.is_empty() {
        worker::wasm_bindgen::JsValue::NULL
    } else {
        note.as_str().into()
    };
    let result = async {
        state
            .env
            .d1("DB")?
            .prepare("UPDATE tent_requests SET status = ?1, note = ?2, updated_at = datetime('now') WHERE id = ?3")
            .bind(&[form.status.as_str().into(), note, (id as f64).into()])?
            .run()
            .await?;
        Ok::<_, worker::Error>(back("tents"))
    }
    .await;
    result.unwrap_or_else(server_error)
}

#[worker::send]
pub async fn delete_tent(
    State(state): State<AppState>,
    Path(id): Path<u32>,
    uri: Uri,
    headers: HeaderMap,
) -> Response {
    delete(&state, "tent_requests", id, "tents", &uri, &headers).await
}

#[worker::send]
pub async fn delete_signup(
    State(state): State<AppState>,
    Path(id): Path<u32>,
    uri: Uri,
    headers: HeaderMap,
) -> Response {
    delete(&state, "signups", id, "signups", &uri, &headers).await
}

async fn delete(
    state: &AppState,
    table: &str,
    id: u32,
    hash: &str,
    uri: &Uri,
    headers: &HeaderMap,
) -> Response {
    if let Err(r) = auth(state, headers).and_then(|_| same_site_post(uri, headers)) {
        return r;
    }
    let result = async {
        state
            .env
            .d1("DB")?
            .prepare(format!("DELETE FROM {table} WHERE id = ?1"))
            .bind(&[(id as f64).into()])?
            .run()
            .await?;
        Ok::<_, worker::Error>(back(hash))
    }
    .await;
    result.unwrap_or_else(server_error)
}

/* ---------------- page ---------------- */

async fn render(state: &AppState) -> worker::Result<String> {
    let db = state.env.d1("DB")?;
    let q = |sql: &str| db.prepare(sql);
    let r = db
        .batch(vec![
            q("SELECT * FROM tent_requests ORDER BY created_at DESC LIMIT 500"),
            q("SELECT * FROM signups ORDER BY created_at DESC LIMIT 500"),
            q("SELECT (SELECT COUNT(*) FROM tent_requests) AS tents, (SELECT COUNT(*) FROM tent_requests WHERE status = 'new') AS fresh, (SELECT COUNT(*) FROM tent_requests WHERE status = 'confirmed') AS confirmed, (SELECT COUNT(*) FROM signups) AS signups, (SELECT COUNT(*) FROM signups WHERE created_at >= datetime('now', '-7 days')) AS week"),
            q("SELECT date(created_at) AS k, COUNT(*) AS n FROM signups WHERE created_at >= date('now', '-29 days') GROUP BY k"),
            q("SELECT date(created_at) AS k, COUNT(*) AS n FROM tent_requests WHERE created_at >= date('now', '-29 days') GROUP BY k"),
            q("SELECT event_slug || ':' || status AS k, COUNT(*) AS n FROM tent_requests GROUP BY event_slug, status"),
            q("SELECT j.value AS k, COUNT(*) AS n FROM signups, json_each(signups.interests) AS j GROUP BY j.value"),
            q("SELECT tent_type AS k, COUNT(*) AS n FROM tent_requests GROUP BY tent_type"),
            q("SELECT lang AS k, COUNT(*) AS n FROM signups GROUP BY lang"),
        ])
        .await?;
    let counts = |i: usize| -> worker::Result<HashMap<String, f64>> {
        Ok(r[i]
            .results::<Count>()?
            .into_iter()
            .map(|c| (c.k, c.n))
            .collect())
    };

    let tents = r[0].results::<TentRow>()?;
    let signups = r[1].results::<SignupRow>()?;
    let kpi = r[2]
        .results::<Kpi>()?
        .into_iter()
        .next()
        .unwrap_or_default();
    let daily_signups = counts(3)?;
    let daily_tents = counts(4)?;
    let by_event_status = counts(5)?;
    let by_interest = counts(6)?;
    let by_tent_type = counts(7)?;
    let by_lang = counts(8)?;
    let site_url = state
        .env
        .var("SITE_URL")
        .map(|v| v.to_string())
        .unwrap_or_else(|_| "/".into());

    let n = |v: f64| v as i64;
    let mut p = String::with_capacity(64 * 1024);
    p.push_str(r#"<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ARYS dashboard</title><meta name="robots" content="noindex">"#);
    p.push_str(FAVICON);
    p.push_str("<style>");
    p.push_str(CSS);
    p.push_str("</style></head><body>");

    // header + tabs
    let new_badge = if kpi.fresh > 0.0 {
        format!(r#"<span class="count">{}</span>"#, n(kpi.fresh))
    } else {
        String::new()
    };
    let _ = write!(
        p,
        r##"<div class="top"><div class="bar"><div class="brand"><span class="logo">ARYS</span><span class="tagline">Dashboard</span></div><a class="btn sm" href="{site}" target="_blank" rel="noreferrer">View website ↗</a></div><nav class="tabs"><a href="#overview">Overview</a><a href="#tents">Tent requests{new_badge}</a><a href="#signups">ARYS family</a></nav></div><main>"##,
        site = esc(&site_url)
    );

    // overview
    let _ = write!(
        p,
        r#"<section id="overview" class="panel"><div class="kpis"><div class="card kpi{hot}"><b>{}</b><span>new tent requests to answer</span></div><div class="card kpi"><b>{}</b><span>confirmed tents</span></div><div class="card kpi"><b>{}</b><span>tent requests in total</span></div><div class="card kpi"><b>{}</b><span>people in the ARYS family</span></div><div class="card kpi"><b>{}</b><span>joined in the last 7 days</span></div></div>"#,
        n(kpi.fresh),
        n(kpi.confirmed),
        n(kpi.tents),
        n(kpi.signups),
        n(kpi.week),
        hot = if kpi.fresh > 0.0 { " hot" } else { "" }
    );
    let interest_bars: Vec<(String, f64, &str)> = INTEREST_IDS
        .iter()
        .enumerate()
        .map(|(i, id)| {
            (
                label(id).to_string(),
                *by_interest.get(*id).unwrap_or(&0.0),
                PALETTE[i],
            )
        })
        .collect();
    let _ = write!(
        p,
        r#"<div class="grid two"><div class="card"><h2>Last 30 days</h2>{chart}<div class="legend"><span><i style="background:#ff3c8e"></i>Sign-ups</span><span><i style="background:#7c4dff"></i>Tent requests</span></div></div><div class="card"><h2>What people love</h2>{bars}<div class="sub split"><div><b>{en}</b>English</div><div><b>{ar}</b>Arabic</div></div></div></div>"#,
        chart = activity_chart(&daily_signups, &daily_tents),
        bars = bar_list(&interest_bars),
        en = n(*by_lang.get("en").unwrap_or(&0.0)),
        ar = n(*by_lang.get("ar").unwrap_or(&0.0)),
    );
    let tent_bars: Vec<(String, f64, &str)> = TENT_TYPE_IDS
        .iter()
        .enumerate()
        .map(|(i, id)| {
            (
                tent_label(id).to_string(),
                *by_tent_type.get(*id).unwrap_or(&0.0),
                PALETTE[(i + 2) % 6],
            )
        })
        .collect();
    let legend: String = TENT_STATUSES
        .iter()
        .map(|s| {
            format!(
                r#"<span><i style="background:{}"></i>{}</span>"#,
                status_color(s),
                label(s)
            )
        })
        .collect();
    let _ = write!(
        p,
        r#"<div class="grid two"><div class="card"><h2>Tent demand per festival</h2><ul class="fest">{fest}</ul><div class="legend">{legend}</div></div><div class="card"><h2>Tent types requested</h2>{bars}<p class="note">Times are shown in Beirut time. Data refreshes every time you open this page.</p></div></div></section>"#,
        fest = festivals(&by_event_status),
        bars = bar_list(&tent_bars),
    );

    // tent requests
    let event_options: String = events()
        .iter()
        .map(|e| {
            format!(
                r#"<option value="{}">{}</option>"#,
                esc(&e.slug),
                esc(&e.title.en)
            )
        })
        .collect();
    let chips: String = std::iter::once(("all", "All"))
        .chain(TENT_STATUSES.iter().map(|s| (*s, label(s))))
        .map(|(id, l)| {
            format!(
                r#"<button type="button" class="chip{}" data-status="{id}">{l}</button>"#,
                if id == "all" { " on" } else { "" }
            )
        })
        .collect();
    let _ = write!(
        p,
        r#"<section id="tents" class="panel" hidden><div class="toolbar"><input type="search" id="tq" placeholder="Search name, brand, phone, note…" aria-label="Search tent requests"><select id="tev" aria-label="Festival"><option value="">All festivals</option>{event_options}</select><div class="chips" id="tst">{chips}</div><a class="btn" href="/admin/export/tent-requests.csv">Download CSV</a></div>"#
    );
    if tents.is_empty() {
        p.push_str(r#"<div class="empty">No tent requests yet. They appear here as soon as a vendor sends the form on the website.</div>"#);
    } else {
        p.push_str(r#"<div class="reqs" id="tlist">"#);
        for t in &tents {
            tent_card(&mut p, t);
        }
        p.push_str(
            r#"</div><div class="empty" id="tnone" hidden>No requests match these filters.</div>"#,
        );
    }
    p.push_str("</section>");

    // sign-ups
    let interest_options: String = INTEREST_IDS
        .iter()
        .map(|i| format!(r#"<option value="{i}">{}</option>"#, label(i)))
        .collect();
    let _ = write!(
        p,
        r#"<section id="signups" class="panel" hidden><div class="toolbar"><input type="search" id="sq" placeholder="Search name, phone or email…" aria-label="Search sign-ups"><select id="sint" aria-label="Interest"><option value="">All interests</option>{interest_options}</select><a class="btn" href="/admin/export/signups.csv">Download CSV</a></div>"#
    );
    if signups.is_empty() {
        p.push_str(r#"<div class="empty">No sign-ups yet. People who join the ARYS family on the website appear here.</div>"#);
    } else {
        p.push_str(r#"<ul class="people" id="slist">"#);
        for s in &signups {
            signup_row(&mut p, s);
        }
        p.push_str(
            r#"</ul><div class="empty" id="snone" hidden>No one matches these filters.</div>"#,
        );
    }
    p.push_str("</section></main><script>");
    p.push_str(JS);
    p.push_str("</script></body></html>");
    Ok(p)
}

fn activity_chart(signups: &HashMap<String, f64>, tents: &HashMap<String, f64>) -> String {
    let now = now_ms();
    let days: Vec<(String, f64, f64)> = (0..30)
        .rev()
        .map(|i| {
            let day = iso_day(now - i as f64 * 86_400_000.0);
            let s = *signups.get(&day).unwrap_or(&0.0);
            let t = *tents.get(&day).unwrap_or(&0.0);
            (day, s, t)
        })
        .collect();
    let max = days.iter().map(|(_, s, t)| s + t).fold(1.0_f64, f64::max);
    let (w, h) = (30.0 * 22.0, 150.0);
    let mut svg = format!(
        r#"<svg class="chart" viewBox="0 0 {w} {}" role="img" aria-label="Sign-ups and tent requests per day, last 30 days">"#,
        h + 22.0
    );
    for (i, (day, s, t)) in days.iter().enumerate() {
        let x = i as f64 * 22.0 + 3.0;
        let hs = s / max * (h - 20.0);
        let ht = t / max * (h - 20.0);
        let date_label = fmt_date(
            parse_ms(&format!("{day}T12:00:00Z")),
            "UTC",
            &[("day", "numeric"), ("month", "short")],
        );
        let _ = write!(
            svg,
            r#"<g><title>{date_label}: {} sign-ups, {} tent requests</title><rect x="{x}" y="0" width="16" height="{h}" fill="transparent"/>"#,
            *s as i64, *t as i64
        );
        if hs > 0.0 {
            let _ = write!(
                svg,
                r##"<rect x="{x}" y="{}" width="16" height="{hs}" rx="3" fill="#ff3c8e"/>"##,
                h - hs
            );
        }
        if ht > 0.0 {
            let _ = write!(
                svg,
                r##"<rect x="{x}" y="{}" width="16" height="{ht}" rx="3" fill="#7c4dff"/>"##,
                h - hs - ht
            );
        }
        if hs == 0.0 && ht == 0.0 {
            let _ = write!(
                svg,
                r##"<rect x="{x}" y="{}" width="16" height="3" rx="1.5" fill="#eadfce"/>"##,
                h - 3.0
            );
        }
        if i % 5 == 4 || i == 29 {
            // keep the last label inside the chart
            let (tx, anchor) = if i == 29 {
                (x + 16.0, "end")
            } else {
                (x + 8.0, "middle")
            };
            let _ = write!(
                svg,
                r#"<text x="{tx}" y="{}" text-anchor="{anchor}">{}</text>"#,
                h + 16.0,
                esc(&date_label)
            );
        }
        svg.push_str("</g>");
    }
    svg.push_str("</svg>");
    svg
}

fn bar_list(rows: &[(String, f64, &str)]) -> String {
    let max = rows.iter().map(|r| r.1).fold(1.0_f64, f64::max);
    let mut out = String::from(r#"<ul class="bars">"#);
    for (l, v, color) in rows {
        let _ = write!(
            out,
            r#"<li><span class="bl">{}</span><span class="bt"><span style="width:{}%;background:{color}"></span></span><b>{}</b></li>"#,
            esc(l),
            v / max * 100.0,
            *v as i64
        );
    }
    out.push_str("</ul>");
    out
}

fn festivals(by_event_status: &HashMap<String, f64>) -> String {
    let now = now_ms();
    let mut out = String::new();
    for e in events() {
        let counts: Vec<(&str, f64)> = TENT_STATUSES
            .iter()
            .map(|s| {
                (
                    *s,
                    *by_event_status
                        .get(&format!("{}:{s}", e.slug))
                        .unwrap_or(&0.0),
                )
            })
            .collect();
        let total: f64 = counts.iter().map(|c| c.1).sum();
        let ended = parse_ms(&e.end) < now;
        let start = fmt_date(
            parse_ms(&e.start),
            "Asia/Beirut",
            &[("day", "numeric"), ("month", "short")],
        );
        let end = fmt_date(
            parse_ms(&e.end),
            "Asia/Beirut",
            &[("day", "numeric"), ("month", "short"), ("year", "numeric")],
        );
        let bar: String = if total > 0.0 {
            counts
                .iter()
                .filter(|c| c.1 > 0.0)
                .map(|(s, v)| {
                    format!(
                        r#"<span style="flex:{v};background:{}" title="{}: {}"></span>"#,
                        status_color(s),
                        label(s),
                        *v as i64
                    )
                })
                .collect()
        } else {
            r#"<span class="none"></span>"#.into()
        };
        let fresh = counts[0].1;
        let _ = write!(
            out,
            r#"<li class="{cls}"><div><b>{title}</b><small>{city} · {start} – {end}{ended}</small></div><div class="fest-r"><span class="stack">{bar}</span><span class="fn"><b>{total}</b> {word}{fresh}</span></div></li>"#,
            cls = if ended { "ended" } else { "" },
            title = esc(&e.title.en),
            city = esc(&e.city.en),
            ended = if ended { " · ended" } else { "" },
            total = total as i64,
            word = if total == 1.0 { "request" } else { "requests" },
            fresh = if fresh > 0.0 {
                format!(" · <em>{} new</em>", fresh as i64)
            } else {
                String::new()
            },
        );
    }
    out
}

fn tent_card(p: &mut String, r: &TentRow) {
    let id = r.id as i64;
    let search = format!(
        "{} {} {} {} {}",
        r.name,
        r.brand.as_deref().unwrap_or(""),
        r.phone,
        event_title(&r.event_slug),
        r.note.as_deref().unwrap_or("")
    )
    .to_lowercase();
    let options: String = TENT_STATUSES
        .iter()
        .map(|s| {
            format!(
                r#"<option value="{s}"{}>{}</option>"#,
                if *s == r.status { " selected" } else { "" },
                label(s)
            )
        })
        .collect();
    let _ = write!(
        p,
        r#"<article class="req" data-search="{search}" data-event="{event}" data-status="{status}"><header><div><h3>{name}</h3>{brand}</div><span class="pill" style="background:{color}">{status_label}</span></header><dl><div><dt>Festival</dt><dd>{festival}</dd></div><div><dt>Tent</dt><dd>{tent}</dd></div><div><dt>Sells</dt><dd>{sells}</dd></div><div><dt>Received</dt><dd>{received} · {lang}</dd></div></dl><div class="contact"><a class="btn sm" href="tel:{phone}">📞 {phone}</a><a class="btn sm wa" href="{wa}" target="_blank" rel="noreferrer">WhatsApp</a></div><form method="post" action="/admin/tent-requests/{id}" class="edit"><select name="status" aria-label="Status">{options}</select><input name="note" value="{note}" placeholder="Private note (spot #, deposit…)" maxlength="500" aria-label="Note"><button class="btn sm dark">Save</button></form><form method="post" action="/admin/tent-requests/{id}/delete" class="del" data-confirm="Delete the request from {name}?"><button class="link">Delete</button></form></article>"#,
        search = esc(&search),
        event = esc(&r.event_slug),
        status = esc(&r.status),
        name = esc(&r.name),
        brand = r
            .brand
            .as_deref()
            .map(|b| format!("<small>{}</small>", esc(b)))
            .unwrap_or_default(),
        color = status_color(&r.status),
        status_label = esc(label(&r.status)),
        festival = esc(&event_title(&r.event_slug)),
        tent = esc(tent_label(&r.tent_type)),
        sells = esc(label(&r.category)),
        received = esc(&beirut(&r.created_at)),
        lang = if r.lang == "ar" { "AR" } else { "EN" },
        phone = esc(&r.phone),
        wa = esc(&wa_link(&r.phone)),
        note = esc(r.note.as_deref().unwrap_or("")),
    );
}

fn signup_row(p: &mut String, r: &SignupRow) {
    let id = r.id as i64;
    let ints = interests_of(&r.interests);
    let contact = if is_email(&r.contact) {
        format!(r#"<a href="mailto:{0}">{0}</a>"#, esc(&r.contact))
    } else {
        format!(
            r#"<a href="tel:{0}">{0}</a> · <a href="{1}" target="_blank" rel="noreferrer">WhatsApp</a>"#,
            esc(&r.contact),
            esc(&wa_link(&r.contact))
        )
    };
    let initial = r
        .name
        .trim()
        .chars()
        .next()
        .map(|c| c.to_uppercase().to_string())
        .unwrap_or_else(|| "?".into());
    let tags: String = ints
        .iter()
        .map(|i| format!(r#"<span class="tag">{}</span>"#, esc(label(i))))
        .collect();
    let _ = write!(
        p,
        r#"<li class="person" data-search="{search}" data-interests="{ints}"><div class="avatar" style="background:{color}">{initial}</div><div class="pmain"><b>{name}</b><span>{contact}</span></div><div class="tags">{tags}</div><div class="pmeta">{joined} · {lang}<form method="post" action="/admin/signups/{id}/delete" class="del" data-confirm="Remove {name} from the list?"><button class="link">Remove</button></form></div></li>"#,
        search = esc(&format!("{} {}", r.name, r.contact).to_lowercase()),
        ints = esc(&ints.join(" ")),
        color = PALETTE[(id.unsigned_abs() % 6) as usize],
        initial = esc(&initial),
        name = esc(&r.name),
        joined = esc(&beirut(&r.created_at)),
        lang = if r.lang == "ar" { "AR" } else { "EN" },
    );
}

const FAVICON: &str = r#"<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='18' fill='%23ff3c8e'/%3E%3Ctext x='32' y='45' font-size='36' font-family='Arial' font-weight='900' text-anchor='middle' fill='white'%3EA%3C/text%3E%3C/svg%3E">"#;

const CSS: &str = r#":root{--ink:#1e1030;--soft:#5b4b6e;--line:#eadfce;--bg:#fff4e4;--card:#fffaf2;--pink:#ff3c8e;--violet:#7c4dff;--sun:#ffc83d;--mint:#1fd1a1}
*{box-sizing:border-box}[hidden]{display:none!important}html{-webkit-text-size-adjust:100%}
body{margin:0;font:15px/1.45 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--ink)}
a{color:var(--violet)}
.top{position:sticky;top:0;z-index:5;background:rgba(255,244,228,.92);backdrop-filter:blur(8px);border-bottom:2px solid var(--line)}
.bar{max-width:1180px;margin:auto;padding:12px 16px;display:flex;align-items:center;gap:12px;justify-content:space-between}
.brand{display:flex;align-items:center;gap:10px;font-weight:900;font-size:22px;letter-spacing:-.02em}
.brand .logo{background:linear-gradient(100deg,#ff3c8e,#ff7a1a 35%,#ffc83d 55%,#7c4dff);-webkit-background-clip:text;background-clip:text;color:transparent}
.brand .tagline{font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.08em;background:var(--ink);color:#fff;border-radius:999px;padding:3px 9px}
.tabs{max-width:1180px;margin:auto;padding:0 12px 10px;display:flex;gap:6px;overflow-x:auto}
.tabs a{flex:none;text-decoration:none;color:var(--soft);font-weight:800;padding:8px 14px;border-radius:999px;border:2px solid transparent}
.tabs a.on{background:var(--ink);color:#fff}
.tabs .count{display:inline-block;min-width:20px;margin-left:6px;padding:0 6px;border-radius:999px;background:var(--sun);color:var(--ink);font-size:12px;text-align:center}
main{max-width:1180px;margin:auto;padding:18px 16px 60px}
.card{background:var(--card);border:2.5px solid var(--ink);border-radius:20px;box-shadow:4px 4px 0 var(--ink);padding:16px}
h2{margin:0 0 12px;font-size:18px;letter-spacing:-.01em}
.kpis{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
@media(min-width:760px){.kpis{grid-template-columns:repeat(5,1fr)}}
.kpi{padding:14px}.kpi b{display:block;font-size:34px;line-height:1.05;letter-spacing:-.03em}.kpi span{color:var(--soft);font-weight:600;font-size:13px}
.kpi.hot{background:var(--sun)}.kpi.hot span{color:var(--ink)}
.grid{display:grid;gap:14px;margin-top:14px}@media(min-width:900px){.grid.two{grid-template-columns:1.4fr 1fr}}
.chart{width:100%;height:auto;display:block}.chart text{font-size:10px;fill:var(--soft)}
.legend{display:flex;flex-wrap:wrap;gap:14px;font-size:13px;color:var(--soft);margin-top:6px}.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.fest{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.fest li{display:grid;gap:6px;padding:10px 0;border-bottom:1px solid var(--line)}.fest li:last-child{border:0}
.fest li.ended{opacity:.55}.fest small{display:block;color:var(--soft)}
@media(min-width:620px){.fest li{grid-template-columns:1fr 1fr;align-items:center}}
.fest-r{display:flex;align-items:center;gap:10px}.stack{flex:1;display:flex;height:12px;border-radius:999px;overflow:hidden;background:#f1e7da}.stack .none{flex:1}
.fn{font-size:13px;white-space:nowrap;color:var(--soft)}.fn em{color:#b7791f;font-style:normal;font-weight:800}
.bars{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.bars li{display:grid;grid-template-columns:110px 1fr 34px;gap:10px;align-items:center;font-size:14px}
.bt{height:12px;border-radius:999px;background:#f1e7da;overflow:hidden}.bt span{display:block;height:100%;border-radius:999px}
.bars b{text-align:right}
.sub{margin-top:16px}.split{display:flex;gap:10px}.split div{flex:1;text-align:center;border:2px solid var(--line);border-radius:14px;padding:8px}.split b{display:block;font-size:22px}
.toolbar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px}
.toolbar input[type=search],.toolbar select{height:42px;border:2.5px solid var(--ink);border-radius:999px;padding:0 14px;font:inherit;background:#fff;min-width:0}
.toolbar input[type=search]{flex:1 1 220px}
.chips{display:flex;gap:6px;flex-wrap:wrap}.chip{height:36px;padding:0 12px;border-radius:999px;border:2px solid var(--ink);background:#fff;font:inherit;font-weight:800;font-size:13px;cursor:pointer;color:var(--ink)}.chip.on{background:var(--ink);color:#fff}
.btn{display:inline-flex;align-items:center;gap:6px;height:42px;padding:0 16px;border-radius:999px;border:2.5px solid var(--ink);background:var(--sun);color:var(--ink);font:inherit;font-weight:800;text-decoration:none;box-shadow:3px 3px 0 var(--ink);cursor:pointer;white-space:nowrap}
.btn.sm{height:34px;padding:0 12px;font-size:13px;box-shadow:2px 2px 0 var(--ink)}.btn.dark{background:var(--ink);color:#fff}.btn.wa{background:#25d366}
.reqs{display:grid;gap:14px}@media(min-width:760px){.reqs{grid-template-columns:repeat(2,1fr)}}@media(min-width:1100px){.reqs{grid-template-columns:repeat(3,1fr)}}
.req{background:var(--card);border:2.5px solid var(--ink);border-radius:20px;box-shadow:4px 4px 0 var(--ink);padding:14px;display:flex;flex-direction:column;gap:10px}
.req header{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.req h3{margin:0;font-size:17px}.req small{color:var(--soft)}
.pill{flex:none;border:2px solid var(--ink);border-radius:999px;padding:2px 10px;font-size:12px;font-weight:800}
.req dl{margin:0;display:grid;grid-template-columns:1fr 1fr;gap:6px 12px}.req dt{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--soft);font-weight:800}.req dd{margin:0;font-weight:600;font-size:14px}
.contact{display:flex;gap:8px;flex-wrap:wrap}
.edit{display:grid;grid-template-columns:auto 1fr auto;gap:8px}.edit select,.edit input{height:34px;border:2px solid var(--ink);border-radius:10px;padding:0 8px;font:inherit;font-size:13px;min-width:0;background:#fff}
.del{margin:0;text-align:right}.link{background:none;border:0;color:#b42318;font:inherit;font-size:13px;font-weight:700;cursor:pointer;padding:0}
.people{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.person{display:grid;grid-template-columns:42px 1fr;gap:4px 12px;align-items:center;background:var(--card);border:2.5px solid var(--ink);border-radius:18px;padding:12px;box-shadow:3px 3px 0 var(--ink)}
.avatar{grid-row:span 2;width:42px;height:42px;border-radius:50%;border:2px solid var(--ink);display:grid;place-items:center;font-weight:900;color:#fff}
.pmain{display:flex;flex-direction:column;min-width:0}.pmain span{font-size:13.5px;overflow-wrap:anywhere}
.tags{display:flex;gap:6px;flex-wrap:wrap}.tag{font-size:12px;font-weight:700;border:1.5px solid var(--ink);border-radius:999px;padding:1px 8px;background:#fff}
.pmeta{grid-column:2;display:flex;justify-content:space-between;gap:8px;font-size:12.5px;color:var(--soft)}
@media(min-width:760px){.person{grid-template-columns:42px 1.2fr 1fr auto}.avatar{grid-row:auto}.pmeta{grid-column:auto;flex-direction:column;align-items:flex-end;gap:2px}}
.empty{padding:28px;text-align:center;color:var(--soft);border:2.5px dashed #d8cbb8;border-radius:20px}
.note{font-size:13px;color:var(--soft);margin-top:10px}"#;

const JS: &str = r#"(function(){
  var tabs=[].slice.call(document.querySelectorAll('.tabs a')),panels=[].slice.call(document.querySelectorAll('.panel'));
  function show(){var id=(location.hash||'#overview').slice(1),el=document.getElementById(id);if(!el||!el.classList.contains('panel'))id='overview';
    panels.forEach(function(p){p.hidden=p.id!==id});tabs.forEach(function(a){a.classList.toggle('on',a.getAttribute('href')==='#'+id)});}
  addEventListener('hashchange',show);show();
  document.querySelectorAll('form.del').forEach(function(f){f.addEventListener('submit',function(e){if(!confirm(f.dataset.confirm))e.preventDefault()})});
  document.querySelectorAll('.edit select').forEach(function(s){s.addEventListener('change',function(){s.form.submit()})});
  var st='all';
  function ft(){var q=(document.getElementById('tq').value||'').toLowerCase().trim(),ev=document.getElementById('tev').value,shown=0;
    document.querySelectorAll('#tlist .req').forEach(function(r){var ok=(!q||r.dataset.search.indexOf(q)>-1)&&(!ev||r.dataset.event===ev)&&(st==='all'||r.dataset.status===st);r.hidden=!ok;if(ok)shown++});
    var n=document.getElementById('tnone');if(n)n.hidden=shown>0;}
  ['tq','tev'].forEach(function(id){var el=document.getElementById(id);el&&el.addEventListener('input',ft)});
  document.querySelectorAll('#tst .chip').forEach(function(c){c.addEventListener('click',function(){st=c.dataset.status;document.querySelectorAll('#tst .chip').forEach(function(x){x.classList.toggle('on',x===c)});ft()})});
  function fs(){var q=(document.getElementById('sq').value||'').toLowerCase().trim(),it=document.getElementById('sint').value,shown=0;
    document.querySelectorAll('#slist .person').forEach(function(r){var ok=(!q||r.dataset.search.indexOf(q)>-1)&&(!it||(' '+r.dataset.interests+' ').indexOf(' '+it+' ')>-1);r.hidden=!ok;if(ok)shown++});
    var n=document.getElementById('snone');if(n)n.hidden=shown>0;}
  ['sq','sint'].forEach(function(id){var el=document.getElementById(id);el&&el.addEventListener('input',fs)});
})();"#;
