# ARYS — festival website

Mobile-first front end for **ARYS**, a non-profit that runs seasonal festivals across Lebanon and the Arab world (Christmas villages, Ramadan nights, spring fairs and summer fests) with market tents, food, music and a kids zone.

## What's inside

- **Live "washed paint" logo**: a custom WebGL marbling shader fills the ARYS wordmark. Scrolling stirs and re-mixes the colours, scrolling back un-mixes them, and tapping or hovering the logo swirls the paint (`src/lib/paint.ts`, `src/components/PaintLogo.tsx`).
- **English / Arabic** with full right-to-left layout and Arabic display fonts (`src/lib/dictionary.ts`).
- **Phone-first navigation**: a bottom tab bar on phones, a pill nav on desktop, and smooth scrolling.
- **Events**: filterable "ticket" cards and a details drawer (bottom sheet on phones) with countdown, directions, add to Google or Apple calendar (.ics), share and WhatsApp. Events deep-link via `#event=<slug>`.
- **Stacking season cards**, a scroll-reveal story, animated stats, a bento "what's inside" grid, the kids zone with a balloon-pop mini game, the tent request form (sends via WhatsApp), socials, FAQ and contact.
- Custom SVG illustrations throughout (`src/art/`), with no stock photos.
- **BoardUI components** (`src/components/boardui/`): the Date Calendar, Segmented Control and Direction Provider from [BoardUI](https://www.boardui.com) (MIT), restyled in the ARYS look. They power the Events **List / Calendar** switch: a month calendar where each festival shows as a coloured band, with jump-to-month chips. The calendar code loads only when someone opens that view.

## Stack

Vite · React 19 · TypeScript · Tailwind CSS v4 · Motion · Lenis · vaul · Radix Accordion · React Aria (via BoardUI) · sonner · canvas-confetti · lucide-react

## Editing content

| What | Where |
| --- | --- |
| Events (dates, venues, highlights) | `src/data/events.ts` |
| WhatsApp number, email, social links | `src/data/site.ts` |
| All interface text (EN + AR) | `src/lib/dictionary.ts` |
| Season colours | `src/data/seasons.ts` |
| Logo palettes along the scroll | `PALETTES` in `src/lib/paint.ts` |

> ⚠️ Events, stats, contact details and social handles are **placeholders** for the preview. Replace them with the real ones.

## Backend (Cloudflare, free plan)

The website is static (GitHub Pages). Forms post to a small **Rust** API (axum on **Cloudflare Workers** via workers-rs, compiled to WebAssembly) with a **D1** (SQLite) database, which fits well within the free plan:

| | |
| --- | --- |
| API | `https://arys.hassanmohseen22.workers.dev/api/...` (Rust code in `api/src/`) |
| Admin | `https://arys.hassanmohseen22.workers.dev/admin`: user `admin`, password stored as the `ADMIN_PASSWORD` secret |
| Database | D1 `arys-db` (Eastern Europe), tables in `api/migrations/` |

- `POST /api/tent-requests` saves the vendor tent form and `POST /api/signups` saves "Join the ARYS family".
- Inputs are validated, a hidden honeypot field catches bots, only the ARYS site may post, and each visitor is limited to 5 submissions per 10 minutes (IPs are stored only as salted hashes).
- The admin page lists requests and sign-ups with call and WhatsApp links, lets you set each tent request to new / contacted / confirmed / declined, and downloads CSVs for Excel or Google Sheets.
- If the API can't be reached, the forms fall back to opening WhatsApp, so no request is lost.

Change the admin password:

```bash
cd api && npx wrangler secret put ADMIN_PASSWORD
```

## Develop

```bash
npm install
rustup target add wasm32-unknown-unknown && cargo install worker-build   # once
npm run db:migrate:local   # once: create local tables
npm run dev:api            # Rust API on http://localhost:8787 (copy api/.dev.vars.example to api/.dev.vars first)
npm run dev                # website on http://localhost:5173, talks to the local API
```

## Deploy

```bash
npm run deploy       # website → GitHub Pages (gh-pages branch)
npm run deploy:api   # Rust API → Cloudflare Workers
npm run db:migrate   # apply new files in api/migrations/ to the live database
```

Wrangler needs a Cloudflare API token (`CLOUDFLARE_API_TOKEN`) with Workers Scripts Edit and D1 Edit permissions.
