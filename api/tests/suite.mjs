/**
 * Every API endpoint × every kind of user × the states that matter
 * (validation, permissions, capacity, pricing, deadlines, CSRF, rate limits).
 * Run through api/tests/run.mjs, which provides a fresh local Worker.
 */
const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const EVIL = 'https://evil.example'
const ALLOWED = 'https://arys-lb.pages.dev'

export async function run({ base, superUser, mails }) {
  let pass = 0
  const failures = []
  let section = ''
  const check = (name, cond, detail = '') => {
    if (cond) pass++
    else failures.push(`[${section}] ${name}${detail ? ` — ${detail}` : ''}`)
  }
  const show = (r) => `got ${r.status} ${r.text.slice(0, 180)}`
  const is = (name, r, status) => check(name, r.status === status, show(r))
  const begin = (s) => {
    section = s
    console.log(`▸ ${s}`)
  }

  let ipN = 1
  const newIp = () => `10.${Math.floor(ipN / 60000) % 250}.${Math.floor(ipN / 250) % 240}.${(ipN++ % 250) + 1}`

  class Client {
    constructor() {
      this.cookie = ''
      this.ip = newIp()
    }
    async req(method, path, { body, raw, type, origin = base, headers = {} } = {}) {
      const h = { 'cf-connecting-ip': this.ip, ...headers }
      if (origin) h.origin = origin
      if (this.cookie) h.cookie = this.cookie
      let payload
      if (raw) {
        payload = raw
        h['content-type'] = type ?? 'application/octet-stream'
      } else if (body !== undefined) {
        payload = typeof body === 'string' ? body : JSON.stringify(body)
        h['content-type'] = type ?? 'application/json'
      }
      const r = await fetch(base + path, { method, headers: h, body: payload })
      const sc = r.headers.get('set-cookie')
      if (sc) {
        const v = sc.split(';')[0]
        this.cookie = /Max-Age=0/i.test(sc) ? '' : v
        this.lastSetCookie = sc
      }
      const text = await r.text()
      let json = null
      try {
        json = JSON.parse(text)
      } catch {
        /* not JSON */
      }
      return { status: r.status, json, text, headers: r.headers }
    }
    get(p, o) {
      return this.req('GET', p, o)
    }
    post(p, body, o = {}) {
      return this.req('POST', p, { ...o, body })
    }
    put(p, body, o = {}) {
      return this.req('PUT', p, { ...o, body })
    }
    patch(p, body, o = {}) {
      return this.req('PATCH', p, { ...o, body })
    }
    del(p, o) {
      return this.req('DELETE', p, o)
    }
    async login(email, password) {
      const r = await this.post('/api/auth/login', { email, password })
      if (r.status !== 200) throw new Error(`login ${email}: ${show(r)}`)
      return r
    }
  }

  const lastCode = (to) => {
    const m = [...mails].reverse().find((x) => x.body.to?.[0]?.email === to)
    return m ? /(\d{6})/.exec(m.body.subject)?.[1] : null
  }
  const anon = new Client()
  const sup = new Client()
  const stamp = Date.now().toString(36)
  const email = (tag) => `${tag}-${stamp}@arys.test`

  /* ------------------------------------------------------------------ */
  begin('public basics')
  {
    const h = await anon.get('/api/health')
    is('health 200', h, 200)
    check('health: db up and schema current', h.json?.db === true && h.json?.ok === true && h.json?.schema === h.json?.expected && /^\d{4}_.*\.sql$/.test(h.json?.expected ?? ''), h.text)
    const e = await anon.get('/api/events')
    is('events 200', e, 200)
    check('events have pricing', e.json?.pricing?.currency === 'USD' && e.json?.pricing?.enabled === true, JSON.stringify(e.json?.pricing))
    check('6 seeded festivals', e.json?.events?.length === 6, `${e.json?.events?.length}`)
    const x = e.json?.events?.find((v) => v.slug === 'christmas-village-2026')
    check('festival has theme', /^#[0-9a-f]{6}$/.test(x?.theme?.from ?? '') && x?.theme?.art === 'tree', JSON.stringify(x?.theme))
    check('festival offers 4 tents and 2 services', x?.tents?.length === 4 && x?.services?.length === 2)
    check('festival days counted', x?.days === 10, `${x?.days}`)
    check('water only for food spots', JSON.stringify(x?.services?.find((s) => s.key === 'water')?.tentTypes) === '["food"]')
    check('events not cached by browsers', e.headers.get('cache-control') === 'no-cache')
    const nf = await anon.get('/api/nope')
    is('unknown route 404', nf, 404)
    check('404 is JSON', nf.json?.ok === false)
    is('missing image 404', await anon.get('/api/img/doesnotexist'), 404)
    const me = await anon.get('/api/me')
    check('anon me is null', me.json?.user === null)
    check('me not cached', me.headers.get('cache-control') === 'no-store')
  }

  /* ------------------------------------------------------------------ */
  begin('sign in & accounts')
  {
    const cfg = await anon.get('/api/auth/config')
    check('email codes on, 10-char passwords', cfg.json?.emailCodes === true && cfg.json?.minPassword === 10, cfg.text)
    is('password sign-up blocked while codes are on', await anon.post('/api/auth/register', { name: 'X', email: email('reg'), password: 'long-enough-pass' }), 400)
    is('unknown email 401', await anon.post('/api/auth/login', { email: email('nobody'), password: 'whatever-1234' }), 401)
    is('wrong password 401', await new Client().post('/api/auth/login', { email: superUser.email, password: 'wrong-password-1' }), 401)
    is('login from another site 403', await anon.post('/api/auth/login', { email: superUser.email, password: superUser.password }, { origin: EVIL }), 403)
    is('login needs JSON', await anon.req('POST', '/api/auth/login', { body: 'email=a&password=b', type: 'application/x-www-form-urlencoded' }), 400)
    const ok = await sup.login(superUser.email, superUser.password)
    check('super login returns super', ok.json?.user?.isSuper === true)
    const sc = sup.lastSetCookie ?? ''
    check('cookie is __Host-, HttpOnly, Secure, SameSite=Lax', sc.startsWith('__Host-arys=') && /HttpOnly/i.test(sc) && /Secure/i.test(sc) && /SameSite=Lax/i.test(sc), sc)
    check('me after login', (await sup.get('/api/me')).json?.user?.email === superUser.email)

    // lockout: a stranger's wrong guesses don't lock the owner out
    const guesser = new Client()
    for (let i = 0; i < 5; i++) await guesser.post('/api/auth/login', { email: superUser.email, password: `nope-nope-${i}` })
    is('6th guess from same visitor 429', await guesser.post('/api/auth/login', { email: superUser.email, password: superUser.password }), 429)
    is('owner from elsewhere still signs in', await new Client().post('/api/auth/login', { email: superUser.email, password: superUser.password }), 200)

    // email code sign-up
    const newbie = new Client()
    const ne = email('newbie')
    is('bad email for code 400', await newbie.post('/api/auth/code', { email: 'not-an-email' }), 400)
    is('request code 200', await newbie.post('/api/auth/code', { email: ne, lang: 'ar' }), 200)
    const mail = mails.at(-1)
    check('code email sent via provider', mail?.key === 'test-key' && mail?.body?.to?.[0]?.email === ne && mail?.body?.sender?.email === 'arys.test@example.com', JSON.stringify(mail?.body?.sender))
    check('Arabic email for Arabic visitor', /آريس/.test(mail?.body?.subject ?? ''))
    const code = lastCode(ne)
    is('wrong code 401', await newbie.post('/api/auth/code/verify', { email: ne, code: code === '000000' ? '111111' : '000000' }), 401)
    const v = await newbie.post('/api/auth/code/verify', { email: ne, code, name: 'Nour Test', interests: ['food', 'bogus'], lang: 'ar' })
    is('right code creates the account', v, 200)
    check('new account verified, Arabic, bogus interest dropped', v.json?.user?.emailVerified === true && v.json?.user?.lang === 'ar' && JSON.stringify(v.json?.user?.interests) === '["food"]', JSON.stringify(v.json?.user))
    is('code works once', await new Client().post('/api/auth/code/verify', { email: ne, code }), 401)
    check('fresh code sign-in flagged', (await newbie.get('/api/me')).json?.freshCodeLogin === true)
    is('fresh code session sets a password without the old one', await newbie.post('/api/me/password', { password: 'my-new-password-1' }), 200)
    is('new password signs in', await new Client().post('/api/auth/login', { email: ne, password: 'my-new-password-1' }), 200)

    // code guessing: exactly 5 tries per code, even in parallel
    const target = email('target')
    await new Client().post('/api/auth/code', { email: target })
    const real = lastCode(target)
    const wrongs = Array.from({ length: 12 }, (_, i) => String((Number(real) + 1 + i) % 1000000).padStart(6, '0'))
    const results = await Promise.all(wrongs.map((c) => new Client().post('/api/auth/code/verify', { email: target, code: c })))
    const tried = results.filter((r) => r.status === 401).length
    check('parallel guesses get 5 tries', tried === 5, `${tried} × 401, ${results.filter((r) => r.status === 429).length} × 429`)
    is('right code after 5 misses is refused', await new Client().post('/api/auth/code/verify', { email: target, code: real }), 429)
    const spam = new Client()
    const se = email('spam')
    for (let i = 0; i < 3; i++) await spam.post('/api/auth/code', { email: se })
    is('4th code for the same email in 15 min 429', await new Client().post('/api/auth/code', { email: se }), 429)

    // profile
    is('bad phone 400', await newbie.patch('/api/me', { phone: '72 123 456' }), 400)
    const p = await newbie.patch('/api/me', { phone: '٠٣ ١٢٣ ٤٥٦', name: 'Nour Haddad', lang: 'en' })
    check('phone stored as E.164 (Arabic digits ok)', p.json?.user?.phone === '+9613123456' && p.json?.user?.lang === 'en', p.text)
    is('profile change from another site 403', await newbie.patch('/api/me', { name: 'x' }, { origin: EVIL }), 403)
    is('cross-site via Sec-Fetch-Site 403', await newbie.patch('/api/me', { name: 'x' }, { origin: null, headers: { 'sec-fetch-site': 'cross-site' } }), 403)
    is('JSON only', await newbie.req('PATCH', '/api/me', { body: '{"name":"x"}', type: 'text/plain' }), 400)
    is('huge JSON refused', await newbie.patch('/api/me', { name: 'x'.repeat(20000) }), 400)

    // password change signs out other devices
    const a1 = new Client()
    const a2 = new Client()
    await a1.login(ne, 'my-new-password-1')
    await a2.login(ne, 'my-new-password-1')
    is('wrong current password 401', await a1.post('/api/me/password', { current: 'nope-nope-nope', password: 'another-password-2' }), 401)
    is('short password 400', await a1.post('/api/me/password', { current: 'my-new-password-1', password: 'short' }), 400)
    is('change password 200', await a1.post('/api/me/password', { current: 'my-new-password-1', password: 'another-password-2' }), 200)
    check('other device signed out', (await a2.get('/api/me')).json?.user === null)
    check('this device still in', (await a1.get('/api/me')).json?.user?.email === ne)
    is('logout 200', await a1.post('/api/auth/logout', {}), 200)
    check('signed out', (await a1.get('/api/me')).json?.user === null)
    is('super can’t delete own account', await sup.del('/api/me'), 403)
    check('the first device was signed out too', (await newbie.get('/api/me')).json?.user === null)
    const again = new Client()
    await again.login(ne, 'another-password-2')
    is('member deletes own account', await again.del('/api/me'), 200)
    check('deleted account’s session ended', (await again.get('/api/me')).json?.user === null)
    is('deleted account can’t sign in', await new Client().post('/api/auth/login', { email: ne, password: 'another-password-2' }), 401)
  }

  /* ------------------------------------------------------------------ */
  begin('join form (signups)')
  {
    const c = new Client()
    is('honeypot looks fine to bots', await c.post('/api/signups', { name: 'Bot', contact: '03 123 456', website: 'http://spam' }), 201)
    is('bad contact 400', await c.post('/api/signups', { name: 'X', contact: '12345' }), 400)
    is('phone sign-up 201', await c.post('/api/signups', { name: 'Phone Fan', contact: '71-555 666' }), 201)
    is('email sign-up 201', await c.post('/api/signups', { name: 'Mail Fan', contact: email('fan') }), 201)
    is('repeat sign-up still 201', await c.post('/api/signups', { name: 'Mail Fan', contact: email('fan') }), 201)
    is('from another site 403', await new Client().post('/api/signups', { name: 'X', contact: '03 123 456' }, { origin: EVIL }), 403)
    const fromSite = await new Client().post('/api/signups', { name: 'Site', contact: '03 654 321' }, { origin: ALLOWED })
    is('from the ARYS site 201', fromSite, 201)
    check('CORS for the ARYS site', fromSite.headers.get('access-control-allow-origin') === ALLOWED)
    const pre = await anon.req('OPTIONS', '/api/signups', { origin: ALLOWED, headers: { 'access-control-request-method': 'POST' } })
    check('preflight ok', pre.status < 300 && pre.headers.get('access-control-allow-origin') === ALLOWED, `${pre.status}`)
    const preEvil = await anon.req('OPTIONS', '/api/signups', { origin: EVIL, headers: { 'access-control-request-method': 'POST' } })
    check('no CORS for others', preEvil.headers.get('access-control-allow-origin') !== EVIL)
    const r = new Client()
    for (let i = 0; i < 5; i++) await r.post('/api/signups', { name: 'R', contact: `03 1${i}0 000` })
    is('6th sign-up in 10 min 429', await r.post('/api/signups', { name: 'R', contact: '03 999 000' }), 429)
  }

  /* ------------------------------------------------------------------ */
  begin('admins & permissions')
  const mk = async (tag, perms) => {
    const r = await sup.post('/api/admin/users', { name: `Admin ${tag}`, email: email(tag), isAdmin: true, perms })
    if (r.status !== 201) throw new Error(`create admin ${tag}: ${show(r)}`)
    const c = new Client()
    await c.login(email(tag), r.json.password)
    c.id = r.json.user.id
    c.password = r.json.password
    return c
  }
  const evA = await mk('events', { events: true })
  const tnA = await mk('tents', { tents: true })
  const mbA = await mk('members', { members: true })
  const adA = await mk('admins', { admins: true })
  const member = new Client()
  {
    const me = email('member')
    await member.post('/api/auth/code', { email: me })
    await member.post('/api/auth/code/verify', { email: me, code: lastCode(me), name: 'Plain Member' })
    check('member signed in', (await member.get('/api/me')).json?.user?.isAdmin === false)
  }
  const matrix = [
    ['/api/admin/overview', [sup, evA, tnA, mbA, adA], []],
    ['/api/admin/events', [sup, evA], [tnA, mbA, adA]],
    ['/api/admin/catalog', [sup, evA, tnA], [mbA, adA]],
    ['/api/admin/tent-requests', [sup, tnA], [evA, mbA, adA]],
    ['/api/admin/users?kind=members', [sup, mbA], [evA, tnA]],
    ['/api/admin/users?kind=admins', [sup, adA], [evA, tnA, mbA]],
    ['/api/admin/audit', [sup, adA], [evA, tnA, mbA]],
    ['/api/admin/export/tent-requests.csv', [sup, tnA], [evA, mbA]],
    ['/api/admin/export/members.csv', [sup, mbA], [evA, tnA]],
  ]
  for (const [path, allowed, denied] of matrix) {
    is(`${path} anon 401`, await anon.get(path), 401)
    is(`${path} member 403`, await member.get(path), 403)
    for (const c of allowed) is(`${path} allowed`, await c.get(path), 200)
    for (const c of denied) is(`${path} denied`, await c.get(path), 403)
  }
  is('unknown export 404', await sup.get('/api/admin/export/secrets.csv'), 404)

  /* ------------------------------------------------------------------ */
  begin('tents & pricing catalog')
  let catalog = (await sup.get('/api/admin/catalog')).json
  const tt = Object.fromEntries(catalog.tentTypes.map((t) => [t.key, t]))
  const sv = Object.fromEntries(catalog.services.map((s) => [s.key, s]))
  {
    is('settings: tents-only admin 403', await tnA.put('/api/admin/settings', { currency: 'EUR' }), 403)
    is('settings: bad currency 400', await sup.put('/api/admin/settings', { currency: 'XYZ' }), 400)
    is('settings: nothing to change 400', await sup.put('/api/admin/settings', {}), 400)
    is('settings: cross-site 403', await sup.put('/api/admin/settings', { currency: 'EUR' }, { origin: EVIL }), 403)
    is('settings: EUR', await evA.put('/api/admin/settings', { currency: 'EUR' }), 200)
    check('public sees EUR', (await anon.get('/api/events')).json?.pricing?.currency === 'EUR')
    await sup.put('/api/admin/settings', { currency: 'USD' })

    const base = { name: { en: 'Kiosk', ar: 'كيوسك' }, description: { en: 'Tiny', ar: 'صغير' }, width: 1.5, depth: 1.5, price: 9000, unit: 'event', color: '#22a7ff' }
    is('tent type: name required', await sup.post('/api/admin/tent-types', { ...base, name: { en: '', ar: '' } }), 400)
    is('tent type: bad colour', await sup.post('/api/admin/tent-types', { ...base, color: 'blue' }), 400)
    is('tent type: negative price', await sup.post('/api/admin/tent-types', { ...base, price: -5 }), 400)
    is('tent type: fractional cents', await sup.post('/api/admin/tent-types', { ...base, price: 10.5 }), 400)
    is('tent type: zero width', await sup.post('/api/admin/tent-types', { ...base, width: 0 }), 400)
    is('tent type: bad unit', await sup.post('/api/admin/tent-types', { ...base, unit: 'hour' }), 400)
    is('tent type: tents-only admin 403', await tnA.post('/api/admin/tent-types', base), 403)
    const k1 = await evA.post('/api/admin/tent-types', base)
    is('tent type: create', k1, 201)
    check('tent type key from name', k1.json?.tentType?.key === 'kiosk' && k1.json?.tentType?.price === 9000, k1.text)
    const k2 = await sup.post('/api/admin/tent-types', base)
    check('same name → unique key', k2.json?.tentType?.key === 'kiosk-2', k2.json?.tentType?.key)
    const u = await sup.put(`/api/admin/tent-types/${k1.json.tentType.id}`, { ...base, price: 7500, unit: 'day', active: false })
    check('tent type: update', u.status === 200 && u.json?.tentType?.price === 7500 && u.json?.tentType?.active === false, u.text)
    is('tent type: delete unused', await sup.del(`/api/admin/tent-types/${k2.json.tentType.id}`), 200)
    is('tent type: delete missing 404', await sup.del(`/api/admin/tent-types/${k2.json.tentType.id}`), 404)
    tt.kiosk = u.json.tentType

    const sbase = { name: { en: 'Extra table', ar: 'طاولة إضافية' }, description: { en: '', ar: '' }, price: 1500, unit: 'event', maxQty: 3, tentTypes: ['mini', 'classic'] }
    is('service: unknown tent type', await sup.post('/api/admin/services', { ...sbase, tentTypes: ['castle'] }), 400)
    is('service: max 0', await sup.post('/api/admin/services', { ...sbase, maxQty: 0 }), 400)
    is('service: max 21', await sup.post('/api/admin/services', { ...sbase, maxQty: 21 }), 400)
    const s1 = await sup.post('/api/admin/services', sbase)
    is('service: create', s1, 201)
    sv.table = s1.json.service
    const sTmp = await sup.post('/api/admin/services', { ...sbase, name: { en: 'Temp', ar: 'مؤقت' } })
    is('service: update', await sup.put(`/api/admin/services/${sTmp.json.service.id}`, { ...sbase, name: { en: 'Temp 2', ar: 'مؤقت' }, price: null }), 200)
    is('service: delete', await sup.del(`/api/admin/services/${sTmp.json.service.id}`), 200)
    // prices for the seeded catalogue
    await sup.put(`/api/admin/tent-types/${tt.classic.id}`, { ...tt.classic, price: 25000 })
    await sup.put(`/api/admin/tent-types/${tt.food.id}`, { ...tt.food, price: 5000, unit: 'day' })
    await sup.put(`/api/admin/services/${sv.electricity.id}`, { ...sv.electricity, price: 2000, unit: 'day' })
    catalog = (await sup.get('/api/admin/catalog')).json
    check('catalog shows usage counts', typeof catalog.tentTypes[0].festivals === 'number' && typeof catalog.tentTypes[0].requests === 'number')
  }

  /* ------------------------------------------------------------------ */
  begin('festivals')
  const iso = (days, hour = 16) => {
    const d = new Date(Date.now() + days * 86400000)
    return `${d.toISOString().slice(0, 10)}T${String(hour).padStart(2, '0')}:00:00+02:00`
  }
  const fest = (over = {}) => ({
    season: 'summer',
    title: { en: `Test Fest ${stamp}`, ar: 'مهرجان تجربة' },
    tagline: { en: 'Testing', ar: 'تجربة' },
    hours: { en: '5–11 pm', ar: '5–11 مساءً' },
    venue: { en: 'Beach', ar: 'الشاطئ' },
    city: { en: 'Tyre', ar: 'صور' },
    mapsQuery: 'Tyre, Lebanon',
    highlights: { en: ['Fun'], ar: ['مرح'] },
    tags: ['food', 'bogus'],
    vendors: 'open',
    start: iso(10),
    end: iso(12, 23),
    published: true,
    ...over,
  })
  let F
  {
    is('events-only admin can’t be bypassed by members', await member.post('/api/admin/events', fest()), 403)
    is('missing title 400', await evA.post('/api/admin/events', fest({ title: { en: '', ar: '' } })), 400)
    is('bad start 400', await evA.post('/api/admin/events', fest({ start: '2026-13-40' })), 400)
    is('date without offset 400', await evA.post('/api/admin/events', fest({ start: '2026-12-20T10:00:00' })), 400)
    is('end before start 400', await evA.post('/api/admin/events', fest({ end: iso(9) })), 400)
    is('bad season 400', await evA.post('/api/admin/events', fest({ season: 'autumn' })), 400)
    is('bad theme colour 400', await evA.post('/api/admin/events', fest({ theme: { from: 'red', to: '#000000', accent: '#ffffff', angle: 90, pattern: 'dots', art: 'sun' } })), 400)
    is('bad theme art 400', await evA.post('/api/admin/events', fest({ theme: { from: '#111111', to: '#000000', accent: '#ffffff', angle: 90, pattern: 'dots', art: 'dragon' } })), 400)
    is('bad theme pattern 400', await evA.post('/api/admin/events', fest({ theme: { from: '#111111', to: '#000000', accent: '#ffffff', angle: 90, pattern: 'plaid', art: 'sun' } })), 400)
    is('bad theme angle 400', await evA.post('/api/admin/events', fest({ theme: { from: '#111111', to: '#000000', accent: '#ffffff', angle: 400, pattern: 'dots', art: 'sun' } })), 400)
    is('http link 400', await evA.post('/api/admin/events', fest({ link: 'http://example.com' })), 400)
    is('bad festival WhatsApp 400', await evA.post('/api/admin/events', fest({ contactPhone: '12' })), 400)
    is('program too long 400', await evA.post('/api/admin/events', fest({ program: Array.from({ length: 41 }, () => ({ when: { en: 'x', ar: '' }, title: { en: 'y', ar: '' } })) })), 400)
    is('bad deadline 400', await evA.post('/api/admin/events', fest({ requestsCloseAt: 'tomorrow' })), 400)
    is('unknown tent type in offers 400', await evA.post('/api/admin/events', fest({ offers: [{ tentTypeId: 99999, capacity: 1 }] })), 400)
    is('offer without tentTypeId 400', await evA.post('/api/admin/events', fest({ offers: [{ id: tt.mini.id }] })), 400)
    is('negative capacity 400', await evA.post('/api/admin/events', fest({ offers: [{ tentTypeId: tt.mini.id, capacity: -1 }] })), 400)
    is('cross-site create 403', await evA.post('/api/admin/events', fest(), { origin: EVIL }), 403)

    const c = await evA.post('/api/admin/events', fest({ published: false, theme: null }))
    is('create draft 201', c, 201)
    F = c.json.event
    check('slug made from title + year', F.slug.startsWith('test-fest-') && /\d{4}$/.test(F.slug), F.slug)
    check('default theme follows season', F.theme?.preset === 'summer' && F.theme?.art === 'sun')
    check('unknown tag dropped', JSON.stringify(F.tags) === '["food"]')
    check('new festival offers every active tent type', F.offers.length === catalog.tentTypes.filter((t) => t.active).length, `${F.offers.length}`)
    check('draft hidden from the public', !(await anon.get('/api/events')).json.events.some((e) => e.slug === F.slug))

    // a GET → PUT round trip must just work
    is('round trip PUT', await evA.put(`/api/admin/events/${F.id}`, F), 200)

    const full = {
      ...F,
      published: true,
      theme: { preset: 'custom', from: '#C81D4E', to: '#ff7a59', accent: '#ffd23f', angle: 120, pattern: 'stripes', art: 'gift' },
      entry: { en: 'Free entry', ar: 'الدخول مجاني' },
      amenities: ['parking', 'accessible', 'teleporter'],
      program: [{ when: { en: 'Fri 6 pm', ar: 'الجمعة 6' }, title: { en: 'Opening', ar: 'الافتتاح' } }, { when: { en: '', ar: '' }, title: { en: '', ar: '' } }],
      vendorInfo: { en: 'Setup Friday 9 am.\n\nBring a table.', ar: 'التجهيز الجمعة' },
      link: 'https://www.instagram.com/',
      contactPhone: '76 512 763',
      showPrices: true,
      offers: [
        { tentTypeId: tt.mini.id, capacity: 2, price: 10000 },
        { tentTypeId: tt.classic.id, capacity: null, price: null },
        { tentTypeId: tt.food.id, capacity: 3, price: null },
      ],
      serviceOffers: [{ serviceId: sv.electricity.id, price: 500 }, { serviceId: sv.table.id, price: null }],
    }
    const u = await evA.put(`/api/admin/events/${F.id}`, full)
    is('update with theme, details and offers', u, 200)
    F = u.json.event
    check('theme colours lower-cased', F.theme.from === '#c81d4e' && F.theme.art === 'gift', JSON.stringify(F.theme))
    check('unknown amenity dropped', JSON.stringify(F.amenities) === '["parking","accessible"]', JSON.stringify(F.amenities))
    check('empty program rows dropped', F.program.length === 1)
    check('vendor notes keep line breaks', F.vendorInfo.en === 'Setup Friday 9 am.\n\nBring a table.', JSON.stringify(F.vendorInfo.en))
    check('festival WhatsApp normalised', F.contactPhone === '+96176512763', F.contactPhone)
    check('offers saved', F.offers.length === 3 && F.serviceOffers.length === 2)
    const pub = (await anon.get('/api/events')).json.events.find((e) => e.slug === F.slug)
    check('published festival public', !!pub)
    check('public tents: override + default price', pub?.tents.find((t) => t.key === 'mini')?.price === 10000 && pub?.tents.find((t) => t.key === 'classic')?.price === 25000, JSON.stringify(pub?.tents?.map((t) => [t.key, t.price])))
    check('public tents: spots left', pub?.tents.find((t) => t.key === 'mini')?.left === 2 && pub?.tents.find((t) => t.key === 'classic')?.left === null)
    check('public services: override price', pub?.services.find((s) => s.key === 'electricity')?.price === 500)
    check('festival days', pub?.days === 3, `${pub?.days}`)
    check('admin-only fields hidden', pub && !('offers' in pub) && !('pricesOn' in pub))

    // photos
    const img = await evA.req('POST', `/api/admin/events/${F.id}/images?w=1&h=1&alt=Test`, { raw: PNG_1PX, type: 'image/png' })
    is('upload PNG', img, 201)
    const url = img.json?.event?.cover?.url
    check('first photo becomes cover', !!url)
    const got = await anon.get(url)
    check('photo served as image/png, cached forever', got.status === 200 && got.headers.get('content-type') === 'image/png' && /immutable/.test(got.headers.get('cache-control') ?? ''), `${got.status} ${got.headers.get('content-type')}`)
    check('photo has nosniff', got.headers.get('x-content-type-options') === 'nosniff')
    is('fake image 400', await evA.req('POST', `/api/admin/events/${F.id}/images`, { raw: Buffer.from('<svg onload=alert(1)>'), type: 'image/png' }), 400)
    is('upload by tents-only admin 403', await tnA.req('POST', `/api/admin/events/${F.id}/images`, { raw: PNG_1PX, type: 'image/png' }), 403)
    const otherImgId = img.json.event.images[0].id
    const G = (await evA.post('/api/admin/events', fest({ title: { en: `Other ${stamp}`, ar: 'آخر' }, published: false }))).json.event
    is('cover from another festival refused', await evA.put(`/api/admin/events/${G.id}/cover`, { imageId: otherImgId }), 404)
    is('delete photo', await evA.del(`/api/admin/images/${otherImgId}`), 200)
    is('deleted photo gone', await anon.get(url), 404)
    is('delete other festival', await evA.del(`/api/admin/events/${G.id}`), 200)
    is('deleted festival 404', await evA.put(`/api/admin/events/${G.id}`, fest()), 404)
  }

  /* ------------------------------------------------------------------ */
  begin('tent requests')
  const req = (over = {}) => ({ name: 'Rami Vendor', phone: '71 123 456', brand: 'Rami Sweets', category: 'sweets', eventSlug: F.slug, tentType: 'classic', services: [], note: 'Near the stage please\nThanks', lang: 'en', ...over })
  {
    const v = () => new Client()
    is('unknown festival 400', await v().post('/api/tent-requests', req({ eventSlug: 'nope' })), 400)
    is('tent type not offered here 400', await v().post('/api/tent-requests', req({ tentType: 'corner' })), 400)
    is('unknown tent type 400', await v().post('/api/tent-requests', req({ tentType: 'castle' })), 400)
    is('service not offered here 400', await v().post('/api/tent-requests', req({ services: [{ key: 'water', qty: 1 }] })), 400)
    is('service not for this tent 400', await v().post('/api/tent-requests', req({ tentType: 'food', services: [{ key: 'extra-table', qty: 1 }] })), 400)
    is('too many of a service 400', await v().post('/api/tent-requests', req({ services: [{ key: 'extra-table', qty: 4 }] })), 400)
    is('zero of a service 400', await v().post('/api/tent-requests', req({ services: [{ key: 'extra-table', qty: 0 }] })), 400)
    is('bad phone 400', await v().post('/api/tent-requests', req({ phone: '12' })), 400)
    is('missing name 400', await v().post('/api/tent-requests', req({ name: '' })), 400)
    is('bad category 400', await v().post('/api/tent-requests', req({ category: 'weapons' })), 400)
    is('from another site 403', await v().post('/api/tent-requests', req(), { origin: EVIL }), 403)

    const ok = await v().post('/api/tent-requests', req({ services: [{ key: 'electricity', qty: 1 }, { key: 'extra-table', qty: 2 }] }))
    is('valid request 201', ok, 201)
    // classic 25000 once + electricity 500 × 3 days + table 1500 × 2
    check('quote = 25000 + 500×3 + 1500×2 = 29500', ok.json?.quote?.total === 29500 && ok.json?.quote?.partial === false && ok.json?.quote?.days === 3 && ok.json?.quote?.currency === 'USD', JSON.stringify(ok.json?.quote))
    const food = await v().post('/api/tent-requests', req({ tentType: 'food' }))
    check('per-day tent: 5000 × 3 days', food.json?.quote?.total === 15000, JSON.stringify(food.json?.quote))
    await sup.put(`/api/admin/services/${sv.table.id}`, { ...sv.table, price: null })
    const partial = await v().post('/api/tent-requests', req({ services: [{ key: 'extra-table', qty: 1 }] }))
    check('on-request item → partial quote', partial.json?.quote?.partial === true && partial.json?.quote?.total === 25000, JSON.stringify(partial.json?.quote))
    await sup.put(`/api/admin/services/${sv.table.id}`, { ...sv.table, price: 1500 })

    // capacity: mini has 2 spots
    const m1 = await v().post('/api/tent-requests', req({ tentType: 'mini' }))
    const m2 = await v().post('/api/tent-requests', req({ tentType: 'mini' }))
    is('mini spot 1', m1, 201)
    is('mini spot 2', m2, 201)
    is('mini full → 409', await v().post('/api/tent-requests', req({ tentType: 'mini' })), 409)
    const pubMini = (await anon.get('/api/events')).json.events.find((e) => e.slug === F.slug).tents.find((t) => t.key === 'mini')
    check('public shows mini sold out', pubMini.soldOut === true && pubMini.left === 0)
    // food has 3 spots and 1 taken: 8 vendors at once → exactly 2 more get in
    const burst = await Promise.all(Array.from({ length: 8 }, () => v().post('/api/tent-requests', req({ tentType: 'food' }))))
    const won = burst.filter((r) => r.status === 201).length
    check('last spots can’t be double-booked', won === 2 && burst.filter((r) => r.status === 409).length === 6, `${won} × 201`)

    // admin side
    const list = await tnA.get('/api/admin/tent-requests')
    is('list requests', list, 200)
    const mine = list.json.requests.find((r) => r.id === ok.json.id)
    check('request keeps services, note and quote', mine?.services?.length === 2 && mine?.services[1]?.qty === 2 && mine?.vendorNote === 'Near the stage please\nThanks' && mine?.quote?.total === 29500 && mine?.tentName === 'Classic tent', JSON.stringify(mine))
    is('bad status 400', await tnA.patch(`/api/admin/tent-requests/${m1.json.id}`, { status: 'maybe' }), 400)
    is('note too long 400', await tnA.patch(`/api/admin/tent-requests/${m1.json.id}`, { status: 'new', note: 'x'.repeat(501) }), 400)
    is('events-only admin can’t update 403', await evA.patch(`/api/admin/tent-requests/${m1.json.id}`, { status: 'declined' }), 403)
    is('decline mini 1', await tnA.patch(`/api/admin/tent-requests/${m1.json.id}`, { status: 'declined', note: 'no space' }), 200)
    is('declined spot is free again', await v().post('/api/tent-requests', req({ tentType: 'mini' })), 201)
    is('delete a request', await tnA.del(`/api/admin/tent-requests/${partial.json.id}`), 200)
    const xl = await v().post('/api/tent-requests', req({ name: '=HYPERLINK("http://evil")', tentType: 'classic' }))
    is('formula-looking name accepted', xl, 201)
    const csv = await tnA.get('/api/admin/export/tent-requests.csv')
    check('CSV export', csv.status === 200 && /text\/csv/.test(csv.headers.get('content-type') ?? '') && csv.text.includes('services') && csv.text.includes('quote'), csv.headers.get('content-type'))
    check('CSV formula injection neutralised', csv.text.includes(`"'=HYPERLINK(""http://evil"")"`) || csv.text.includes(`'=HYPERLINK`), csv.text.split('\n').find((l) => l.includes('HYPERLINK')))

    // pricing switches
    await sup.put('/api/admin/settings', { pricingEnabled: false })
    const off = (await anon.get('/api/events')).json
    const offF = off.events.find((e) => e.slug === F.slug)
    check('pricing off: no prices anywhere', off.pricing.enabled === false && offF.showPrices === false && offF.tents.every((t) => t.price === null) && offF.services.every((s) => s.price === null))
    const noQuote = await v().post('/api/tent-requests', req())
    check('pricing off: no quote', noQuote.status === 201 && noQuote.json.quote === null, noQuote.text)
    await sup.put('/api/admin/settings', { pricingEnabled: true })
    await evA.put(`/api/admin/events/${F.id}`, { ...F, showPrices: false })
    const hidden = (await anon.get('/api/events')).json.events.find((e) => e.slug === F.slug)
    check('festival hides its prices', hidden.showPrices === false && hidden.tents.every((t) => t.price === null))
    await evA.put(`/api/admin/events/${F.id}`, { ...F, showPrices: true })

    // closed states
    await evA.put(`/api/admin/events/${F.id}`, { ...F, requestsCloseAt: iso(-1) })
    check('deadline passed → closed', (await anon.get('/api/events')).json.events.find((e) => e.slug === F.slug).requestsOpen === false)
    is('deadline passed → 409', await v().post('/api/tent-requests', req()), 409)
    await evA.put(`/api/admin/events/${F.id}`, { ...F, vendors: 'soon', requestsCloseAt: null })
    is('vendors “soon” → 409', await v().post('/api/tent-requests', req()), 409)
    await evA.put(`/api/admin/events/${F.id}`, { ...F, vendors: 'open', start: iso(-5), end: iso(-3, 23) })
    is('ended festival → 409', await v().post('/api/tent-requests', req()), 409)
    await evA.put(`/api/admin/events/${F.id}`, { ...F })
    is('used tent type can’t be deleted 409', await sup.del(`/api/admin/tent-types/${tt.mini.id}`), 409)

    const rl = v()
    let last
    for (let i = 0; i < 6; i++) last = await rl.post('/api/tent-requests', req())
    is('6th request in 10 min from one visitor 429', last, 429)
    const before = (await tnA.get('/api/admin/tent-requests')).json.requests.length
    is('honeypot 201', await v().post('/api/tent-requests', req({ website: 'spam' })), 201)
    check('honeypot saved nothing', (await tnA.get('/api/admin/tent-requests')).json.requests.length === before)
  }

  /* ------------------------------------------------------------------ */
  begin('users & access')
  {
    is('non-super can’t add a super-admin email', await adA.post('/api/admin/users', { name: 'X', email: superUser.email, isAdmin: true }), 403)
    is('duplicate email 409', await adA.post('/api/admin/users', { name: 'X', email: email('events'), isAdmin: true }), 409)
    is('bad email 400', await adA.post('/api/admin/users', { name: 'X', email: 'nope', isAdmin: true }), 400)
    is('bad phone 400', await adA.post('/api/admin/users', { name: 'X', email: email('px'), phone: '1', isAdmin: true }), 400)
    is('events admin can’t add admins 403', await evA.post('/api/admin/users', { name: 'X', email: email('nx'), isAdmin: true }), 403)
    is('can’t change own access 403', await adA.patch(`/api/admin/users/${adA.id}`, { perms: { events: true } }), 403)
    const supRow = (await sup.get('/api/admin/users?kind=admins')).json.users.find((u) => u.isSuper)
    is('non-super can’t edit a super 403', await adA.patch(`/api/admin/users/${supRow.id}`, { name: 'Hacked' }), 403)
    is('super renames self', await sup.patch(`/api/admin/users/${supRow.id}`, { name: 'Super Renamed' }), 200)
    is('super can’t demote a super 403', await sup.patch(`/api/admin/users/${supRow.id}`, { isAdmin: false }), 403)
    is('non-super can’t reset a super’s password 403', await adA.post(`/api/admin/users/${supRow.id}/password`, {}), 403)
    is('super can’t be deleted 403', await adA.del(`/api/admin/users/${supRow.id}`), 403)
    is('can’t delete yourself here 403', await adA.del(`/api/admin/users/${adA.id}`), 403)

    // reset password: new one works, old one and old sessions don't
    const reset = await adA.post(`/api/admin/users/${evA.id}/password`, {})
    is('reset password', reset, 200)
    check('old session ended', (await evA.get('/api/me')).json.user === null)
    is('old password fails', await new Client().post('/api/auth/login', { email: email('events'), password: evA.password }), 401)
    await evA.login(email('events'), reset.json.password)
    check('new password works', (await evA.get('/api/me')).json.user?.perms?.events === true)

    // disable: signed out at once, can't sign in
    const tmp = await mk('temp', { tents: true })
    is('disable admin', await adA.patch(`/api/admin/users/${tmp.id}`, { disabled: true }), 200)
    check('disabled admin signed out', (await tmp.get('/api/me')).json.user === null)
    is('disabled admin can’t sign in', await new Client().post('/api/auth/login', { email: email('temp'), password: tmp.password }), 401)

    // promoting an account whose email isn't confirmed replaces its password
    const squat = await sup.post('/api/admin/users', { name: 'Squat', email: email('squat'), isAdmin: false })
    check('member created by admin has a password', squat.json?.user?.hasPassword === true && squat.json?.user?.emailVerified === false, squat.text)
    const prom = await adA.patch(`/api/admin/users/${squat.json.user.id}`, { isAdmin: true, perms: { tents: true } })
    check('promoted unconfirmed account loses its old password', prom.status === 200 && prom.json.user.hasPassword === false, prom.text)

    // first email-code sign-in to an unconfirmed account drops earlier password & sessions
    const pre = await sup.post('/api/admin/users', { name: 'Pre', email: email('pre'), isAdmin: false })
    const squatter = new Client()
    await squatter.login(email('pre'), pre.json.password)
    const owner = new Client()
    await owner.post('/api/auth/code', { email: email('pre') })
    const ov = await owner.post('/api/auth/code/verify', { email: email('pre'), code: lastCode(email('pre')) })
    check('owner gets the account, without the old password', ov.status === 200 && ov.json.user.hasPassword === false && ov.json.user.emailVerified === true, ov.text)
    check('earlier session ended', (await squatter.get('/api/me')).json.user === null)

    // members
    const ml = await mbA.get('/api/admin/users?kind=members')
    const victim = ml.json.users.find((u) => !u.isAdmin && u.name === 'Phone Fan')
    check('member list has phone sign-ups', victim?.phone === '+96171555666', JSON.stringify(victim))
    is('members admin can’t delete an admin 403', await mbA.del(`/api/admin/users/${evA.id}`), 403)
    is('members admin deletes a member', await mbA.del(`/api/admin/users/${victim.id}`), 200)
    const audit = await adA.get('/api/admin/audit')
    const actions = new Set(audit.json.entries?.map((e) => e.action) ?? audit.json.log?.map((e) => e.action) ?? [])
    check('activity log records changes', ['event.create', 'user.create', 'tent-type.create', 'service.create', 'settings.update', 'tent.update'].every((a) => actions.has(a)), [...actions].join(','))
    const mcsv = await mbA.get('/api/admin/export/members.csv')
    check('members CSV', mcsv.status === 200 && mcsv.text.startsWith('id,joined_beirut'), mcsv.text.slice(0, 40))
    is('delete festival', await evA.del(`/api/admin/events/${F.id}`), 200)
    check('festival gone from the public', !(await anon.get('/api/events')).json.events.some((e) => e.slug === F.slug))
  }

  console.log(`\n${pass} passed, ${failures.length} failed`)
  for (const f of failures) console.log(`  ✗ ${f}`)
  return failures.length
}
