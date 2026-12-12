/**
 * ⚠️ SAMPLE EVENTS — names, dates, venues and highlights are placeholders
 * so the site can be previewed. Replace with the real ARYS calendar.
 *
 * The data lives in events.json so the website and the Rust API (api/)
 * share one source of truth. Times carry their Beirut offset
 * (+02:00 in winter, +03:00 in summer).
 */
import eventsData from './events.json'
export type Season = 'christmas' | 'ramadan' | 'spring' | 'summer'
export type L = { en: string; ar: string }
export type LList = { en: string[]; ar: string[] }

export interface FestivalEvent {
  slug: string
  season: Season
  title: L
  tagline: L
  start: string
  end: string
  hours: L
  venue: L
  city: L
  mapsQuery: string
  highlights: LList
  tags: Array<'free' | 'kids' | 'food' | 'music' | 'night' | 'family'>
  vendors: 'open' | 'soon' | 'closed'
  /** set when the festival comes from the API */
  id?: number
  published?: boolean
  cover?: EventImage | null
  images?: EventImage[]
}

export interface EventImage {
  id: number
  url: string
  w?: number | null
  h?: number | null
  alt?: string
}

export const EVENTS = eventsData as FestivalEvent[]

export function upcomingEvents(list: FestivalEvent[] = EVENTS, now = Date.now()) {
  return list.filter((e) => new Date(e.end).getTime() >= now).sort(
    (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
  )
}

export function eventStatus(e: FestivalEvent, now = Date.now()): 'live' | 'upcoming' | 'past' {
  const s = new Date(e.start).getTime()
  const en = new Date(e.end).getTime()
  if (now > en) return 'past'
  if (now >= s) return 'live'
  return 'upcoming'
}
