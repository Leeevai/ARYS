//! Tent types, extra services, prices, capacity and festival themes.
//!
//! Admin endpoints (catalog changes need the Festivals permission):
//!   GET    /api/admin/catalog            settings + every tent type and service
//!   PUT    /api/admin/settings           { pricingEnabled, currency }
//!   POST   /api/admin/tent-types         create      PUT/DELETE /api/admin/tent-types/{id}
//!   POST   /api/admin/services           create      PUT/DELETE /api/admin/services/{id}
//!
//! Prices are whole numbers in the currency's minor unit (cents), `null` = on request.

use std::sync::OnceLock;

use axum::{
    body::Bytes,
    extract::{Path, State},
    http::{HeaderMap, StatusCode, Uri},
    response::IntoResponse,
};
use serde::Deserialize;
use serde_json::{Value, json};
use worker::wasm_bindgen::JsValue;

use crate::AppState;
use crate::auth::{Perm, audit, require_admin};
use crate::error::{ApiError, ApiResult, bad, ok_json};
use crate::input::{boolean, int_opt, read_json, require_same_origin, text};
use crate::util::{b, flag, is_hex_color, json_strings, slugify};

pub const CURRENCIES: [&str; 12] = [
    "USD", "LBP", "EUR", "GBP", "AED", "SAR", "QAR", "KWD", "JOD", "EGP", "CAD", "AUD",
];
const MAX_PRICE: i64 = 1_000_000_000;
const MAX_CAPACITY: i64 = 10_000;

/* ---------------- shared design options (src/data/themes.json) ---------------- */

#[derive(Deserialize)]
struct Preset {
    id: String,
    from: String,
    to: String,
    accent: String,
    angle: i64,
    pattern: String,
    art: String,
}

#[derive(Deserialize)]
struct Themes {
    arts: Vec<String>,
    patterns: Vec<String>,
    presets: Vec<Preset>,
    amenities: Vec<String>,
}

fn themes() -> &'static Themes {
    static T: OnceLock<Themes> = OnceLock::new();
    T.get_or_init(|| {
        serde_json::from_str(include_str!("../../src/data/themes.json")).unwrap_or(Themes {
            arts: vec![],
            patterns: vec![],
            presets: vec![],
            amenities: vec![],
        })
    })
}

pub fn amenity_ids() -> Vec<&'static str> {
    themes().amenities.iter().map(String::as_str).collect()
}

fn preset_json(p: &Preset) -> Value {
    json!({ "preset": p.id, "from": p.from, "to": p.to, "accent": p.accent, "angle": p.angle, "pattern": p.pattern, "art": p.art })
}

/// The stored theme, or the preset matching the festival's season.
pub fn theme_or_default(stored: &str, season: &str) -> Value {
    if let Ok(v @ Value::Object(_)) = serde_json::from_str::<Value>(stored)
        && v.get("from").is_some()
    {
        return v;
    }
    let t = themes();
    t.presets
        .iter()
        .find(|p| p.id == season)
        .or(t.presets.first())
        .map(preset_json)
        .unwrap_or(json!({}))
}

/// Validate a theme sent by the admin: colours, gradient angle, pattern, artwork.
pub fn parse_theme(body: &Value, season: &str) -> ApiResult<String> {
    let Some(v) = body.get("theme").filter(|v| !v.is_null()) else {
        return Ok(theme_or_default("", season).to_string());
    };
    let t = themes();
    let color = |k: &str| -> ApiResult<String> {
        match v.get(k).and_then(Value::as_str) {
            Some(c) if is_hex_color(c) => Ok(c.to_lowercase()),
            _ => Err(bad(format!("theme.{k} must be a colour like #e8344e"))),
        }
    };
    let pick = |k: &str, list: &[String]| -> ApiResult<String> {
        match v.get(k).and_then(Value::as_str) {
            Some(x) if list.iter().any(|a| a == x) => Ok(x.to_string()),
            _ => Err(bad(format!("theme.{k} is not valid"))),
        }
    };
    let angle = match v.get("angle").and_then(Value::as_f64) {
        Some(a) if (0.0..=360.0).contains(&a) => a.round() as i64,
        None => 135,
        _ => return Err(bad("theme.angle must be between 0 and 360")),
    };
    let preset = v
        .get("preset")
        .and_then(Value::as_str)
        .filter(|p| p.len() <= 30 && p.chars().all(|c| c.is_ascii_alphanumeric() || c == '-'))
        .unwrap_or("custom");
    Ok(json!({
        "preset": preset,
        "from": color("from")?,
        "to": color("to")?,
        "accent": color("accent")?,
        "angle": angle,
        "pattern": pick("pattern", &t.patterns)?,
        "art": pick("art", &t.arts)?,
    })
    .to_string())
}

/* ---------------- rows ---------------- */

#[derive(Deserialize, Clone)]
pub struct TentTypeRow {
    pub id: f64,
    pub key: String,
    pub name_en: String,
    pub name_ar: String,
    pub description_en: String,
    pub description_ar: String,
    pub width_m: Option<f64>,
    pub depth_m: Option<f64>,
    pub price: Option<f64>,
    pub price_unit: String,
    pub color: String,
    pub active: f64,
    pub sort: f64,
}

#[derive(Deserialize, Clone)]
pub struct ServiceRow {
    pub id: f64,
    pub key: String,
    pub name_en: String,
    pub name_ar: String,
    pub description_en: String,
    pub description_ar: String,
    pub price: Option<f64>,
    pub price_unit: String,
    pub max_qty: f64,
    pub tent_types: String,
    pub active: f64,
    pub sort: f64,
}

#[derive(Deserialize)]
pub struct OfferRow {
    pub event_id: f64,
    pub tent_type_id: f64,
    pub capacity: Option<f64>,
    pub price: Option<f64>,
}

#[derive(Deserialize)]
pub struct EventServiceRow {
    pub event_id: f64,
    pub service_id: f64,
    pub price: Option<f64>,
}

#[derive(Deserialize)]
struct TakenRow {
    event_slug: String,
    tent_type_id: Option<f64>,
    n: f64,
}

#[derive(Deserialize)]
struct SettingRow {
    key: String,
    value: String,
}

pub struct Settings {
    pub pricing_enabled: bool,
    pub currency: String,
}

pub struct Catalog {
    pub settings: Settings,
    pub tent_types: Vec<TentTypeRow>,
    pub services: Vec<ServiceRow>,
    offers: Vec<OfferRow>,
    event_services: Vec<EventServiceRow>,
    taken: Vec<TakenRow>,
}

fn price(v: Option<f64>) -> Option<i64> {
    v.map(|p| p.round() as i64)
}

pub async fn load_catalog(state: &AppState) -> ApiResult<Catalog> {
    let db = state.env.d1("DB")?;
    let res = db
        .batch(vec![
            db.prepare("SELECT key, value FROM settings"),
            db.prepare("SELECT * FROM tent_types ORDER BY sort, id"),
            db.prepare("SELECT * FROM services ORDER BY sort, id"),
            db.prepare("SELECT * FROM event_tent_types"),
            db.prepare("SELECT * FROM event_services"),
            // a request holds its spot unless it was declined
            db.prepare("SELECT event_slug, tent_type_id, COUNT(*) AS n FROM tent_requests WHERE status != 'declined' GROUP BY event_slug, tent_type_id"),
        ])
        .await?;
    let settings = res[0].results::<SettingRow>()?;
    let get = |k: &str| {
        settings
            .iter()
            .find(|s| s.key == k)
            .map(|s| s.value.clone())
    };
    Ok(Catalog {
        settings: Settings {
            pricing_enabled: get("pricing_enabled").as_deref() != Some("0"),
            currency: get("currency").unwrap_or_else(|| "USD".into()),
        },
        tent_types: res[1].results()?,
        services: res[2].results()?,
        offers: res[3].results()?,
        event_services: res[4].results()?,
        taken: res[5].results()?,
    })
}

pub fn tent_type_json(t: &TentTypeRow) -> Value {
    json!({
        "id": t.id as i64, "key": t.key,
        "name": { "en": t.name_en, "ar": t.name_ar },
        "description": { "en": t.description_en, "ar": t.description_ar },
        "width": t.width_m, "depth": t.depth_m,
        "price": price(t.price), "unit": t.price_unit, "color": t.color,
        "active": flag(t.active), "sort": t.sort as i64,
    })
}

pub fn service_json(s: &ServiceRow) -> Value {
    json!({
        "id": s.id as i64, "key": s.key,
        "name": { "en": s.name_en, "ar": s.name_ar },
        "description": { "en": s.description_en, "ar": s.description_ar },
        "price": price(s.price), "unit": s.price_unit, "maxQty": s.max_qty as i64,
        "tentTypes": json_strings(&s.tent_types),
        "active": flag(s.active), "sort": s.sort as i64,
    })
}

/// One tent type as a festival offers it: price, capacity and spots left.
pub struct Offer<'a> {
    pub tent: &'a TentTypeRow,
    pub price: Option<i64>,
    pub capacity: Option<i64>,
    pub taken: i64,
}

impl Offer<'_> {
    pub fn left(&self) -> Option<i64> {
        self.capacity.map(|c| (c - self.taken).max(0))
    }
}

pub struct ServiceOffer<'a> {
    pub service: &'a ServiceRow,
    pub price: Option<i64>,
}

impl ServiceOffer<'_> {
    pub fn fits(&self, tent_key: &str) -> bool {
        let list = json_strings(&self.service.tent_types);
        list.is_empty() || list.iter().any(|k| k == tent_key)
    }
}

impl Catalog {
    pub fn offers(&self, event_id: f64, slug: &str) -> Vec<Offer<'_>> {
        let mut out: Vec<Offer<'_>> = self
            .offers
            .iter()
            .filter(|o| o.event_id == event_id)
            .filter_map(|o| {
                let tent = self
                    .tent_types
                    .iter()
                    .find(|t| t.id == o.tent_type_id && flag(t.active))?;
                let taken = self
                    .taken
                    .iter()
                    .filter(|r| r.event_slug == slug && r.tent_type_id == Some(tent.id))
                    .map(|r| r.n as i64)
                    .sum();
                Some(Offer {
                    tent,
                    price: price(o.price).or(price(tent.price)),
                    capacity: o.capacity.map(|c| c as i64),
                    taken,
                })
            })
            .collect();
        out.sort_by(|a, b| {
            (a.tent.sort, a.tent.id)
                .partial_cmp(&(b.tent.sort, b.tent.id))
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        out
    }

    pub fn service_offers(&self, event_id: f64) -> Vec<ServiceOffer<'_>> {
        let mut out: Vec<ServiceOffer<'_>> = self
            .event_services
            .iter()
            .filter(|o| o.event_id == event_id)
            .filter_map(|o| {
                let service = self
                    .services
                    .iter()
                    .find(|s| s.id == o.service_id && flag(s.active))?;
                Some(ServiceOffer {
                    service,
                    price: price(o.price).or(price(service.price)),
                })
            })
            .collect();
        out.sort_by(|a, b| {
            (a.service.sort, a.service.id)
                .partial_cmp(&(b.service.sort, b.service.id))
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        out
    }

    /// What the website shows for a festival's tents and services.
    pub fn public_offers_json(&self, event_id: f64, slug: &str, prices: bool) -> (Value, Value) {
        let show = |p: Option<i64>| if prices { json!(p) } else { Value::Null };
        let tents = self
            .offers(event_id, slug)
            .iter()
            .map(|o| {
                json!({
                    "key": o.tent.key,
                    "name": { "en": o.tent.name_en, "ar": o.tent.name_ar },
                    "description": { "en": o.tent.description_en, "ar": o.tent.description_ar },
                    "width": o.tent.width_m, "depth": o.tent.depth_m, "color": o.tent.color,
                    "price": show(o.price), "unit": o.tent.price_unit,
                    "capacity": o.capacity, "left": o.left(),
                    "soldOut": o.left() == Some(0),
                })
            })
            .collect::<Vec<_>>();
        let services = self
            .service_offers(event_id)
            .iter()
            .map(|s| {
                json!({
                    "key": s.service.key,
                    "name": { "en": s.service.name_en, "ar": s.service.name_ar },
                    "description": { "en": s.service.description_en, "ar": s.service.description_ar },
                    "price": show(s.price), "unit": s.service.price_unit,
                    "maxQty": s.service.max_qty as i64,
                    "tentTypes": json_strings(&s.service.tent_types),
                })
            })
            .collect::<Vec<_>>();
        (json!(tents), json!(services))
    }

    /// The admin view of a festival's offers (ids, overrides, bookings).
    pub fn admin_offers_json(&self, event_id: f64, slug: &str) -> (Value, Value) {
        let tents = self
            .offers
            .iter()
            .filter(|o| o.event_id == event_id)
            .map(|o| {
                let taken: i64 = self
                    .taken
                    .iter()
                    .filter(|r| r.event_slug == slug && r.tent_type_id == Some(o.tent_type_id))
                    .map(|r| r.n as i64)
                    .sum();
                json!({ "tentTypeId": o.tent_type_id as i64, "capacity": o.capacity.map(|c| c as i64), "price": price(o.price), "taken": taken })
            })
            .collect::<Vec<_>>();
        let services = self
            .event_services
            .iter()
            .filter(|o| o.event_id == event_id)
            .map(|o| json!({ "serviceId": o.service_id as i64, "price": price(o.price) }))
            .collect::<Vec<_>>();
        (json!(tents), json!(services))
    }
}

/* ---------------- quotes ---------------- */

pub struct QuoteLine {
    pub key: String,
    pub qty: i64,
    pub unit_price: Option<i64>,
    pub unit: String,
}

impl QuoteLine {
    pub fn amount(&self, days: i64) -> Option<i64> {
        let per = if self.unit == "day" { days } else { 1 };
        self.unit_price.map(|p| p * self.qty * per)
    }
}

pub struct Quote {
    pub lines: Vec<QuoteLine>,
    pub days: i64,
    pub total: i64,
    pub partial: bool,
}

pub fn quote(lines: Vec<QuoteLine>, days: i64) -> Quote {
    let total = lines.iter().filter_map(|l| l.amount(days)).sum();
    let partial = lines.iter().any(|l| l.unit_price.is_none());
    Quote {
        lines,
        days,
        total,
        partial,
    }
}

/* ---------------- admin: catalog ---------------- */

fn db(state: &AppState) -> worker::Result<worker::D1Database> {
    state.env.d1("DB")
}

fn loc_pair(body: &Value, field: &str, max: usize, req: bool) -> ApiResult<(String, String)> {
    let v = body.get(field).cloned().unwrap_or(Value::Null);
    let one = |lang: &str| -> ApiResult<String> {
        let label = format!("{field} ({lang})");
        let inner = json!({ label.as_str(): v.get(lang).cloned().unwrap_or(Value::Null) });
        Ok(text(&inner, &label, max, req)?.unwrap_or_default())
    };
    Ok((one("en")?, one("ar")?))
}

fn unit(body: &Value) -> ApiResult<String> {
    match body.get("unit").and_then(Value::as_str) {
        None | Some("event") => Ok("event".into()),
        Some("day") => Ok("day".into()),
        _ => Err(bad("unit must be event or day")),
    }
}

fn metres(body: &Value, field: &str) -> ApiResult<Option<f64>> {
    match body.get(field) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => match v.as_f64() {
            Some(n) if n > 0.0 && n <= 100.0 => Ok(Some((n * 10.0).round() / 10.0)),
            _ => Err(bad(format!("{field} must be a size in metres (up to 100)"))),
        },
    }
}

async fn unique_key(state: &AppState, table: &str, wanted: &str) -> ApiResult<String> {
    let base: String = slugify(wanted).chars().take(40).collect();
    let base = if base.is_empty() {
        "item".to_string()
    } else {
        base
    };
    let mut key = base.clone();
    for n in 2..50 {
        let used = db(state)?
            .prepare(format!("SELECT COUNT(*) AS n FROM {table} WHERE key = ?1"))
            .bind(&[key.as_str().into()])?
            .first::<f64>(Some("n"))
            .await?
            .unwrap_or(0.0);
        if used == 0.0 {
            return Ok(key);
        }
        key = format!("{base}-{n}");
    }
    Err(bad("Please choose a different name"))
}

#[worker::send]
pub async fn get_catalog(State(state): State<AppState>, headers: HeaderMap) -> ApiResult {
    let user = require_admin(&state, &headers, None).await?;
    if !user.can(Perm::Events) && !user.can(Perm::Tents) {
        return Err(ApiError::Forbidden("You don't have permission for this"));
    }
    let c = load_catalog(&state).await?;
    let used = |id: f64| {
        c.taken
            .iter()
            .filter(|r| r.tent_type_id == Some(id))
            .map(|r| r.n as i64)
            .sum::<i64>()
    };
    let tents = c
        .tent_types
        .iter()
        .map(|t| {
            let mut v = tent_type_json(t);
            v["requests"] = json!(used(t.id));
            v["festivals"] = json!(c.offers.iter().filter(|o| o.tent_type_id == t.id).count());
            v
        })
        .collect::<Vec<_>>();
    let services = c
        .services
        .iter()
        .map(|s| {
            let mut v = service_json(s);
            v["festivals"] = json!(
                c.event_services
                    .iter()
                    .filter(|o| o.service_id == s.id)
                    .count()
            );
            v
        })
        .collect::<Vec<_>>();
    Ok(ok_json(json!({
        "settings": { "pricingEnabled": c.settings.pricing_enabled, "currency": c.settings.currency },
        "currencies": CURRENCIES,
        "tentTypes": tents,
        "services": services,
    })))
}

#[worker::send]
pub async fn update_settings(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Events)).await?;
    let body = read_json(&headers, &body)?;
    let d = db(&state)?;
    let mut stmts = vec![];
    let mut changes = vec![];
    if let Some(on) = boolean(&body, "pricingEnabled") {
        stmts.push(d.prepare("INSERT INTO settings (key, value) VALUES ('pricing_enabled', ?1) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')").bind(&[if on { "1" } else { "0" }.into()])?);
        changes.push(format!("pricing={}", if on { "on" } else { "off" }));
    }
    if let Some(c) = body.get("currency") {
        let c = c.as_str().unwrap_or("");
        if !CURRENCIES.contains(&c) {
            return Err(bad("currency is not supported"));
        }
        stmts.push(d.prepare("INSERT INTO settings (key, value) VALUES ('currency', ?1) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')").bind(&[c.into()])?);
        changes.push(format!("currency={c}"));
    }
    if stmts.is_empty() {
        return Err(bad("Nothing to change"));
    }
    d.batch(stmts).await?;
    audit(
        &state,
        &user,
        "settings.update",
        "settings",
        &changes.join(" "),
    )
    .await;
    let c = load_catalog(&state).await?;
    Ok(ok_json(
        json!({ "ok": true, "settings": { "pricingEnabled": c.settings.pricing_enabled, "currency": c.settings.currency } }),
    ))
}

struct TentTypeInput {
    name: (String, String),
    description: (String, String),
    width: Option<f64>,
    depth: Option<f64>,
    price: Option<i64>,
    unit: String,
    color: String,
    active: bool,
    sort: i64,
}

fn parse_tent_type(body: &Value, current: Option<&TentTypeRow>) -> ApiResult<TentTypeInput> {
    let color = match body.get("color").and_then(Value::as_str) {
        Some(c) if is_hex_color(c) => c.to_lowercase(),
        None => current
            .map(|t| t.color.clone())
            .unwrap_or_else(|| "#ffc83d".into()),
        _ => return Err(bad("color must be like #ffc83d")),
    };
    Ok(TentTypeInput {
        name: loc_pair(body, "name", 60, true)?,
        description: loc_pair(body, "description", 200, false)?,
        width: metres(body, "width")?,
        depth: metres(body, "depth")?,
        price: int_opt(body, "price", 0, MAX_PRICE)?,
        unit: unit(body)?,
        color,
        active: boolean(body, "active").unwrap_or(current.is_none_or(|t| flag(t.active))),
        sort: int_opt(body, "sort", 0, 10_000)?.unwrap_or(current.map_or(0, |t| t.sort as i64)),
    })
}

fn opt_num<T: Into<f64>>(v: Option<T>) -> JsValue {
    v.map(|n| JsValue::from_f64(n.into()))
        .unwrap_or(JsValue::NULL)
}

fn opt_price(v: Option<i64>) -> JsValue {
    v.map(|n| JsValue::from_f64(n as f64))
        .unwrap_or(JsValue::NULL)
}

async fn tent_type_by_id(state: &AppState, id: i64) -> ApiResult<TentTypeRow> {
    db(state)?
        .prepare("SELECT * FROM tent_types WHERE id = ?1")
        .bind(&[JsValue::from_f64(id as f64)])?
        .first::<TentTypeRow>(None)
        .await?
        .ok_or(ApiError::NotFound)
}

#[worker::send]
pub async fn create_tent_type(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Events)).await?;
    let body = read_json(&headers, &body)?;
    let t = parse_tent_type(&body, None)?;
    let key = unique_key(&state, "tent_types", &t.name.0).await?;
    let row = db(&state)?
        .prepare("INSERT INTO tent_types (key, name_en, name_ar, description_en, description_ar, width_m, depth_m, price, price_unit, color, active, sort) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12) RETURNING *")
        .bind(&[
            key.as_str().into(), t.name.0.as_str().into(), t.name.1.as_str().into(),
            t.description.0.as_str().into(), t.description.1.as_str().into(),
            opt_num(t.width), opt_num(t.depth), opt_price(t.price), t.unit.as_str().into(),
            t.color.as_str().into(), b(t.active).into(), JsValue::from_f64(t.sort as f64),
        ])?
        .first::<TentTypeRow>(None)
        .await?
        .ok_or(ApiError::Internal("tent type missing after insert".into()))?;
    audit(
        &state,
        &user,
        "tent-type.create",
        &format!("tent-type:{key}"),
        &t.name.0,
    )
    .await;
    Ok((
        StatusCode::CREATED,
        axum::Json(json!({ "ok": true, "tentType": tent_type_json(&row) })),
    )
        .into_response())
}

#[worker::send]
pub async fn update_tent_type(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Events)).await?;
    let current = tent_type_by_id(&state, id).await?;
    let body = read_json(&headers, &body)?;
    let t = parse_tent_type(&body, Some(&current))?;
    let row = db(&state)?
        .prepare("UPDATE tent_types SET name_en = ?1, name_ar = ?2, description_en = ?3, description_ar = ?4, width_m = ?5, depth_m = ?6, price = ?7, price_unit = ?8, color = ?9, active = ?10, sort = ?11, updated_at = datetime('now') WHERE id = ?12 RETURNING *")
        .bind(&[
            t.name.0.as_str().into(), t.name.1.as_str().into(),
            t.description.0.as_str().into(), t.description.1.as_str().into(),
            opt_num(t.width), opt_num(t.depth), opt_price(t.price), t.unit.as_str().into(),
            t.color.as_str().into(), b(t.active).into(), JsValue::from_f64(t.sort as f64),
            JsValue::from_f64(id as f64),
        ])?
        .first::<TentTypeRow>(None)
        .await?
        .ok_or(ApiError::NotFound)?;
    audit(
        &state,
        &user,
        "tent-type.update",
        &format!("tent-type:{}", row.key),
        &t.name.0,
    )
    .await;
    Ok(ok_json(
        json!({ "ok": true, "tentType": tent_type_json(&row) }),
    ))
}

#[worker::send]
pub async fn delete_tent_type(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    uri: Uri,
    headers: HeaderMap,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Events)).await?;
    let current = tent_type_by_id(&state, id).await?;
    let d = db(&state)?;
    let used = d
        .prepare("SELECT COUNT(*) AS n FROM tent_requests WHERE tent_type_id = ?1")
        .bind(&[JsValue::from_f64(id as f64)])?
        .first::<f64>(Some("n"))
        .await?
        .unwrap_or(0.0);
    if used > 0.0 {
        return Err(ApiError::Conflict(
            "Vendors already asked for this tent type. Switch it off instead, so their requests keep it.",
        ));
    }
    d.prepare("DELETE FROM tent_types WHERE id = ?1")
        .bind(&[JsValue::from_f64(id as f64)])?
        .run()
        .await?;
    audit(
        &state,
        &user,
        "tent-type.delete",
        &format!("tent-type:{}", current.key),
        &current.name_en,
    )
    .await;
    Ok(ok_json(json!({ "ok": true })))
}

struct ServiceInput {
    name: (String, String),
    description: (String, String),
    price: Option<i64>,
    unit: String,
    max_qty: i64,
    tent_types: Vec<String>,
    active: bool,
    sort: i64,
}

async fn parse_service(
    state: &AppState,
    body: &Value,
    current: Option<&ServiceRow>,
) -> ApiResult<ServiceInput> {
    let keys: Vec<String> = db(state)?
        .prepare("SELECT key FROM tent_types")
        .all()
        .await?
        .results::<Value>()?
        .iter()
        .filter_map(|r| r.get("key").and_then(Value::as_str).map(String::from))
        .collect();
    let tent_types = match body.get("tentTypes") {
        None | Some(Value::Null) => current
            .map(|s| json_strings(&s.tent_types))
            .unwrap_or_default(),
        Some(Value::Array(items)) => {
            let mut out: Vec<String> = vec![];
            for k in items {
                let k = k
                    .as_str()
                    .ok_or_else(|| bad("tentTypes must be a list of tent type keys"))?;
                if !keys.iter().any(|x| x == k) {
                    return Err(bad(format!("Unknown tent type: {k}")));
                }
                if !out.iter().any(|x| x == k) {
                    out.push(k.to_string());
                }
            }
            out
        }
        _ => return Err(bad("tentTypes must be a list")),
    };
    Ok(ServiceInput {
        name: loc_pair(body, "name", 60, true)?,
        description: loc_pair(body, "description", 200, false)?,
        price: int_opt(body, "price", 0, MAX_PRICE)?,
        unit: unit(body)?,
        max_qty: int_opt(body, "maxQty", 1, 20)?.unwrap_or(current.map_or(1, |s| s.max_qty as i64)),
        tent_types,
        active: boolean(body, "active").unwrap_or(current.is_none_or(|s| flag(s.active))),
        sort: int_opt(body, "sort", 0, 10_000)?.unwrap_or(current.map_or(0, |s| s.sort as i64)),
    })
}

async fn service_by_id(state: &AppState, id: i64) -> ApiResult<ServiceRow> {
    db(state)?
        .prepare("SELECT * FROM services WHERE id = ?1")
        .bind(&[JsValue::from_f64(id as f64)])?
        .first::<ServiceRow>(None)
        .await?
        .ok_or(ApiError::NotFound)
}

#[worker::send]
pub async fn create_service(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Events)).await?;
    let body = read_json(&headers, &body)?;
    let s = parse_service(&state, &body, None).await?;
    let key = unique_key(&state, "services", &s.name.0).await?;
    let row = db(&state)?
        .prepare("INSERT INTO services (key, name_en, name_ar, description_en, description_ar, price, price_unit, max_qty, tent_types, active, sort) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11) RETURNING *")
        .bind(&[
            key.as_str().into(), s.name.0.as_str().into(), s.name.1.as_str().into(),
            s.description.0.as_str().into(), s.description.1.as_str().into(),
            opt_price(s.price), s.unit.as_str().into(), JsValue::from_f64(s.max_qty as f64),
            serde_json::to_string(&s.tent_types).unwrap_or_else(|_| "[]".into()).as_str().into(),
            b(s.active).into(), JsValue::from_f64(s.sort as f64),
        ])?
        .first::<ServiceRow>(None)
        .await?
        .ok_or(ApiError::Internal("service missing after insert".into()))?;
    audit(
        &state,
        &user,
        "service.create",
        &format!("service:{key}"),
        &s.name.0,
    )
    .await;
    Ok((
        StatusCode::CREATED,
        axum::Json(json!({ "ok": true, "service": service_json(&row) })),
    )
        .into_response())
}

#[worker::send]
pub async fn update_service(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Events)).await?;
    let current = service_by_id(&state, id).await?;
    let body = read_json(&headers, &body)?;
    let s = parse_service(&state, &body, Some(&current)).await?;
    let row = db(&state)?
        .prepare("UPDATE services SET name_en = ?1, name_ar = ?2, description_en = ?3, description_ar = ?4, price = ?5, price_unit = ?6, max_qty = ?7, tent_types = ?8, active = ?9, sort = ?10, updated_at = datetime('now') WHERE id = ?11 RETURNING *")
        .bind(&[
            s.name.0.as_str().into(), s.name.1.as_str().into(),
            s.description.0.as_str().into(), s.description.1.as_str().into(),
            opt_price(s.price), s.unit.as_str().into(), JsValue::from_f64(s.max_qty as f64),
            serde_json::to_string(&s.tent_types).unwrap_or_else(|_| "[]".into()).as_str().into(),
            b(s.active).into(), JsValue::from_f64(s.sort as f64), JsValue::from_f64(id as f64),
        ])?
        .first::<ServiceRow>(None)
        .await?
        .ok_or(ApiError::NotFound)?;
    audit(
        &state,
        &user,
        "service.update",
        &format!("service:{}", row.key),
        &s.name.0,
    )
    .await;
    Ok(ok_json(
        json!({ "ok": true, "service": service_json(&row) }),
    ))
}

#[worker::send]
pub async fn delete_service(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    uri: Uri,
    headers: HeaderMap,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_admin(&state, &headers, Some(Perm::Events)).await?;
    let current = service_by_id(&state, id).await?;
    // requests keep their own copy of the services they asked for, so deleting is safe
    db(&state)?
        .prepare("DELETE FROM services WHERE id = ?1")
        .bind(&[JsValue::from_f64(id as f64)])?
        .run()
        .await?;
    audit(
        &state,
        &user,
        "service.delete",
        &format!("service:{}", current.key),
        &current.name_en,
    )
    .await;
    Ok(ok_json(json!({ "ok": true })))
}

/* ---------------- festival offers (used by event create/update) ---------------- */

pub struct OfferInput {
    pub tent_type_id: i64,
    pub capacity: Option<i64>,
    pub price: Option<i64>,
}

pub struct ServiceOfferInput {
    pub service_id: i64,
    pub price: Option<i64>,
}

/// Parsed `tents` / `services` lists; `None` = not sent (keep what's there).
pub type OfferLists = (Option<Vec<OfferInput>>, Option<Vec<ServiceOfferInput>>);

/// `offers: [{ tentTypeId, capacity, price }]`, `serviceOffers: [{ serviceId, price }]`
/// (the shape the admin API returns); missing = keep as is.
pub fn parse_offers(body: &Value, catalog: &Catalog) -> ApiResult<OfferLists> {
    let tents = match body.get("offers") {
        None | Some(Value::Null) => None,
        Some(Value::Array(items)) => {
            let mut out: Vec<OfferInput> = vec![];
            for it in items {
                let id = int_opt(it, "tentTypeId", 1, i64::MAX >> 11)?
                    .ok_or_else(|| bad("offers: each needs a tentTypeId"))?;
                if !catalog.tent_types.iter().any(|t| t.id as i64 == id) {
                    return Err(bad("offers: unknown tent type"));
                }
                if out.iter().any(|o| o.tent_type_id == id) {
                    continue;
                }
                out.push(OfferInput {
                    tent_type_id: id,
                    capacity: int_opt(it, "capacity", 0, MAX_CAPACITY)?,
                    price: int_opt(it, "price", 0, MAX_PRICE)?,
                });
            }
            Some(out)
        }
        _ => return Err(bad("offers must be a list")),
    };
    let services = match body.get("serviceOffers") {
        None | Some(Value::Null) => None,
        Some(Value::Array(items)) => {
            let mut out: Vec<ServiceOfferInput> = vec![];
            for it in items {
                let id = int_opt(it, "serviceId", 1, i64::MAX >> 11)?
                    .ok_or_else(|| bad("serviceOffers: each needs a serviceId"))?;
                if !catalog.services.iter().any(|s| s.id as i64 == id) {
                    return Err(bad("serviceOffers: unknown service"));
                }
                if out.iter().any(|o| o.service_id == id) {
                    continue;
                }
                out.push(ServiceOfferInput {
                    service_id: id,
                    price: int_opt(it, "price", 0, MAX_PRICE)?,
                });
            }
            Some(out)
        }
        _ => return Err(bad("serviceOffers must be a list")),
    };
    Ok((tents, services))
}

/// Replace a festival's offers in one transaction.
pub async fn save_offers(
    state: &AppState,
    event_id: i64,
    tents: Option<Vec<OfferInput>>,
    services: Option<Vec<ServiceOfferInput>>,
) -> ApiResult<()> {
    let d = db(state)?;
    let ev = JsValue::from_f64(event_id as f64);
    let mut stmts = vec![];
    if let Some(list) = tents {
        stmts.push(
            d.prepare("DELETE FROM event_tent_types WHERE event_id = ?1")
                .bind(std::slice::from_ref(&ev))?,
        );
        for o in list {
            stmts.push(
                d.prepare("INSERT INTO event_tent_types (event_id, tent_type_id, capacity, price) VALUES (?1, ?2, ?3, ?4)")
                    .bind(&[ev.clone(), JsValue::from_f64(o.tent_type_id as f64), opt_price(o.capacity), opt_price(o.price)])?,
            );
        }
    }
    if let Some(list) = services {
        stmts.push(
            d.prepare("DELETE FROM event_services WHERE event_id = ?1")
                .bind(std::slice::from_ref(&ev))?,
        );
        for o in list {
            stmts.push(
                d.prepare(
                    "INSERT INTO event_services (event_id, service_id, price) VALUES (?1, ?2, ?3)",
                )
                .bind(&[
                    ev.clone(),
                    JsValue::from_f64(o.service_id as f64),
                    opt_price(o.price),
                ])?,
            );
        }
    }
    if !stmts.is_empty() {
        d.batch(stmts).await?;
    }
    Ok(())
}

/// New festivals offer every active tent type and service, with no limits.
pub fn default_offers(catalog: &Catalog) -> (Vec<OfferInput>, Vec<ServiceOfferInput>) {
    (
        catalog
            .tent_types
            .iter()
            .filter(|t| flag(t.active))
            .map(|t| OfferInput {
                tent_type_id: t.id as i64,
                capacity: None,
                price: None,
            })
            .collect(),
        catalog
            .services
            .iter()
            .filter(|s| flag(s.active))
            .map(|s| ServiceOfferInput {
                service_id: s.id as i64,
                price: None,
            })
            .collect(),
    )
}
