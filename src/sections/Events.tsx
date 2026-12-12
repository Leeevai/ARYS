import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { lazy, Suspense, useState } from 'react'
import { ArrowRight, ArrowLeft, MapPin, Clock, List, CalendarDays } from 'lucide-react'
import { SegmentedControl, SegmentedControlItem } from '../components/boardui/segmented-control'
import { useI18n } from '../lib/i18n'
import { useAppState } from '../lib/app-state'
import { SectionHeading } from '../components/ui'
import { StatusBadge } from '../components/StatusBadge'
import type { FestivalEvent, Season } from '../data/events'
import { useEvents } from '../lib/events-store'
import { SEASON_ORDER, SEASON_THEME } from '../data/seasons'
import { cn, dayAndMonth } from '../lib/utils'
import { Snowflake, Lantern, Flower, Sun, Sparkle } from '../art/Stickers'

const ICONS = { christmas: Snowflake, ramadan: Lantern, spring: Flower, summer: Sun }

// The calendar (React Aria + date maths) only downloads when someone opens it.
const EventsCalendar = lazy(() => import('./EventsCalendar'))

function CalendarFallback() {
  return <div className="card-pop mx-auto mt-6 h-[430px] w-[min(100%,372px)] animate-pulse bg-paper/70 sm:w-[408px]" aria-hidden />
}

function Ticket({ ev, index }: { ev: FestivalEvent; index: number }) {
  const { t, p, lang, dir } = useI18n()
  const { openEvent } = useAppState()
  const theme = SEASON_THEME[ev.season]
  const s = dayAndMonth(ev.start, lang)
  const e = dayAndMonth(ev.end, lang)
  const multi = s.day !== e.day || s.month !== e.month
  const Icon = ICONS[ev.season]
  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight

  return (
    <motion.li
      layout
      className="min-w-0"
      initial={{ opacity: 0, y: 30, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
      transition={{ type: 'spring', stiffness: 260, damping: 26, delay: index * 0.04 }}
    >
      <button
        onClick={() => openEvent(ev.slug)}
        className="group card-pop relative flex w-full items-stretch overflow-hidden bg-paper text-start transition-transform duration-300 ease-[var(--ease-bounce)] hover:-translate-y-1.5 hover:-rotate-[0.6deg] active:translate-y-0.5"
      >
        {/* stub */}
        <div className="relative flex w-[5.6rem] shrink-0 flex-col items-center justify-center gap-0.5 px-2 py-4 sm:w-28" style={{ background: theme.bg, color: theme.fg }}>
          <Icon className="mb-1 size-7 transition-transform duration-500 group-hover:rotate-[20deg]" c={ev.season === 'christmas' ? '#fff' : undefined} />
          <span className="font-display text-[2.1rem] leading-none font-extrabold">{s.day}</span>
          <span className="text-[13px] font-bold uppercase">{s.month}</span>
          {multi && (
            <span className="mt-1 rounded-full bg-black/20 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap" dir="auto">
              → {e.day} {e.month}
            </span>
          )}
        </div>
        {/* perforation */}
        <div className="relative w-0 border-s-[2.5px] border-dashed border-ink/70">
          <span className="absolute -top-3 left-1/2 size-5 -translate-x-1/2 rounded-full border-[2.5px] border-ink bg-cream" />
          <span className="absolute -bottom-3 left-1/2 size-5 -translate-x-1/2 rounded-full border-[2.5px] border-ink bg-cream" />
        </div>
        {/* body */}
        <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge event={ev} />
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[11px] font-bold',
                ev.vendors === 'open' ? 'bg-mint/30 text-pine' : 'bg-ink/10 text-ink-soft',
              )}
            >
              {t.events.vendors[ev.vendors]}
            </span>
          </div>
          <h3 className="font-display text-[1.3rem] leading-[1.08] font-extrabold tracking-tight rtl:leading-snug rtl:tracking-normal">{p(ev.title)}</h3>
          <div className="flex flex-col gap-1 text-[13.5px] text-ink-soft">
            <span className="flex items-center gap-1.5 truncate">
              <MapPin className="size-3.5 shrink-0" /> {p(ev.venue)}, {p(ev.city)}
            </span>
            <span className="flex items-center gap-1.5 truncate">
              <Clock className="size-3.5 shrink-0" /> {p(ev.hours)}
            </span>
          </div>
          <div className="mt-auto flex items-end justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {ev.tags.slice(0, 3).map((tag) => (
                <span key={tag} className="rounded-full border-2 border-ink/80 px-2 py-0.5 text-[11.5px] font-semibold">
                  {t.events.tags[tag]}
                </span>
              ))}
            </div>
            <span className="grid size-9 shrink-0 place-items-center rounded-full border-[2.5px] border-ink bg-sun transition-transform group-hover:scale-110">
              <Arrow className="size-4" strokeWidth={2.6} />
            </span>
          </div>
        </div>
      </button>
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
