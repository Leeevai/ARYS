import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { EVENTS, type Season } from '../data/events'

interface AppState {
  eventSlug: string | null
  openEvent: (slug: string) => void
  closeEvent: () => void
  seasonFilter: Season | 'all'
  setSeasonFilter: (s: Season | 'all') => void
  tentEvent: string
  setTentEvent: (slug: string) => void
}

const Ctx = createContext<AppState | null>(null)

const slugFromHash = () => {
  const m = window.location.hash.match(/event=([\w-]+)/)
  return m && EVENTS.some((e) => e.slug === m[1]) ? m[1] : null
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [eventSlug, setEventSlug] = useState<string | null>(() => slugFromHash())
  const [seasonFilter, setSeasonFilter] = useState<Season | 'all'>('all')
  const [tentEvent, setTentEvent] = useState<string>('')

  useEffect(() => {
    const onHash = () => setEventSlug(slugFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const openEvent = useCallback((slug: string) => {
    setEventSlug(slug)
    history.replaceState(null, '', `#event=${slug}`)
  }, [])

  const closeEvent = useCallback(() => {
    setEventSlug(null)
    if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search)
  }, [])

  const value = useMemo(
    () => ({ eventSlug, openEvent, closeEvent, seasonFilter, setSeasonFilter, tentEvent, setTentEvent }),
    [eventSlug, openEvent, closeEvent, seasonFilter, tentEvent],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAppState() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAppState must be used inside AppStateProvider')
  return c
}
