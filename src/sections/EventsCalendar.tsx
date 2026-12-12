import { useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { ArrowRight, ArrowLeft, MapPin } from 'lucide-react'
import { parseAbsolute, startOfMonth, endOfMonth, today, toCalendarDate, type CalendarDate } from '@internationalized/date'
import { DateCalendar, type CalendarMark } from '../components/boardui/date-calendar'
import { useI18n } from '../lib/i18n'
import { useAppState } from '../lib/app-state'
import { gradient, mix, textOn, themeOf } from '../data/themes'
import { ArtIcon } from '../components/FestivalArt'
import type { FestivalEvent } from '../data/events'
import { cn, formatDateRange, localeFor } from '../lib/utils'

const TZ = 'Asia/Beirut'

type Span = { ev: FestivalEvent; start: CalendarDate; end: CalendarDate }

const covers = (s: Span, d: CalendarDate) => d.compare(s.start) >= 0 && d.compare(s.end) <= 0

/** Calendar view of the festival dates — BoardUI Date Calendar, festival-skinned. */
export default function EventsCalendar({ events }: { events: FestivalEvent[] }) {
  const { t, p, lang, dir } = useI18n()
  const { openEvent } = useAppState()
  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight

  const spans = useMemo<Span[]>(
    () =>
      events.map((ev) => ({
        ev,
        start: toCalendarDate(parseAbsolute(ev.start, TZ)),
        end: toCalendarDate(parseAbsolute(ev.end, TZ)),
      })),
    [events],
  )

  const [focused, setFocused] = useState<CalendarDate>(() => spans[0]?.start ?? today(TZ))
  const [selected, setSelected] = useState<CalendarDate | null>(null)

  // months that have at least one festival, for quick jumping
  const months = useMemo(() => {
    const seen = new Map<string, CalendarDate>()
    for (const s of spans) {
      for (let d = startOfMonth(s.start); d.compare(s.end) <= 0; d = d.add({ months: 1 })) {
        seen.set(`${d.year}-${d.month}`, d)
      }
    }
    return [...seen.values()].sort((a, b) => a.compare(b))
  }, [spans])

  const monthStart = startOfMonth(focused)
  const monthEnd = endOfMonth(focused)
  const inMonth = spans.filter((s) => s.start.compare(monthEnd) <= 0 && s.end.compare(monthStart) >= 0)
  const monthLabel = (d: CalendarDate, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(localeFor(lang), { ...opts, timeZone: 'UTC' }).format(d.toDate('UTC'))
  const nextMonthWithEvents = months.find((m) => m.compare(monthEnd) > 0)

  const getMark = (d: CalendarDate): CalendarMark | null => {
    const s = spans.find((x) => covers(x, d))
    if (!s) return null
    const th = themeOf(s.ev)
    return { color: th.from, fg: textOn(th), soft: mix(th.from, '#ffffff', 0.72), isStart: d.compare(s.start) === 0, isEnd: d.compare(s.end) === 0 }
  }

  return (
    <div className="mx-auto mt-6 flex max-w-5xl flex-col items-center gap-5 lg:flex-row lg:items-start lg:justify-center lg:gap-8">
      <div className="flex w-full flex-col items-center gap-3 lg:w-auto">
        {/* month shortcuts */}
        <div className="no-scrollbar -mx-4 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 pb-1 sm:justify-center lg:mx-0 lg:w-[408px] lg:flex-wrap lg:px-0">
          {months.map((m) => {
            const on = m.year === focused.year && m.month === focused.month
            return (
              <button
                key={`${m.year}-${m.month}`}
                onClick={() => setFocused(m)}
                className={cn(
                  'h-9 shrink-0 rounded-full border-[2.5px] border-ink px-3.5 text-[13px] font-bold transition-colors',
                  on ? 'bg-sun' : 'bg-paper hover:bg-sun/40',
                )}
              >
                {monthLabel(m, { month: 'short', year: '2-digit' })}
              </button>
            )
          })}
        </div>

        <DateCalendar
          aria-label={t.events.cal.label}
          value={selected}
          onChange={(d) => {
            setSelected(d)
            const s = spans.find((x) => covers(x, d))
            if (s) openEvent(s.ev.slug)
          }}
          focusedValue={focused}
          onFocusChange={setFocused}
          getMark={getMark}
        />
        <p className="text-center text-[13px] font-semibold text-ink-soft">{t.events.cal.hint}</p>
      </div>

      {/* this month's festivals */}
      <div className="w-full max-w-md">
        <h3 className="font-display text-xl font-extrabold tracking-tight rtl:tracking-normal">
          {t.events.cal.inMonth(monthLabel(focused, { month: 'long', year: 'numeric' }))}
        </h3>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.ul
            key={`${focused.year}-${focused.month}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="mt-3 grid gap-2.5"
          >
            {inMonth.length === 0 && (
              <li className="rounded-3xl border-[2.5px] border-dashed border-ink/30 p-5 text-center text-[15px] font-semibold text-ink-soft">
                {t.events.cal.none}
                {nextMonthWithEvents && (
                  <button onClick={() => setFocused(nextMonthWithEvents)} className="btn-pop shadow-pop-sm mx-auto mt-3 flex h-10 bg-sun px-4 text-[13px] text-ink">
                    {t.events.cal.next} <Arrow className="size-4" />
                  </button>
                )}
              </li>
            )}
            {inMonth.map(({ ev }) => {
              const th = themeOf(ev)
              return (
                <li key={ev.slug}>
                  <button
                    onClick={() => openEvent(ev.slug)}
                    className="group pop-border shadow-pop-sm flex w-full items-center gap-3 rounded-[1.25rem] bg-paper p-2.5 text-start transition-transform hover:-translate-y-0.5"
                  >
                    <span className="grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-ink" style={{ background: gradient(th) }}>
                      <ArtIcon art={th.art} className="size-8" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-[1.05rem] leading-tight font-extrabold">{p(ev.title)}</span>
                      <span className="mt-0.5 block truncate text-[13px] text-ink-soft">{formatDateRange(ev.start, ev.end, lang)}</span>
                      <span className="flex items-center gap-1 truncate text-[12.5px] text-ink-soft">
                        <MapPin className="size-3.5 shrink-0" /> {p(ev.venue)}
                      </span>
                    </span>
                    <span className="grid size-9 shrink-0 place-items-center rounded-full border-[2.5px] border-ink bg-sun transition-transform group-hover:scale-110">
                      <Arrow className="size-4" strokeWidth={2.6} />
                    </span>
                  </button>
                </li>
              )
            })}
          </motion.ul>
        </AnimatePresence>
      </div>
    </div>
  )
}
