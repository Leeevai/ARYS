import { useMemo, useState } from 'react'
import { CalendarRange, ImageIcon, Plus, Search } from 'lucide-react'
import type { FestivalEvent } from '../../data/events'
import { themeOf } from '../../data/themes'
import { ArtIcon, ThemeBand } from '../../components/FestivalArt'
import { Link } from '../../lib/router'
import { cn } from '../../lib/utils'
import { useApi } from '../useApi'
import { Badge, Empty, Input, PageHeader, Skeleton, lbl } from '../ui'

export type AdminEvent = FestivalEvent & {
  id: number
  published: boolean
  updatedAt: string
  /** the festival's own "show prices" switch (showPrices also needs pricing on site-wide) */
  pricesOn: boolean
  offers: Array<{ tentTypeId: number; capacity: number | null; price: number | null; taken: number }>
  serviceOffers: Array<{ serviceId: number; price: number | null }>
}

const FILTERS = ['all', 'upcoming', 'past', 'drafts'] as const

export function dateRange(start: string, end: string) {
  const f = (iso: string, year: boolean) =>
    new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'Asia/Beirut' })
  return `${f(start, false)} – ${f(end, true)}`
}

export default function Festivals() {
  const { data, error } = useApi<{ events: AdminEvent[] }>('/api/admin/events')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all')

  const list = useMemo(() => {
    const now = Date.now()
    return (data?.events ?? []).filter((e) => {
      const ended = new Date(e.end).getTime() < now
      if (filter === 'upcoming' && (ended || !e.published)) return false
      if (filter === 'past' && !ended) return false
      if (filter === 'drafts' && e.published) return false
      const hay = `${e.title.en} ${e.title.ar} ${e.city.en} ${e.venue.en}`.toLowerCase()
      return !q || hay.includes(q.toLowerCase())
    })
  }, [data, q, filter])

  return (
    <>
      <PageHeader
        title="Festivals"
        sub="Create and edit festivals, their dates, details and photos. Changes show on the website right away."
        actions={
          <Link to="/admin/festivals/new" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-sm font-medium text-white shadow-sm hover:bg-violet-700">
            <Plus className="size-4" /> New festival
          </Link>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <Input placeholder="Search festivals…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 text-sm">
          {FILTERS.map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={cn('rounded-md px-3 py-1.5 font-medium capitalize', filter === f ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900')}>
              {f}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Empty icon={<CalendarRange className="size-5" />} title="No festivals here" sub="Try another filter, or create a new festival." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((e) => {
            const theme = themeOf(e)
            const ended = new Date(e.end).getTime() < Date.now()
            const booked = e.offers.reduce((n, o) => n + o.taken, 0)
            const capacity = e.offers.every((o) => o.capacity !== null) ? e.offers.reduce((n, o) => n + (o.capacity ?? 0), 0) : null
            return (
              <Link
                key={e.id}
                to={`/admin/festivals/${e.id}`}
                className="group overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,.04)] transition hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md"
              >
                <ThemeBand theme={theme} scene={!e.cover} sceneClass="w-32 -bottom-4 ltr:-right-2 rtl:-left-2 sm:w-36" className="h-36">
                  {e.cover && <img src={e.cover.url} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-105" />}
                  <div className="absolute top-2.5 left-2.5 flex gap-1.5">
                    <Badge tone={e.published ? 'green' : 'zinc'} className="bg-white/95">
                      {e.published ? 'Published' : 'Draft'}
                    </Badge>
                    {ended && <Badge className="bg-white/95">Ended</Badge>}
                  </div>
                  <span className="absolute right-2.5 bottom-2.5 flex items-center gap-1 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-medium text-white">
                    <ImageIcon className="size-3" /> {e.images?.length ?? 0}
                  </span>
                </ThemeBand>
                <div className="space-y-1.5 p-4">
                  <div className="flex items-center gap-2">
                    <ArtIcon art={theme.art} className="size-5" />
                    <span className="text-xs font-medium text-zinc-500 uppercase">{lbl(e.season)}</span>
                    <span className="ms-auto flex gap-0.5" aria-hidden>
                      <span className="size-3 rounded-full ring-1 ring-black/10" style={{ background: theme.from }} />
                      <span className="size-3 rounded-full ring-1 ring-black/10" style={{ background: theme.to }} />
                      <span className="size-3 rounded-full ring-1 ring-black/10" style={{ background: theme.accent }} />
                    </span>
                  </div>
                  <h3 className="leading-snug font-semibold text-zinc-900">{e.title.en}</h3>
                  <p className="text-sm text-zinc-500">
                    {dateRange(e.start, e.end)} · {e.city.en}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Badge tone={e.requestsOpen ? 'green' : e.vendors === 'soon' ? 'amber' : 'zinc'}>{e.requestsOpen ? 'Taking requests' : e.vendors === 'open' ? 'Requests closed' : lbl(e.vendors)}</Badge>
                    <span className="text-xs text-zinc-500">
                      {booked} tent{booked === 1 ? '' : 's'} requested{capacity !== null ? ` of ${capacity}` : ''}
                    </span>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </>
  )
}
