/**
 * ARYS Worker: a tiny API and an admin page on Cloudflare's free plan.
 * The static website (GitHub Pages) calls this API.
 *
 *   POST /api/signups         "Join the ARYS family" form
 *   POST /api/tent-requests   vendor tent request form
 *   GET  /api/health          quick status check
 *   GET  /admin               password-protected list of requests (user: admin)
 *   GET  /admin/export/<table>.csv
 *   POST /admin/tent-requests/<id>   change a request's status
 *   GET  /                    redirects to the website
 */
import { EVENTS } from '../src/data/events'
import { CATEGORY_IDS, INTEREST_IDS, TENT_STATUSES, TENT_TYPE_IDS } from '../src/data/options'

export interface Env {
  DB: D1Database
  SITE_URL?: string
  ADMIN_PASSWORD?: string
  IP_SALT?: string
  ALLOWED_ORIGINS?: string
}

const MAX_BODY = 4096
const RATE_WINDOW = '-10 minutes'
const RATE_MAX = 5
const EVENT_SLUGS = new Set(EVENTS.map((e) => e.slug))

/* ---------------- helpers ---------------- */

const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  })

class BadRequest extends Error {}

function text(v: unknown, field: string, max: number, required = true): string | null {
  if (v === undefined || v === null || v === '') {
    if (required) throw new BadRequest(`${field} is required`)
    return null
  }
  if (typeof v !== 'string') throw new BadRequest(`${field} must be text`)
  // collapse whitespace and strip control characters
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!s && required) throw new BadRequest(`${field} is required`)
  if (s.length > max) throw new BadRequest(`${field} is too long`)
  return s || null
}

function oneOf<T extends string>(v: unknown, field: string, allowed: readonly T[]): T {
  if (typeof v !== 'string' || !allowed.includes(v as T)) throw new BadRequest(`${field} is not valid`)
  return v as T
}

const lang = (v: unknown) => (v === 'ar' ? 'ar' : 'en')

const PHONE_RE = /^\+?[\d\s\-().]{6,24}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

async function sha256(input: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function ipHash(req: Request, env: Env) {
  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown'
  return (await sha256(`${env.IP_SALT ?? 'arys'}:${ip}`)).slice(0, 32)
}

function allowedOrigins(env: Env, url: URL) {
  const list = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  return new Set([url.origin, 'http://localhost:5173', 'http://localhost:4173', ...list])
}

function corsHeaders(req: Request, env: Env, url: URL): Record<string, string> {
  const origin = req.headers.get('origin')
  if (!origin || !allowedOrigins(env, url).has(origin)) return {}
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400',
    vary: 'Origin',
  }
}

async function readJson(req: Request): Promise<Record<string, unknown>> {
  const type = req.headers.get('content-type') ?? ''
  if (!type.includes('application/json')) throw new BadRequest('Send JSON')
  const raw = await req.text()
  if (raw.length > MAX_BODY) throw new BadRequest('Request is too large')
  try {
    const data = JSON.parse(raw)
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error()
    return data as Record<string, unknown>
  } catch {
    throw new BadRequest('Invalid JSON')
  }
}

async function tooManyRecent(env: Env, table: 'signups' | 'tent_requests', hash: string) {
  const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ip_hash = ? AND created_at > datetime('now', ?)`)
    .bind(hash, RATE_WINDOW)
    .first<{ n: number }>()
  return (row?.n ?? 0) >= RATE_MAX
}

/* ---------------- API ---------------- */

async function handleApi(req: Request, env: Env, url: URL): Promise<Response> {
  const cors = corsHeaders(req, env, url)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })

  // Block form posts coming from other websites.
  const origin = req.headers.get('origin')
  if (req.method === 'POST' && origin && !allowedOrigins(env, url).has(origin)) {
    return json({ ok: false, error: 'Origin not allowed' }, 403)
  }

  try {
    if (url.pathname === '/api/health' && req.method === 'GET') {
      const row = await env.DB.prepare('SELECT 1 AS up').first<{ up: number }>()
      return json({ ok: true, db: row?.up === 1 }, 200, cors)
    }

    if (url.pathname === '/api/signups' && req.method === 'POST') {
      const body = await readJson(req)
      if (body.website) return json({ ok: true }, 201, cors) // honeypot: bots fill hidden fields
      const name = text(body.name, 'name', 80)!
      const contact = text(body.contact, 'contact', 120)!
      if (!PHONE_RE.test(contact) && !EMAIL_RE.test(contact)) throw new BadRequest('contact must be a phone number or email')
      const interests = Array.isArray(body.interests)
        ? [...new Set(body.interests.filter((i): i is string => typeof i === 'string' && (INTEREST_IDS as readonly string[]).includes(i)))]
        : []
      const hash = await ipHash(req, env)
      if (await tooManyRecent(env, 'signups', hash)) return json({ ok: false, error: 'Too many requests' }, 429, cors)
      await env.DB.prepare('INSERT INTO signups (name, contact, interests, lang, ip_hash) VALUES (?, ?, ?, ?, ?)')
        .bind(name, contact, JSON.stringify(interests), lang(body.lang), hash)
        .run()
      return json({ ok: true }, 201, cors)
    }

    if (url.pathname === '/api/tent-requests' && req.method === 'POST') {
      const body = await readJson(req)
      if (body.website) return json({ ok: true }, 201, cors)
      const name = text(body.name, 'name', 80)!
      const phone = text(body.phone, 'phone', 40)!
      if (!PHONE_RE.test(phone)) throw new BadRequest('phone is not valid')
      const brand = text(body.brand, 'brand', 100, false)
      const category = oneOf(body.category, 'category', CATEGORY_IDS)
      const tentType = oneOf(body.tentType, 'tentType', TENT_TYPE_IDS)
      const eventSlug = text(body.eventSlug, 'eventSlug', 80)!
      if (!EVENT_SLUGS.has(eventSlug)) throw new BadRequest('eventSlug is not valid')
      const hash = await ipHash(req, env)
      if (await tooManyRecent(env, 'tent_requests', hash)) return json({ ok: false, error: 'Too many requests' }, 429, cors)
      await env.DB.prepare(
        'INSERT INTO tent_requests (name, phone, brand, category, event_slug, tent_type, lang, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
        .bind(name, phone, brand, category, eventSlug, tentType, lang(body.lang), hash)
        .run()
      return json({ ok: true }, 201, cors)
    }

    return json({ ok: false, error: 'Not found' }, 404, cors)
  } catch (err) {
    if (err instanceof BadRequest) return json({ ok: false, error: err.message }, 400, cors)
    console.error('API error', err)
    return json({ ok: false, error: 'Server error' }, 500, cors)
  }
}

/* ---------------- admin ---------------- */

async function timingSafeEqual(a: string, b: string) {
  // Hash both so lengths match, then compare in constant time.
  const [ha, hb] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))
  return crypto.subtle.timingSafeEqual(ha, hb)
}

async function isAdmin(req: Request, env: Env) {
  if (!env.ADMIN_PASSWORD) return false
  const header = req.headers.get('authorization') ?? ''
  if (!header.startsWith('Basic ')) return false
  let decoded = ''
  try {
    decoded = atob(header.slice(6))
  } catch {
    return false
  }
  const i = decoded.indexOf(':')
  const user = decoded.slice(0, i)
  const pass = decoded.slice(i + 1)
  return user === 'admin' && (await timingSafeEqual(pass, env.ADMIN_PASSWORD))
}

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const csvCell = (v: unknown) => {
  let s = String(v ?? '')
  // stop spreadsheet formula injection, but leave plain phone numbers like +961 3 555 666 alone
  if (/^[=+\-@\t\r]/.test(s) && !/^\+?[\d\s().]+$/.test(s)) s = `'${s}`
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const eventTitle = (slug: string) => EVENTS.find((e) => e.slug === slug)?.title.en ?? slug
const waLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '')}`

type TentRow = { id: number; name: string; phone: string; brand: string | null; category: string; event_slug: string; tent_type: string; lang: string; status: string; created_at: string }
type SignupRow = { id: number; name: string; contact: string; interests: string; lang: string; created_at: string }

const ADMIN_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex, nofollow',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
}

async function handleAdmin(req: Request, env: Env, url: URL): Promise<Response> {
  if (!env.ADMIN_PASSWORD) return new Response('Admin is not set up yet: set the ADMIN_PASSWORD secret.', { status: 503 })
  if (!(await isAdmin(req, env))) {
    return new Response('Login required', { status: 401, headers: { 'www-authenticate': 'Basic realm="ARYS admin", charset="UTF-8"', 'cache-control': 'no-store' } })
  }

  // status change from the admin table
  const statusMatch = url.pathname.match(/^\/admin\/tent-requests\/(\d+)$/)
  if (statusMatch && req.method === 'POST') {
    const origin = req.headers.get('origin')
    if (origin && origin !== url.origin) return new Response('Forbidden', { status: 403 })
    const form = await req.formData()
    const status = String(form.get('status') ?? '')
    if (!(TENT_STATUSES as readonly string[]).includes(status)) return new Response('Bad status', { status: 400 })
    await env.DB.prepare("UPDATE tent_requests SET status = ?, updated_at = datetime('now') WHERE id = ?").bind(status, Number(statusMatch[1])).run()
    return Response.redirect(`${url.origin}/admin#tents`, 303)
  }

  if (url.pathname === '/admin/export/tent-requests.csv') {
    const { results } = await env.DB.prepare('SELECT * FROM tent_requests ORDER BY created_at DESC').all<TentRow>()
    const head = ['id', 'created_at', 'status', 'name', 'phone', 'brand', 'category', 'event', 'tent_type', 'lang']
    const rows = results.map((r) => [r.id, r.created_at, r.status, r.name, r.phone, r.brand, r.category, eventTitle(r.event_slug), r.tent_type, r.lang])
    return csvResponse('arys-tent-requests.csv', [head, ...rows])
  }
  if (url.pathname === '/admin/export/signups.csv') {
    const { results } = await env.DB.prepare('SELECT * FROM signups ORDER BY created_at DESC').all<SignupRow>()
    const head = ['id', 'created_at', 'name', 'contact', 'interests', 'lang']
    const rows = results.map((r) => [r.id, r.created_at, r.name, r.contact, (JSON.parse(r.interests) as string[]).join(' '), r.lang])
    return csvResponse('arys-signups.csv', [head, ...rows])
  }

  if (url.pathname !== '/admin' && url.pathname !== '/admin/') return new Response('Not found', { status: 404 })

  const [tents, signups, counts] = await Promise.all([
    env.DB.prepare('SELECT * FROM tent_requests ORDER BY created_at DESC LIMIT 300').all<TentRow>(),
    env.DB.prepare('SELECT * FROM signups ORDER BY created_at DESC LIMIT 300').all<SignupRow>(),
    env.DB.prepare(
      "SELECT (SELECT COUNT(*) FROM tent_requests) AS tents, (SELECT COUNT(*) FROM tent_requests WHERE status = 'new') AS fresh, (SELECT COUNT(*) FROM signups) AS signups",
    ).first<{ tents: number; fresh: number; signups: number }>(),
  ])
  return new Response(adminPage(tents.results, signups.results, counts ?? { tents: 0, fresh: 0, signups: 0 }), { headers: ADMIN_HEADERS })
}

function csvResponse(filename: string, rows: unknown[][]) {
  const body = '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')
  return new Response(body, {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${filename}"`, 'cache-control': 'no-store' },
  })
}

function adminPage(tents: TentRow[], signups: SignupRow[], counts: { tents: number; fresh: number; signups: number }) {
  const statusColors: Record<string, string> = { new: '#ffc83d', contacted: '#47b8ff', confirmed: '#1fd1a1', declined: '#e5e1ea' }
  const tentRows = tents
    .map(
      (r) => `<tr>
      <td>${esc(r.created_at)}</td>
      <td><b>${esc(r.name)}</b>${r.brand ? `<br><small>${esc(r.brand)}</small>` : ''}</td>
      <td><a href="tel:${esc(r.phone)}">${esc(r.phone)}</a><br><a href="${esc(waLink(r.phone))}" target="_blank" rel="noreferrer">WhatsApp ↗</a></td>
      <td>${esc(eventTitle(r.event_slug))}</td>
      <td>${esc(r.tent_type)}</td>
      <td>${esc(r.category)}</td>
      <td>${esc(r.lang)}</td>
      <td><form method="post" action="/admin/tent-requests/${r.id}">
        <select name="status" onchange="this.form.submit()" style="background:${statusColors[r.status] ?? '#fff'}">
          ${TENT_STATUSES.map((s) => `<option value="${s}"${s === r.status ? ' selected' : ''}>${s}</option>`).join('')}
        </select><noscript><button>Save</button></noscript></form></td>
    </tr>`,
    )
    .join('')
  const signupRows = signups
    .map((r) => {
      const contact = EMAIL_RE.test(r.contact)
        ? `<a href="mailto:${esc(r.contact)}">${esc(r.contact)}</a>`
        : `<a href="tel:${esc(r.contact)}">${esc(r.contact)}</a> · <a href="${esc(waLink(r.contact))}" target="_blank" rel="noreferrer">WhatsApp ↗</a>`
      return `<tr><td>${esc(r.created_at)}</td><td><b>${esc(r.name)}</b></td><td>${contact}</td><td>${esc((JSON.parse(r.interests) as string[]).join(', '))}</td><td>${esc(r.lang)}</td></tr>`
    })
    .join('')
  const empty = (cols: number) => `<tr><td colspan="${cols}" class="empty">Nothing yet.</td></tr>`

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ARYS admin</title><meta name="robots" content="noindex">
<style>
  :root{--ink:#1e1030;--cream:#fff4e4;--paper:#fffaf2;--pink:#ff3c8e;--sun:#ffc83d}
  *{box-sizing:border-box}body{margin:0;font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--cream);color:var(--ink)}
  header{padding:20px 16px 8px;max-width:1200px;margin:auto}h1{margin:0;font-size:28px}h1 span{color:var(--pink)}
  main{max-width:1200px;margin:auto;padding:8px 16px 48px}
  .stats{display:flex;gap:12px;flex-wrap:wrap;margin:14px 0 24px}.stat{background:var(--paper);border:2.5px solid var(--ink);border-radius:18px;box-shadow:4px 4px 0 var(--ink);padding:12px 16px;min-width:150px}
  .stat b{display:block;font-size:28px}
  h2{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:22px;margin:28px 0 10px}
  .btn{display:inline-block;background:var(--sun);color:var(--ink);text-decoration:none;font-weight:700;font-size:14px;border:2.5px solid var(--ink);border-radius:999px;padding:6px 14px;box-shadow:3px 3px 0 var(--ink)}
  .wrap{overflow-x:auto;background:var(--paper);border:2.5px solid var(--ink);border-radius:18px;box-shadow:4px 4px 0 var(--ink)}
  table{border-collapse:collapse;width:100%;min-width:760px}th,td{text-align:left;padding:10px 12px;border-bottom:1px solid #e9dccb;vertical-align:top}
  th{font-size:12px;text-transform:uppercase;letter-spacing:.04em;background:#ffe9c9}tr:last-child td{border-bottom:0}
  a{color:#7c4dff}small{color:#4a3b5c}select{font:inherit;font-weight:700;border:2px solid var(--ink);border-radius:999px;padding:4px 8px}
  .empty{text-align:center;color:#4a3b5c;padding:24px}
</style></head><body>
<header><h1>ARYS <span>admin</span></h1></header>
<main>
  <div class="stats">
    <div class="stat"><b>${counts.fresh}</b>new tent requests</div>
    <div class="stat"><b>${counts.tents}</b>tent requests in total</div>
    <div class="stat"><b>${counts.signups}</b>people in the ARYS family</div>
  </div>
  <h2 id="tents">Tent requests <a class="btn" href="/admin/export/tent-requests.csv">Download CSV</a></h2>
  <div class="wrap"><table><thead><tr><th>Received (UTC)</th><th>Name / brand</th><th>Phone</th><th>Festival</th><th>Tent</th><th>Sells</th><th>Lang</th><th>Status</th></tr></thead>
  <tbody>${tentRows || empty(8)}</tbody></table></div>
  <h2 id="signups">ARYS family sign-ups <a class="btn" href="/admin/export/signups.csv">Download CSV</a></h2>
  <div class="wrap"><table><thead><tr><th>Joined (UTC)</th><th>Name</th><th>Contact</th><th>Interests</th><th>Lang</th></tr></thead>
  <tbody>${signupRows || empty(5)}</tbody></table></div>
</main></body></html>`
}

/* ---------------- entry ---------------- */

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    if (url.pathname.startsWith('/api/')) return handleApi(req, env, url)
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
      return handleAdmin(req, env, url)
    }
    if (url.pathname === '/' && env.SITE_URL) return Response.redirect(env.SITE_URL, 302)
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain' } })
    return new Response('Not found', { status: 404 })
  },
} satisfies ExportedHandler<Env>
