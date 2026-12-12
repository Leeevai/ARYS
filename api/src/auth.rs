//! Accounts, sessions and permissions.
//!
//! One `users` table holds members and admins. Admin rights are booleans on the
//! row; the emails in the SUPER_ADMIN_EMAILS secret are always super admins
//! (every permission, can't be disabled, demoted or deleted).
//!
//! Sessions: a random token in an HttpOnly, Secure, SameSite=Lax cookie; only
//! its SHA-256 is stored. Every cookie-authenticated write also passes a
//! same-origin check (see input::require_same_origin).

use axum::{
    body::Bytes,
    extract::State,
    http::{HeaderMap, HeaderValue, Uri, header},
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use worker::wasm_bindgen::JsValue;

use crate::AppState;
use crate::crypto::{
    code_hash, generate_password, hash_password, login_code, session_id, token, verify_password,
};
use crate::data::INTEREST_IDS;
use crate::email;
use crate::error::{ApiError, ApiResult, bad, ok_json};
use crate::input::{id_list, ip_hash, read_json, require_same_origin, required, text, user_agent};
use crate::util::{PHONE_ERROR, flag, is_email, json_strings, normalize_phone};

pub const COOKIE: &str = "__Host-arys";
const SESSION_DAYS: u32 = 30;
const MIN_PASSWORD: usize = 10;

#[derive(Deserialize, Clone)]
pub struct UserRow {
    pub id: f64,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub name: String,
    pub password_hash: Option<String>,
    pub is_admin: f64,
    pub can_manage_events: f64,
    pub can_manage_tents: f64,
    pub can_view_members: f64,
    pub can_manage_admins: f64,
    pub disabled: f64,
    pub interests: String,
    pub lang: String,
    pub source: String,
    pub created_at: String,
    pub last_login_at: Option<String>,
    #[serde(default)]
    pub email_verified: f64,
}

#[derive(Serialize, Clone, Copy, Default)]
pub struct Perms {
    pub events: bool,
    pub tents: bool,
    pub members: bool,
    pub admins: bool,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct User {
    pub id: i64,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub name: String,
    pub is_admin: bool,
    pub is_super: bool,
    pub perms: Perms,
    pub disabled: bool,
    pub interests: Vec<String>,
    pub lang: String,
    pub source: String,
    pub has_password: bool,
    pub email_verified: bool,
    pub created_at: String,
    pub last_login_at: Option<String>,
}

#[derive(Clone, Copy)]
pub enum Perm {
    Events,
    Tents,
    Members,
    Admins,
}

impl User {
    pub fn can(&self, p: Perm) -> bool {
        self.is_super
            || (self.is_admin
                && match p {
                    Perm::Events => self.perms.events,
                    Perm::Tents => self.perms.tents,
                    Perm::Members => self.perms.members,
                    Perm::Admins => self.perms.admins,
                })
    }
}

pub fn super_emails(state: &AppState) -> Vec<String> {
    state
        .env
        .secret("SUPER_ADMIN_EMAILS")
        .map(|s| s.to_string())
        .unwrap_or_default()
        .split(',')
        .map(|e| e.trim().to_lowercase())
        .filter(|e| !e.is_empty())
        .collect()
}

impl UserRow {
    pub fn to_user(&self, supers: &[String]) -> User {
        let is_super = self
            .email
            .as_deref()
            .is_some_and(|e| supers.iter().any(|s| s.eq_ignore_ascii_case(e)));
        let all = is_super;
        User {
            id: self.id as i64,
            email: self.email.clone(),
            phone: self.phone.clone(),
            name: self.name.clone(),
            is_admin: all || flag(self.is_admin),
            is_super,
            perms: Perms {
                events: all || flag(self.can_manage_events),
                tents: all || flag(self.can_manage_tents),
                members: all || flag(self.can_view_members),
                admins: all || flag(self.can_manage_admins),
            },
            disabled: !is_super && flag(self.disabled),
            interests: json_strings(&self.interests),
            lang: self.lang.clone(),
            source: self.source.clone(),
            has_password: self.password_hash.is_some(),
            email_verified: flag(self.email_verified),
            created_at: self.created_at.clone(),
            last_login_at: self.last_login_at.clone(),
        }
    }
}

fn pepper(state: &AppState) -> ApiResult<String> {
    state
        .env
        .secret("PASSWORD_PEPPER")
        .map(|s| s.to_string())
        .map_err(|_| ApiError::Internal("PASSWORD_PEPPER is not set".into()))
}

fn cookie_value(headers: &HeaderMap, name: &str) -> Option<String> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .find_map(|part| {
            let (k, v) = part.trim().split_once('=')?;
            (k == name).then(|| v.to_string())
        })
}

fn set_cookie(token: &str, max_age: u32) -> HeaderValue {
    HeaderValue::from_str(&format!(
        "{COOKIE}={token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age={max_age}"
    ))
    .expect("valid cookie")
}

/// The signed-in user for this request, if any.
pub async fn current_user(state: &AppState, headers: &HeaderMap) -> ApiResult<Option<User>> {
    let Some(tok) = cookie_value(headers, COOKIE) else {
        return Ok(None);
    };
    if tok.len() > 100 {
        return Ok(None);
    }
    let row = state
        .env
        .d1("DB")?
        .prepare("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?1 AND s.expires_at > datetime('now')")
        .bind(&[session_id(&tok).into()])?
        .first::<UserRow>(None)
        .await?;
    Ok(row
        .map(|r| r.to_user(&super_emails(state)))
        .filter(|u| !u.disabled))
}

pub async fn require_user(state: &AppState, headers: &HeaderMap) -> ApiResult<User> {
    current_user(state, headers)
        .await?
        .ok_or(ApiError::Unauthorized)
}

/// Signed-in admin, optionally with a specific permission.
pub async fn require_admin(
    state: &AppState,
    headers: &HeaderMap,
    perm: Option<Perm>,
) -> ApiResult<User> {
    let user = require_user(state, headers).await?;
    if !user.is_admin {
        return Err(ApiError::Forbidden("Admins only"));
    }
    if let Some(p) = perm
        && !user.can(p)
    {
        return Err(ApiError::Forbidden("You don't have permission for this"));
    }
    Ok(user)
}

pub async fn audit(state: &AppState, user: &User, action: &str, target: &str, detail: &str) {
    let result = async {
        state
            .env
            .d1("DB")?
            .prepare("INSERT INTO audit_log (user_id, user_email, action, target, detail) VALUES (?1, ?2, ?3, ?4, ?5)")
            .bind(&[(user.id as f64).into(), user.email.as_deref().unwrap_or(&user.name).into(), action.into(), target.into(), detail.into()])?
            .run()
            .await
    }
    .await;
    if let Err(e) = result {
        worker::console_error!("audit failed: {e}");
    }
}

async fn start_session(
    state: &AppState,
    user_id: i64,
    headers: &HeaderMap,
    method: &str,
) -> ApiResult<HeaderValue> {
    let tok = token();
    let db = state.env.d1("DB")?;
    db.prepare(format!("INSERT INTO sessions (id, user_id, expires_at, user_agent, ip_hash, method) VALUES (?1, ?2, datetime('now', '+{SESSION_DAYS} days'), ?3, ?4, ?5)"))
        .bind(&[session_id(&tok).into(), (user_id as f64).into(), user_agent(headers).into(), ip_hash(state, headers).into(), method.into()])?
        .run()
        .await?;
    db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?1")
        .bind(&[(user_id as f64).into()])?
        .run()
        .await?;
    // keep the table small: drop expired sessions now and then
    db.prepare("DELETE FROM sessions WHERE expires_at < datetime('now')")
        .run()
        .await?;
    Ok(set_cookie(&tok, SESSION_DAYS * 86_400))
}

fn with_cookie(mut res: Response, cookie: HeaderValue) -> Response {
    res.headers_mut().insert(header::SET_COOKIE, cookie);
    res
}

async fn load_user_by_email(state: &AppState, email: &str) -> ApiResult<Option<UserRow>> {
    Ok(state
        .env
        .d1("DB")?
        .prepare("SELECT * FROM users WHERE email = ?1")
        .bind(&[email.into()])?
        .first::<UserRow>(None)
        .await?)
}

async fn count(state: &AppState, sql: &str, args: &[JsValue]) -> ApiResult<f64> {
    Ok(state
        .env
        .d1("DB")?
        .prepare(sql)
        .bind(args)?
        .first::<f64>(Some("n"))
        .await?
        .unwrap_or(0.0))
}

fn password_field(body: &Value, field: &str) -> ApiResult<String> {
    let p = body.get(field).and_then(Value::as_str).unwrap_or("");
    if p.chars().count() < MIN_PASSWORD {
        return Err(bad(format!(
            "Password must be at least {MIN_PASSWORD} characters"
        )));
    }
    if p.len() > 200 {
        return Err(bad("Password is too long"));
    }
    Ok(p.to_string())
}

/* ---------------- endpoints ---------------- */

/// GET /api/auth/config: what the sign-in screen should offer.
pub async fn config(State(state): State<AppState>) -> Response {
    ok_json(json!({ "emailCodes": email::enabled(&state.env), "minPassword": MIN_PASSWORD }))
}

/// GET /api/me
#[worker::send]
#[worker::send]
pub async fn me(State(state): State<AppState>, headers: HeaderMap) -> ApiResult {
    let user = current_user(&state, &headers).await?;
    let fresh = user.is_some() && fresh_code_session(&state, &headers).await?;
    Ok(ok_json(json!({ "user": user, "freshCodeLogin": fresh })))
}

/// Signed in with an email code in the last 15 minutes (may reset the password).
async fn fresh_code_session(state: &AppState, headers: &HeaderMap) -> ApiResult<bool> {
    let Some(tok) = cookie_value(headers, COOKIE) else {
        return Ok(false);
    };
    Ok(count(
        state,
        "SELECT COUNT(*) AS n FROM sessions WHERE id = ?1 AND method = 'code' AND created_at > datetime('now', '-15 minutes')",
        &[session_id(&tok).into()],
    )
    .await?
        > 0.0)
}

/// POST /api/auth/login { email, password }
#[worker::send]
pub async fn login(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let body = read_json(&headers, &body)?;
    let email = required(&body, "email", 160)?.to_lowercase();
    let password = body
        .get("password")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    if password.is_empty() || password.len() > 200 {
        return Err(ApiError::Auth("Wrong email or password"));
    }
    let ip = ip_hash(&state, &headers);
    // Limits: 10 failures per visitor, 5 per visitor and account, and a high
    // per-account ceiling against spread-out guessing. A stranger can't lock
    // the real owner out with a handful of wrong passwords.
    let fails_ip = count(&state, "SELECT COUNT(*) AS n FROM login_attempts WHERE ip_hash = ?1 AND ok = 0 AND created_at > datetime('now', '-15 minutes')", &[ip.as_str().into()]).await?;
    let fails_pair = count(&state, "SELECT COUNT(*) AS n FROM login_attempts WHERE ip_hash = ?1 AND email = ?2 AND ok = 0 AND created_at > datetime('now', '-15 minutes')", &[ip.as_str().into(), email.as_str().into()]).await?;
    let fails_email = count(&state, "SELECT COUNT(*) AS n FROM login_attempts WHERE email = ?1 AND ok = 0 AND created_at > datetime('now', '-15 minutes')", &[email.as_str().into()]).await?;
    if fails_ip >= 10.0 || fails_pair >= 5.0 || fails_email >= 50.0 {
        return Err(ApiError::TooMany);
    }

    let pepper = pepper(&state)?;
    let row = load_user_by_email(&state, &email).await?;
    let supers = super_emails(&state);
    let user = row.as_ref().map(|r| r.to_user(&supers));
    let ok = match (&row, &user) {
        (Some(r), Some(u)) if !u.disabled => match &r.password_hash {
            Some(h) => verify_password(&password, &pepper, h).await?,
            None => false,
        },
        _ => false,
    };
    state
        .env
        .d1("DB")?
        .prepare("INSERT INTO login_attempts (ip_hash, email, ok) VALUES (?1, ?2, ?3)")
        .bind(&[
            ip.as_str().into(),
            email.as_str().into(),
            (if ok { 1.0 } else { 0.0 }).into(),
        ])?
        .run()
        .await?;
    let (true, Some(user)) = (ok, user) else {
        return Err(ApiError::Auth("Wrong email or password"));
    };

    let cookie = start_session(&state, user.id, &headers, "password").await?;
    if user.is_admin {
        audit(&state, &user, "login", "", "password").await;
    }
    Ok(with_cookie(
        ok_json(json!({ "ok": true, "user": user })),
        cookie,
    ))
}

/// POST /api/auth/register { name, email, password, interests, lang }
#[worker::send]
pub async fn register(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let body = read_json(&headers, &body)?;
    if crate::input::is_bot(&body) {
        return Err(bad("Please try again"));
    }
    let name = required(&body, "name", 80)?;
    let email = required(&body, "email", 160)?.to_lowercase();
    if !is_email(&email) {
        return Err(bad("Please enter a valid email"));
    }
    if email::enabled(&state.env) {
        return Err(bad("Please confirm your email with the code we send you"));
    }
    let password = password_field(&body, "password")?;
    let interests = id_list(&body, "interests", &INTEREST_IDS);
    let ip = ip_hash(&state, &headers);
    if count(&state, "SELECT COUNT(*) AS n FROM users WHERE ip_hash = ?1 AND source = 'register' AND created_at > datetime('now', '-10 minutes')", &[ip.as_str().into()]).await? >= 5.0 {
        return Err(ApiError::TooMany);
    }
    if super_emails(&state)
        .iter()
        .any(|s| s.eq_ignore_ascii_case(&email))
    {
        return Err(ApiError::Conflict(
            "This email is reserved. Please sign in.",
        ));
    }
    if load_user_by_email(&state, &email).await?.is_some() {
        return Err(ApiError::Conflict(
            "This email is already registered. Please sign in, or ask an ARYS admin to set a password for you.",
        ));
    }
    let hash = hash_password(&password, &pepper(&state)?).await?;
    let db = state.env.d1("DB")?;
    db.prepare("INSERT INTO users (email, name, password_hash, interests, lang, source, ip_hash) VALUES (?1, ?2, ?3, ?4, ?5, 'register', ?6)")
        .bind(&[
            email.as_str().into(),
            name.as_str().into(),
            hash.as_str().into(),
            serde_json::to_string(&interests).unwrap_or_else(|_| "[]".into()).as_str().into(),
            crate::input::lang(&body).into(),
            ip.as_str().into(),
        ])?
        .run()
        .await?;
    let row = load_user_by_email(&state, &email)
        .await?
        .ok_or(ApiError::Internal("user missing after insert".into()))?;
    let user = row.to_user(&super_emails(&state));
    let cookie = start_session(&state, user.id, &headers, "password").await?;
    Ok(with_cookie(
        ok_json(json!({ "ok": true, "user": user })),
        cookie,
    ))
}

/// POST /api/auth/logout
#[worker::send]
pub async fn logout(State(state): State<AppState>, uri: Uri, headers: HeaderMap) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    if let Some(tok) = cookie_value(&headers, COOKIE) {
        state
            .env
            .d1("DB")?
            .prepare("DELETE FROM sessions WHERE id = ?1")
            .bind(&[session_id(&tok).into()])?
            .run()
            .await?;
    }
    Ok(with_cookie(
        ok_json(json!({ "ok": true })),
        set_cookie("", 0),
    ))
}

/// POST /api/auth/code { email } (only when email sending is configured)
#[worker::send]
pub async fn request_code(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    if !email::enabled(&state.env) {
        return Err(bad(
            "Email codes aren't available yet. Please sign in with your password.",
        ));
    }
    let body = read_json(&headers, &body)?;
    let email_addr = required(&body, "email", 160)?.to_lowercase();
    if !is_email(&email_addr) {
        return Err(bad("Please enter a valid email"));
    }
    let ip = ip_hash(&state, &headers);
    let recent_email = count(&state, "SELECT COUNT(*) AS n FROM login_codes WHERE email = ?1 AND created_at > datetime('now', '-15 minutes')", &[email_addr.as_str().into()]).await?;
    let recent_ip = count(&state, "SELECT COUNT(*) AS n FROM login_codes WHERE ip_hash = ?1 AND created_at > datetime('now', '-15 minutes')", &[ip.as_str().into()]).await?;
    let today_ip = count(&state, "SELECT COUNT(*) AS n FROM login_codes WHERE ip_hash = ?1 AND created_at > datetime('now', '-1 day')", &[ip.as_str().into()]).await?;
    if recent_email >= 3.0 || recent_ip >= 10.0 || today_ip >= 20.0 {
        return Err(ApiError::TooMany);
    }
    let today = count(
        &state,
        "SELECT COUNT(*) AS n FROM login_codes WHERE created_at > datetime('now', '-1 day')",
        &[],
    )
    .await?;
    if today >= email::daily_cap(&state.env) {
        return Err(bad(
            "We've sent a lot of codes today. Please sign in with your password, or try again tomorrow.",
        ));
    }
    let existing = load_user_by_email(&state, &email_addr).await?;
    // Disabled accounts get nothing, but the answer is the same either way.
    if !existing
        .as_ref()
        .is_some_and(|r| r.to_user(&super_emails(&state)).disabled)
    {
        let lang = existing
            .as_ref()
            .map(|r| r.lang.clone())
            .unwrap_or_else(|| crate::input::lang(&body).to_string());
        let code = login_code();
        state
            .env
            .d1("DB")?
            .prepare("INSERT INTO login_codes (email, code_hash, expires_at, ip_hash) VALUES (?1, ?2, datetime('now', '+10 minutes'), ?3)")
            .bind(&[email_addr.as_str().into(), code_hash(&email_addr, &code, &pepper(&state)?).as_str().into(), ip.as_str().into()])?
            .run()
            .await?;
        if let Err(e) = email::send_login_code(&state.env, &email_addr, &code, &lang).await {
            worker::console_error!("login code email failed: {e}");
            return Err(ApiError::Internal(
                "We couldn't send the email right now. Please try again in a minute.".into(),
            ));
        }
    }
    Ok(ok_json(json!({ "ok": true })))
}

#[derive(Deserialize)]
struct CodeRow {
    id: f64,
    code_hash: String,
}

/// Count a wrong or reused code against the visitor (per-IP limit) and answer generically.
async fn code_failure(db: &worker::D1Database, ip: &str, email: &str) -> ApiResult {
    db.prepare("INSERT INTO login_attempts (ip_hash, email, ok) VALUES (?1, ?2, 0)")
        .bind(&[ip.into(), email.into()])?
        .run()
        .await?;
    Err(ApiError::Auth("That code is wrong or has expired"))
}

/// POST /api/auth/code/verify { email, code }
#[worker::send]
pub async fn verify_code(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let body = read_json(&headers, &body)?;
    let email_addr = required(&body, "email", 160)?.to_lowercase();
    let code: String = body
        .get("code")
        .and_then(Value::as_str)
        .unwrap_or("")
        .chars()
        .filter(char::is_ascii_digit)
        .collect();
    let db = state.env.d1("DB")?;
    let ip = ip_hash(&state, &headers);
    if count(&state, "SELECT COUNT(*) AS n FROM login_attempts WHERE ip_hash = ?1 AND ok = 0 AND created_at > datetime('now', '-15 minutes')", &[ip.as_str().into()]).await? >= 10.0 {
        return Err(ApiError::TooMany);
    }
    let row = db
        .prepare("SELECT id, code_hash FROM login_codes WHERE email = ?1 AND used = 0 AND expires_at > datetime('now') ORDER BY id DESC LIMIT 1")
        .bind(&[email_addr.as_str().into()])?
        .first::<CodeRow>(None)
        .await?;
    let Some(row) = row else {
        return Err(ApiError::Auth("That code is wrong or has expired"));
    };
    // Spend one of the 5 attempts *before* comparing, in a single statement, so
    // parallel guesses can't get more than 5 tries at a code.
    let spent = db
        .prepare("UPDATE login_codes SET attempts = attempts + 1 WHERE id = ?1 AND used = 0 AND attempts < 5 RETURNING attempts")
        .bind(&[row.id.into()])?
        .first::<f64>(Some("attempts"))
        .await?;
    if spent.is_none() {
        return Err(ApiError::TooMany);
    }
    if code.len() != 6 || code_hash(&email_addr, &code, &pepper(&state)?) != row.code_hash {
        return code_failure(&db, &ip, &email_addr).await;
    }
    // claim the code exactly once
    let claimed = db
        .prepare("UPDATE login_codes SET used = 1 WHERE id = ?1 AND used = 0 RETURNING id")
        .bind(&[row.id.into()])?
        .first::<f64>(Some("id"))
        .await?;
    if claimed.is_none() {
        return code_failure(&db, &ip, &email_addr).await;
    }
    let row = match load_user_by_email(&state, &email_addr).await? {
        Some(r) => r,
        None => {
            let name = text(&body, "name", 80, false)?
                .unwrap_or_else(|| email_addr.split('@').next().unwrap_or("Friend").to_string());
            let interests = id_list(&body, "interests", &INTEREST_IDS);
            db.prepare("INSERT INTO users (email, name, interests, lang, source, ip_hash, email_verified) VALUES (?1, ?2, ?3, ?4, 'email', ?5, 1)")
                .bind(&[
                    email_addr.as_str().into(),
                    name.as_str().into(),
                    serde_json::to_string(&interests).unwrap_or_else(|_| "[]".into()).as_str().into(),
                    crate::input::lang(&body).into(),
                    ip_hash(&state, &headers).as_str().into(),
                ])?
                .run()
                .await?;
            load_user_by_email(&state, &email_addr)
                .await?
                .ok_or(ApiError::Internal("user missing after insert".into()))?
        }
    };
    let user = row.to_user(&super_emails(&state));
    if user.disabled {
        return Err(ApiError::Auth("That code is wrong or has expired"));
    }
    // First proof that this person owns the email: an account registered with it
    // earlier (before codes were on) may have been set up by someone else, so its
    // password and sessions go. The owner can set a new password right away.
    let had_proof = user.email_verified;
    if !had_proof {
        db.prepare("UPDATE users SET email_verified = 1, password_hash = NULL, updated_at = datetime('now') WHERE id = ?1")
            .bind(&[(user.id as f64).into()])?
            .run()
            .await?;
        db.prepare("DELETE FROM sessions WHERE user_id = ?1")
            .bind(&[(user.id as f64).into()])?
            .run()
            .await?;
    }
    let user = User {
        email_verified: true,
        has_password: had_proof && user.has_password,
        ..user
    };
    let cookie = start_session(&state, user.id, &headers, "code").await?;
    if user.is_admin {
        audit(&state, &user, "login", "", "email code").await;
    }
    Ok(with_cookie(
        ok_json(json!({ "ok": true, "user": user })),
        cookie,
    ))
}

/// PATCH /api/me { name?, phone?, interests?, lang? }
#[worker::send]
pub async fn update_me(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_user(&state, &headers).await?;
    let body = read_json(&headers, &body)?;
    let name = text(&body, "name", 80, false)?.unwrap_or(user.name.clone());
    let phone = match text(&body, "phone", 40, false)? {
        Some(p) => Some(normalize_phone(&p).ok_or_else(|| bad(PHONE_ERROR))?),
        None if body.get("phone").is_some() => None,
        None => user.phone.clone(),
    };
    if phone.is_none() && user.email.is_none() {
        return Err(bad("Keep a phone number or an email on your account"));
    }
    let interests = if body.get("interests").is_some() {
        id_list(&body, "interests", &INTEREST_IDS)
    } else {
        user.interests.clone()
    };
    let lang = match body.get("lang").and_then(Value::as_str) {
        Some("ar") => "ar".to_string(),
        Some("en") => "en".to_string(),
        _ => user.lang.clone(),
    };
    state
        .env
        .d1("DB")?
        .prepare("UPDATE users SET name = ?1, phone = ?2, interests = ?3, lang = ?4, updated_at = datetime('now') WHERE id = ?5")
        .bind(&[
            name.as_str().into(),
            phone.as_deref().map(JsValue::from).unwrap_or(JsValue::NULL),
            serde_json::to_string(&interests).unwrap_or_else(|_| "[]".into()).as_str().into(),
            lang.as_str().into(),
            (user.id as f64).into(),
        ])?
        .run()
        .await?;
    let fresh = current_user(&state, &headers).await?;
    Ok(ok_json(json!({ "ok": true, "user": fresh })))
}

/// POST /api/me/password { current?, password }
#[worker::send]
pub async fn change_password(
    State(state): State<AppState>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_user(&state, &headers).await?;
    let body = read_json(&headers, &body)?;
    let new_password = password_field(&body, "password")?;
    let pepper = pepper(&state)?;
    let db = state.env.d1("DB")?;
    let stored = db
        .prepare("SELECT password_hash FROM users WHERE id = ?1")
        .bind(&[(user.id as f64).into()])?
        .first::<Option<String>>(Some("password_hash"))
        .await?
        .flatten();
    if let Some(stored) = stored
        && !fresh_code_session(&state, &headers).await?
    {
        let current = body.get("current").and_then(Value::as_str).unwrap_or("");
        if !verify_password(current, &pepper, &stored).await? {
            return Err(ApiError::Auth("Your current password is wrong"));
        }
    }
    let hash = hash_password(&new_password, &pepper).await?;
    db.prepare("UPDATE users SET password_hash = ?1, updated_at = datetime('now') WHERE id = ?2")
        .bind(&[hash.as_str().into(), (user.id as f64).into()])?
        .run()
        .await?;
    // sign out every other device
    let current_session = cookie_value(&headers, COOKIE)
        .map(|t| session_id(&t))
        .unwrap_or_default();
    db.prepare("DELETE FROM sessions WHERE user_id = ?1 AND id != ?2")
        .bind(&[(user.id as f64).into(), current_session.as_str().into()])?
        .run()
        .await?;
    if user.is_admin {
        audit(
            &state,
            &user,
            "password.change",
            &format!("user:{}", user.id),
            "",
        )
        .await;
    }
    Ok(ok_json(json!({ "ok": true })))
}

/// DELETE /api/me: members can delete their own account.
#[worker::send]
pub async fn delete_me(State(state): State<AppState>, uri: Uri, headers: HeaderMap) -> ApiResult {
    require_same_origin(&uri, &headers)?;
    let user = require_user(&state, &headers).await?;
    if user.is_super {
        return Err(ApiError::Forbidden("Super admin accounts can't be deleted"));
    }
    state
        .env
        .d1("DB")?
        .prepare("DELETE FROM users WHERE id = ?1")
        .bind(&[(user.id as f64).into()])?
        .run()
        .await?;
    Ok(with_cookie(ok_json(json!({ "ok": true })), set_cookie("", 0)).into_response())
}

/// Used by admin endpoints that hand out a fresh password.
pub async fn new_password_hash(state: &AppState) -> ApiResult<(String, String)> {
    let password = generate_password();
    let hash = hash_password(&password, &pepper(state)?).await?;
    Ok((password, hash))
}
