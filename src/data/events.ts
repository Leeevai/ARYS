/**
 * ⚠️ SAMPLE EVENTS — names, dates, venues and highlights are placeholders
 * so the site can be previewed. Replace with the real ARYS calendar.
 *
 * The data lives in events.json so the website and the Rust API (api/)
 * share one source of truth. Times carry their Beirut offset
 * (+02:00 in winter, +03:00 in summer).
 */
import eventsData from './events.json'
import type { AmenityId, FestivalTheme } from './themes'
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
  theme?: FestivalTheme | null
  entry?: L
  amenities?: AmenityId[]
  program?: ProgramItem[]
  vendorInfo?: L
  link?: string
  contactPhone?: string
  requestsOpen?: boolean
  requestsCloseAt?: string | null
  showPrices?: boolean
  days?: number
  tents?: TentOffer[]
  services?: ServiceOffer[]
}

export interface ProgramItem {
  when: L
  title: L
}

/** A tent type as this festival offers it (price in minor units, null = on request). */
export interface TentOffer {
  key: string
  name: L
  description: L
  width: number | null
  depth: number | null
  color: string
  price: number | null
  unit: 'event' | 'day'
  capacity: number | null
  left: number | null
  soldOut: boolean
}

export interface ServiceOffer {
  key: string
  name: L
  description: L
  price: number | null
  unit: 'event' | 'day'
  maxQty: number
  /** tent type keys it's available for; empty = all */
  tentTypes: string[]
}

export interface Pricing {
  enabled: boolean
  currency: string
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
