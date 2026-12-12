/** Helpers for a festival's vendor side: availability, prices, estimates. */
import type { FestivalEvent, ServiceOffer, TentOffer } from '../data/events'

/** Tent requests accepted right now (the API decides; bundled data falls back to `vendors`). */
export function requestsOpen(ev: FestivalEvent) {
  return ev.requestsOpen ?? ev.vendors === 'open'
}

export function vendorState(ev: FestivalEvent): 'open' | 'soon' | 'closed' {
  if (requestsOpen(ev)) return 'open'
  return ev.vendors === 'soon' ? 'soon' : 'closed'
}

/** What a tent costs for the whole festival (per-day prices × festival days). */
export function festivalCost(ev: FestivalEvent, t: Pick<TentOffer, 'price' | 'unit'>) {
  return t.price === null ? null : t.price * (t.unit === 'day' ? (ev.days ?? 1) : 1)
}

/** Cheapest available tent with a price (compared over the whole festival), when prices are shown. */
export function fromPrice(ev: FestivalEvent): TentOffer | null {
  if (!ev.showPrices || !ev.tents?.length) return null
  const priced = ev.tents.filter((t) => t.price !== null && !t.soldOut)
  if (!priced.length) return null
  return priced.reduce((a, b) => ((festivalCost(ev, a) ?? 0) <= (festivalCost(ev, b) ?? 0) ? a : b))
}

export function servicesFor(ev: FestivalEvent, tentKey: string): ServiceOffer[] {
  return (ev.services ?? []).filter((s) => s.tentTypes.length === 0 || s.tentTypes.includes(tentKey))
}

export interface Estimate {
  total: number
  partial: boolean
  days: number
}

/** Same maths as the API: per-day items × festival days, others once. */
export function estimate(ev: FestivalEvent, tent: TentOffer | undefined, picked: Record<string, number>): Estimate | null {
  if (!ev.showPrices || !tent) return null
  const days = ev.days ?? 1
  const lines: Array<{ price: number | null; unit: 'event' | 'day'; qty: number }> = [{ price: tent.price, unit: tent.unit, qty: 1 }]
  for (const s of servicesFor(ev, tent.key)) {
    const qty = picked[s.key]
    if (qty) lines.push({ price: s.price, unit: s.unit, qty })
  }
  let total = 0
  let partial = false
  for (const l of lines) {
    if (l.price === null) partial = true
    else total += l.price * l.qty * (l.unit === 'day' ? days : 1)
  }
  return { total, partial, days }
}
