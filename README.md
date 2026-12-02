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

## Develop

```bash
npm install
npm run dev
```

## Deploy to GitHub Pages

```bash
npm run deploy
```

This builds the site and publishes `dist/` to the `gh-pages` branch. In the repo's **Settings → Pages**, the source should be "Deploy from a branch → `gh-pages` / root". The site is then served at `https://<owner>.github.io/ARYS/`.

## Future-ready

The data layer (`src/data/*`) and the app state (`src/lib/app-state.tsx`) are kept separate from the UI, so attendee sign-ups, tent reservations and an events API can be plugged in later without redesigning the pages.
