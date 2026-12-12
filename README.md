# ARYS — festival website

**Live:** https://arys-lb.pages.dev · **Admin:** https://arys-lb.pages.dev/admin

Mobile-first website for **ARYS**, a non-profit that runs seasonal festivals across Lebanon and the Arab world (Christmas villages, Ramadan nights, spring fairs and summer fests) with market tents, food, music and a kids zone. Everything runs on Cloudflare's free plan.

## What's inside

- **Live "washed paint" logo**: a custom WebGL marbling shader fills the ARYS wordmark. Scrolling stirs and re-mixes the colours, and tapping or hovering swirls the paint (`src/lib/paint.ts`, `src/components/PaintLogo.tsx`).
- **English / Arabic** with full right-to-left layout and Arabic display fonts (`src/lib/dictionary.ts`).
- **Phone-first**: bottom tab bar on phones, pill nav on desktop, smooth scrolling.
- **Festivals from the database**: filterable "ticket" cards, a month calendar (BoardUI), and a details drawer with photos, countdown, directions, add to calendar, share and WhatsApp. Each festival deep-links via `#event=<slug>`.
- **Accounts**: anyone can create an account (email + 6-digit email code, or a password). Members get a simple *My account* page; admins also get the dashboard.
- **Forms**: tent requests and "Join the ARYS family" save to the database, with phone numbers validated (Lebanese numbers the local way, other countries with their code). If the API can't be reached, the forms fall back to WhatsApp.
- **Fully configurable festivals**: each festival has its own look (colour gradient, pattern and artwork, from presets or custom colours; no emojis), entry info, amenities ("good to know"), a program, notes for vendors, a "more info" link and its own WhatsApp number. The website's tickets, details panel and calendar and the admin cards all draw the festival the same way.
- **Tents, extras and pricing**: tent types (size, colour, price once or per day) and extra services (electricity, water, tables… with quantities and which tents they fit) are managed under *Tents & pricing*. Each festival picks what it offers, **how many tents of each** (sold-out types can't be booked, the last spot can't be double-booked) and can override prices. Prices can be switched off site-wide or per festival. Vendors see prices, spots left and a live estimate; the API stores the quote with the request. Requests close automatically after an optional deadline or when the festival ends.
- **Admin dashboard** (`/admin`, English): overview charts, festivals editor (theme designer with live preview, details, program, tents & extras, photos, publish switch), tents & pricing, tent requests (services asked for, vendor notes, estimate, status, call/WhatsApp, CSV), members (CSV, make admin), admins and their permissions, and an activity log.

## How it runs (all free)

```
Phone / browser ──► Cloudflare Pages  arys-lb.pages.dev   (static site, served from the nearest data centre: Beirut for Lebanon)
                         │  /api/*  (Pages Function, service binding — same origin, no CORS)
                         ▼
                    Rust API Worker "arys"  (axum on workers-rs, WebAssembly; no public URL)
                         ├── D1 "arys-db"   SQLite: users, sessions, festivals, tent requests, audit log  (Eastern Europe, the closest region to Lebanon)
                         └── KV "IMAGES"    festival photos
```

| Free plan limit | ARYS usage at ~100 visitors/day |
| --- | --- |
| Workers: 100,000 requests/day, 10 ms CPU each | API calls only; static files don't count |
| D1: 5 GB, 5 million row reads/day | tiny |
| KV: 1 GB, 1,000 writes/day | one write per uploaded photo |
| Brevo (email codes): 300 emails/day | capped at 250/day by the API |

## Accounts and permissions

The `users` table has one row per person with simple flags: `is_admin`, `can_manage_events`, `can_manage_tents`, `can_view_members`, `can_manage_admins`, `disabled`, `email_verified`.

- **Super admins** are the emails in the `SUPER_ADMIN_EMAILS` secret. They always have every permission and can't be disabled, demoted or deleted.
- Admins with *Manage admins* can add admins (a password is generated and shown once), change permissions, reset passwords and disable accounts.
- Passwords are hashed with PBKDF2-SHA256 plus a secret pepper. Sessions are random tokens in an `HttpOnly; Secure; SameSite=Lax` cookie (only their SHA-256 is stored). Sign-in is rate limited, every change needs a same-origin request, and admin actions go to the activity log.
- The site sends strict security headers (CSP, HSTS, no framing) from `public/_headers`.

### Email sign-in codes (free, no domain needed)

1. Create a free account at brevo.com and verify a sender address (e.g. a Gmail address for ARYS).
2. Brevo → SMTP & API → **API keys** → create one.
3. Cloudflare dashboard → Workers & Pages → **arys** → Settings → Variables and Secrets → add two **secrets**: `BREVO_API_KEY` (the key) and `EMAIL_FROM` (e.g. `ARYS <arys.lb@gmail.com>`).

The sign-in window then offers email codes automatically: new accounts confirm their email with a code, and "forgot password" works by signing in with a code. Once ARYS owns a domain, `RESEND_API_KEY` works instead of Brevo.

## Editing content

| What | Where |
| --- | --- |
| Festivals, photos, dates, themes, program | the admin dashboard → Festivals |
| Tent types, extra services, prices, currency | the admin dashboard → Tents & pricing |
| Theme presets, artwork list, amenities | `src/data/themes.json` (shared by site and API) |
| WhatsApp number, email, social links | `src/data/site.ts` |
| All interface text (EN + AR) | `src/lib/dictionary.ts` |
| Phone number rules (shared by site and API) | `src/data/phones.json` |
| Season colours | `src/data/seasons.ts` |

> Email and social handles in `src/data/site.ts` are still placeholders. The WhatsApp number (+961 76 512 763) is real.

## Deploys (CI/CD)

`.github/workflows/ci.yml`:

- **Pull requests**: checks only what changed. Website: lint + type-check + build. Rust API: `cargo fmt`, `clippy` (WebAssembly target, warnings are errors), unit tests, and the **endpoint test suite** (`api/tests/`, ~280 checks: every route as every kind of user, validation, permissions, capacity and the double-booking race, pricing switches, deadlines, CSRF and rate limits) against a real local Worker with a throwaway database.
- **Merge to `main`**: the same checks, then deploy: database migrations → API Worker → website → a smoke test of the live site. A failed run emails whoever pushed.
- Needs the repository secret `CLOUDFLARE_API_TOKEN` (Cloudflare token with Workers Scripts Edit, D1 Edit and Cloudflare Pages Edit).

**Uptime alert** (`.github/workflows/uptime.yml`): once a day it checks the live site, the API and the database. If anything fails it opens a GitHub issue titled *ARYS site is down* (GitHub emails the repo owner) and closes it once everything works again. Run it any time from the Actions tab → Uptime → Run workflow.

Manual deploy, if ever needed: `npm run db:migrate`, `npm run deploy:api`, `npm run deploy`.

**Server access:** there's no server to SSH into (Cloudflare runs the code). Instead: live logs with `cd api && npx wrangler tail`, request logs in the Cloudflare dashboard (Workers & Pages → arys → Logs), and the database console (D1 → arys-db → Console), or `npx wrangler d1 execute arys-db --remote --command "SELECT ..."`.

## Develop

```bash
npm install
rustup target add wasm32-unknown-unknown && cargo install worker-build   # once
cp api/.dev.vars.example api/.dev.vars                                   # once, local-only secrets
npm run db:migrate:local   # create local tables
npm run dev:api            # Rust API on http://localhost:8787
npm run dev                # website on http://localhost:5173 (proxies /api to the local API)
npm run test:api           # Rust unit tests
npm run test:api:endpoints # every API endpoint against a throwaway local Worker
```

## Stack

Vite · React 19 · TypeScript · Tailwind CSS v4 · Motion · Lenis · vaul · Radix · React Aria (via BoardUI) · sonner · canvas-confetti · lucide-react · Rust (axum, workers-rs) · Cloudflare Pages, Workers, D1, KV
