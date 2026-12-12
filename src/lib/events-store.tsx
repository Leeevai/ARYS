/**
 * Festivals for the public site. Starts with the bundled list (instant first
 * paint, works offline) and swaps in the live list from the API.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { EVENTS, upcomingEvents, type FestivalEvent, type Pricing } from '../data/events'
import { api } from './api'

interface EventsState {
  events: FestivalEvent[]
  upcoming: FestivalEvent[]
  live: boolean
  pricing: Pricing
  bySlug: (slug: string | null | undefined) => FestivalEvent | undefined
  reload: () => void
}

const Ctx = createContext<EventsState | null>(null)

export function EventsProvider({ children }: { children: ReactNode }) {
  const [events, setEvents] = useState<FestivalEvent[]>(EVENTS)
  const [live, setLive] = useState(false)
  const [pricing, setPricing] = useState<Pricing>({ enabled: false, currency: 'USD' })

  const reload = useCallback(() => {
    api<{ events: FestivalEvent[]; pricing?: Pricing }>('/api/events')
      .then((d) => {
        if (Array.isArray(d.events)) {
          setEvents(d.events)
          if (d.pricing) setPricing(d.pricing)
          setLive(true)
        }
      })
      .catch(() => {
        /* keep the bundled list */
      })
  }, [])

  useEffect(reload, [reload])

  const value = useMemo<EventsState>(
    () => ({
      events,
      upcoming: upcomingEvents(events),
      live,
      pricing,
      bySlug: (slug) => (slug ? events.find((e) => e.slug === slug) : undefined),
      reload,
    }),
    [events, live, pricing, reload],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useEvents() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useEvents must be used inside EventsProvider')
  return c
}
