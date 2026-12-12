import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { lazy, Suspense, useState } from 'react'
import { List, CalendarDays } from 'lucide-react'
import { SegmentedControl, SegmentedControlItem } from '../components/boardui/segmented-control'
import { useI18n } from '../lib/i18n'
import { useAppState } from '../lib/app-state'
import { SectionHeading } from '../components/ui'
import { StatusBadge } from '../components/StatusBadge'
import type { FestivalEvent, Season } from '../data/events'
import { useEvents } from '../lib/events-store'
import { SEASON_ORDER } from '../data/seasons'
import { themeOf } from '../data/themes'
import { cn, formatMoney } from '../lib/utils'
import { Sparkle } from '../art/Stickers'
import { FestivalTicket } from '../components/FestivalTicket'
import { fromPrice, vendorState } from '../lib/festival'

// The calendar (React Aria + date maths) only downloads when someone opens it.
const EventsCalendar = lazy(() => import('./EventsCalendar'))

function CalendarFallback() {
  return <div className="card-pop mx-auto mt-6 h-[430px] w-[min(100%,372px)] animate-pulse bg-paper/70 sm:w-[408px]" aria-hidden />
}

function Ticket({ ev, index }: { ev: FestivalEvent; index: number }) {
  const { t, p, lang } = useI18n()
  const { openEvent } = useAppState()
  const { pricing } = useEvents()
  const state = vendorState(ev)
  const from = fromPrice(ev)
  return (
    <motion.li
      layout
      className="min-w-0"
      initial={{ opacity: 0, y: 30, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
      transition={{ type: 'spring', stiffness: 260, damping: 26, delay: index * 0.04 }}
    >
      <FestivalTicket
        theme={themeOf(ev)}
        title={p(ev.title)}
        place={[p(ev.venue), p(ev.city)].filter(Boolean).join(', ')}
        hours={p(ev.hours)}
        start={ev.start}
        end={ev.end}
        lang={lang}
        onClick={() => openEvent(ev.slug)}
        badges={
          <>
            <StatusBadge event={ev} />
            <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', state === 'open' ? 'bg-mint/30 text-pine' : 'bg-ink/10 text-ink-soft')}>{t.events.vendors[state]}</span>
          </>
        }
        chips={
          <>
            {from && from.price !== null && (
              <span className="rounded-full bg-ink px-2 py-0.5 text-[11.5px] font-bold text-paper" dir="auto">
                {t.money.from(formatMoney(from.price, pricing.currency, lang))}
                {from.unit === 'day' ? ` ${t.money.perDay}` : ''}
              </span>
            )}
            {ev.tags.slice(0, from ? 2 : 3).map((tag) => (
              <span key={tag} className="rounded-full border-2 border-ink/80 px-2 py-0.5 text-[11.5px] font-semibold">
                {t.events.tags[tag]}
              </span>
            ))}
          </>
        }
      />
    </motion.li>
  )
}

export function Events() {
  const { t } = useI18n()
  const { seasonFilter, setSeasonFilter } = useAppState()
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const all = useEvents().upcoming
  const list = seasonFilter === 'all' ? all : all.filter((e) => e.season === seasonFilter)
  const filters: Array<{ id: Season | 'all'; label: string }> = [
    { id: 'all', label: t.events.all },
    ...SEASON_ORDER.map((s) => ({ id: s, label: t.seasons.items[s].name })),
  ]

  return (
    <section id="events" className="relative px-4 pt-20 pb-16 sm:pt-28">
      <Sparkle className="absolute top-24 w-8 ltr:right-[8%] rtl:left-[8%]" c="#ff8fc2" />
      <SectionHeading kicker={t.events.kicker} title={t.events.title} sub={t.events.sub} kickerColor="bg-pink text-white" />

      <div className="mt-7 flex justify-center">
        <SegmentedControl
          aria-label={t.events.view.label}
          selectedKeys={[view]}
          onSelectionChange={(keys) => {
            const k = [...keys][0]
            if (k === 'list' || k === 'calendar') setView(k)
          }}
        >
          <SegmentedControlItem id="list">
            <List className="size-4" strokeWidth={2.6} /> {t.events.view.list}
          </SegmentedControlItem>
          <SegmentedControlItem id="calendar">
            <CalendarDays className="size-4" strokeWidth={2.6} /> {t.events.view.calendar}
          </SegmentedControlItem>
        </SegmentedControl>
      </div>

      <LayoutGroup>
        <div className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-2 sm:justify-center" role="tablist">
          {filters.map((f) => {
            const on = seasonFilter === f.id
            return (
              <button
                key={f.id}
                role="tab"
                aria-selected={on}
                onClick={() => setSeasonFilter(f.id)}
                className={cn(
                  'relative h-11 shrink-0 rounded-full border-[2.5px] border-ink px-4 text-[14px] font-bold whitespace-nowrap transition-colors',
                  on ? 'text-paper' : 'bg-paper text-ink hover:bg-sun/40',
                )}
              >
                {on && <motion.span layoutId="filter-pill" className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', bounce: 0.25, duration: 0.45 }} />}
                <span className="relative">{f.label}</span>
              </button>
            )
          })}
        </div>

        {view === 'calendar' ? (
          <Suspense fallback={<CalendarFallback />}>
            <EventsCalendar events={list} />
          </Suspense>
        ) : (
          <>
            <motion.ul layout className="mx-auto mt-6 grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-4 sm:gap-5 md:grid-cols-2">
              <AnimatePresence mode="popLayout">
                {list.map((ev, i) => (
                  <Ticket key={ev.slug} ev={ev} index={i} />
                ))}
              </AnimatePresence>
            </motion.ul>
            {list.length === 0 && <p className="mx-auto mt-8 max-w-md rounded-3xl bg-paper p-6 text-center font-semibold">{t.events.empty}</p>}
          </>
        )}
      </LayoutGroup>
    </section>
  )
}
