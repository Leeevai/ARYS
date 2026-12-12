//! Passwords, tokens and codes.
//!
//! Passwords: PBKDF2-HMAC-SHA256 (WebCrypto, native speed) over an HMAC of the
//! password keyed with a server-side pepper (the PASSWORD_PEPPER secret). The
//! pepper never touches the database, so a leaked database alone can't be
//! brute-forced. 10,000 iterations keeps a login inside the free plan's
//! 10 ms CPU budget; the pepper and login rate limits carry the rest.

use base64::Engine as _;
use base64::engine::general_purpose::{STANDARD_NO_PAD, URL_SAFE_NO_PAD};
use hmac::{Hmac, KeyInit, Mac};
use sha2::Sha256;
use worker::js_sys::{self, Array, Function, Object, Promise, Reflect, Uint8Array};
use worker::wasm_bindgen::{JsCast, JsValue};
use worker::wasm_bindgen_futures::JsFuture;

use crate::util::{ct_eq_bytes, sha256_hex};

const PBKDF2_ITERATIONS: u32 = 10_000;

fn js_err(v: JsValue) -> worker::Error {
    worker::Error::JsError(format!("{v:?}"))
}

fn crypto_obj() -> worker::Result<JsValue> {
    Reflect::get(&js_sys::global(), &"crypto".into()).map_err(js_err)
}

/// Cryptographically secure random bytes (crypto.getRandomValues).
pub fn random_bytes(n: usize) -> Vec<u8> {
    let arr = Uint8Array::new_with_length(n as u32);
    if let Ok(crypto) = crypto_obj()
        && let Ok(f) = Reflect::get(&crypto, &"getRandomValues".into())
    {
        let _ = f.unchecked_into::<Function>().call1(&crypto, &arr);
    }
    let out = arr.to_vec();
    // never hand out an all-zero buffer if the runtime call failed
    assert!(
        out.iter().any(|b| *b != 0) || n == 0,
        "random source unavailable"
    );
    out
}

pub fn token() -> String {
    URL_SAFE_NO_PAD.encode(random_bytes(32))
}

pub fn hmac_sha256(key: &[u8], msg: &[u8]) -> Vec<u8> {
    let mut mac =
        <Hmac<Sha256> as KeyInit>::new_from_slice(key).expect("HMAC accepts any key length");
    mac.update(msg);
    mac.finalize().into_bytes().to_vec()
}

async fn pbkdf2(input: &[u8], salt: &[u8], iterations: u32) -> worker::Result<Vec<u8>> {
    let crypto = crypto_obj()?;
    let subtle = Reflect::get(&crypto, &"subtle".into()).map_err(js_err)?;
    let import_key: Function = Reflect::get(&subtle, &"importKey".into())
        .map_err(js_err)?
        .unchecked_into();
    let derive_bits: Function = Reflect::get(&subtle, &"deriveBits".into())
        .map_err(js_err)?
        .unchecked_into();

    let algo = Object::new();
    Reflect::set(&algo, &"name".into(), &"PBKDF2".into()).map_err(js_err)?;
    let args = Array::new();
    args.push(&"raw".into());
    args.push(&Uint8Array::from(input));
    args.push(&algo);
    args.push(&JsValue::FALSE);
    args.push(&Array::of1(&"deriveBits".into()));
    let key = JsFuture::from(Promise::from(
        import_key.apply(&subtle, &args).map_err(js_err)?,
    ))
    .await
    .map_err(js_err)?;

    let params = Object::new();
    Reflect::set(&params, &"name".into(), &"PBKDF2".into()).map_err(js_err)?;
    Reflect::set(&params, &"hash".into(), &"SHA-256".into()).map_err(js_err)?;
    Reflect::set(&params, &"salt".into(), &Uint8Array::from(salt)).map_err(js_err)?;
    Reflect::set(&params, &"iterations".into(), &JsValue::from(iterations)).map_err(js_err)?;
    let bits = JsFuture::from(Promise::from(
        derive_bits
            .call3(&subtle, &params, &key, &JsValue::from(256))
            .map_err(js_err)?,
    ))
    .await
    .map_err(js_err)?;
    Ok(Uint8Array::new(&bits).to_vec())
}

/// `pbkdf2-sha256$<iterations>$<salt>$<hash>` (base64, no padding).
pub async fn hash_password(password: &str, pepper: &str) -> worker::Result<String> {
    let salt = random_bytes(16);
    let input = hmac_sha256(pepper.as_bytes(), password.as_bytes());
    let hash = pbkdf2(&input, &salt, PBKDF2_ITERATIONS).await?;
    Ok(format!(
        "pbkdf2-sha256${PBKDF2_ITERATIONS}${}${}",
        STANDARD_NO_PAD.encode(salt),
        STANDARD_NO_PAD.encode(hash)
    ))
}

pub async fn verify_password(password: &str, pepper: &str, stored: &str) -> worker::Result<bool> {
    let parts: Vec<&str> = stored.split('$').collect();
    let [algo, iterations, salt, hash] = parts.as_slice() else {
        return Ok(false);
    };
    if *algo != "pbkdf2-sha256" {
        return Ok(false);
    }
    let (Ok(iterations), Ok(salt), Ok(expected)) = (
        iterations.parse::<u32>(),
        STANDARD_NO_PAD.decode(salt),
        STANDARD_NO_PAD.decode(hash),
    ) else {
        return Ok(false);
    };
    let input = hmac_sha256(pepper.as_bytes(), password.as_bytes());
    let actual = pbkdf2(&input, &salt, iterations).await?;
    Ok(ct_eq_bytes(&actual, &expected))
}

/// A strong, readable generated password, e.g. `Kp7r-mX4q-T9wd-Hc3v` (~100 bits).
pub fn generate_password() -> String {
    const ALPHABET: &[u8] = b"abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let bytes = random_bytes(16);
    let chars: Vec<char> = bytes
        .iter()
        .map(|b| ALPHABET[(*b as usize) % ALPHABET.len()] as char)
        .collect();
    chars
        .chunks(4)
        .map(|c| c.iter().collect::<String>())
        .collect::<Vec<_>>()
        .join("-")
}

/// Database id for a session token (the raw token only lives in the cookie).
pub fn session_id(token: &str) -> String {
    sha256_hex(token)
}

/// Six-digit login code.
pub fn login_code() -> String {
    let b = random_bytes(4);
    let n = u32::from_le_bytes([b[0], b[1], b[2], b[3]]) % 1_000_000;
    format!("{n:06}")
}

pub fn code_hash(email: &str, code: &str, pepper: &str) -> String {
    hmac_sha256(
        pepper.as_bytes(),
        format!("{}|{code}", email.to_lowercase()).as_bytes(),
    )
    .iter()
    .map(|b| format!("{b:02x}"))
    .collect()
}
