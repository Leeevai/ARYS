/**
 * Date calendar — adapted from BoardUI (MIT),
 * https://www.boardui.com/components/date-calendar
 *
 * BoardUI's month panel on React Aria's Calendar (arrows move by day,
 * Page Up/Down by month, Home/End to the month's edges, Enter picks; RTL and
 * locale aware via the DirectionProvider) with its range-band technique: a
 * band behind consecutive days that bridges the gaps between cells, rounded
 * at week edges.
 *
 * Festival twist: instead of a selected range, the bands are painted from
 * `getMark(date)` so multi-day events read as one coloured stretch, with a
 * solid pill on the first and last day. Re-skinned with the ARYS ink outline,
 * bigger touch targets for phones, and our chevrons.
 */
import { useContext } from 'react'
import {
  Button as RACButton,
  Calendar as AriaCalendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  CalendarStateContext,
  useLocale,
} from 'react-aria-components'
import type { CalendarCellRenderProps, CalendarProps as AriaCalendarProps, DateValue } from 'react-aria-components'
import { endOfWeek, getLocalTimeZone, isSameDay, startOfWeek, type CalendarDate } from '@internationalized/date'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/utils'

export interface CalendarMark {
  /** solid colour for the first/last day pill */
  color: string
  /** text colour on the solid pill */
  fg: string
  /** soft band colour for the days in between */
  soft: string
  isStart: boolean
  isEnd: boolean
}

export interface DateCalendarProps<T extends DateValue>
  extends Omit<AriaCalendarProps<T>, 'className' | 'children' | 'visibleDuration'> {
  /** Mark today with a dot. Default true. */
  showToday?: boolean
  /** Paint a day as part of an event band. */
  getMark?: (date: CalendarDate) => CalendarMark | null
  className?: string
}

export function DateCalendar<T extends DateValue>({ showToday = true, getMark, className, ...props }: DateCalendarProps<T>) {
  return (
    <AriaCalendar {...props} className={cn('inline-flex outline-none', className)}>
      <MonthPanel showToday={showToday} getMark={getMark} />
    </AriaCalendar>
  )
}

/* gap between cells, in px — the band bridges half of it toward each neighbour */
const GAP = 6

function DayCell(props: CalendarCellRenderProps & { showToday: boolean; mark: CalendarMark | null }) {
  const { locale } = useLocale()
  const { date, formattedDate, isSelected, isHovered, isFocusVisible, isDisabled, isUnavailable, isToday, isOutsideMonth, showToday, mark } = props

  if (isOutsideMonth) return <div className="size-10 sm:size-11" />

  const isWeekStart = isSameDay(date, startOfWeek(date, locale))
  const isWeekEnd = isSameDay(date, endOfWeek(date, locale))
  const isEdge = !!mark && (mark.isStart || mark.isEnd)
  const extendStart = !!mark && !mark.isStart && !isWeekStart
  const extendEnd = !!mark && !mark.isEnd && !isWeekEnd

  return (
    <div className="relative size-10 sm:size-11">
      {/* event band (BoardUI range-band geometry) */}
      {mark && !(mark.isStart && mark.isEnd) && (
        <span
          aria-hidden
          className={cn(
            'absolute inset-y-0.5',
            !mark.isStart && isWeekStart && 'rounded-s-full',
            !mark.isEnd && isWeekEnd && 'rounded-e-full',
          )}
          style={{
            background: mark.soft,
            insetInlineStart: mark.isStart ? '50%' : extendStart ? -GAP / 2 : 0,
            insetInlineEnd: mark.isEnd ? '50%' : extendEnd ? -GAP / 2 : 0,
          }}
        />
      )}
      <div
        className={cn(
          'relative flex size-full items-center justify-center rounded-full outline-none transition-[background-color,box-shadow,transform] duration-150',
          !mark && isHovered && 'bg-sun/40',
          mark && 'cursor-pointer',
          mark && isHovered && 'scale-110',
          isSelected && 'shadow-[0_0_0_2.5px_var(--color-ink)]',
          isFocusVisible && 'ring-3 ring-violet ring-offset-2',
        )}
        style={isEdge ? { background: mark!.color, color: mark!.fg, boxShadow: isSelected ? undefined : '0 0 0 2px var(--color-ink)' } : undefined}
      >
        <span
          className={cn(
            'relative text-[15px] tabular-nums',
            isEdge ? 'font-extrabold' : mark ? 'font-bold text-ink' : 'font-medium text-ink',
            (isDisabled || isUnavailable) && 'text-ink/35',
          )}
        >
          {formattedDate}
        </span>
        {showToday && isToday ? (
          <span aria-hidden className={cn('absolute bottom-1 left-1/2 size-1.5 -translate-x-1/2 rounded-full', isEdge ? 'bg-paper' : 'bg-pink')} />
        ) : null}
      </div>
    </div>
  )
}

function MonthPanel({ showToday, getMark }: { showToday: boolean; getMark?: (date: CalendarDate) => CalendarMark | null }) {
  const { locale } = useLocale()
  const state = useContext(CalendarStateContext)
  const panelDate = state ? state.visibleRange.start : null
  const title = panelDate
    ? new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(panelDate.toDate(getLocalTimeZone()))
    : ''
  // Two-letter weekdays only work in Latin scripts; others take narrow names.
  const latinWeekdays = /^\p{Script=Latin}/u.test(new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2024, 0, 7)))
  const nav = 'btn-pop shadow-pop-sm size-10 shrink-0 bg-paper text-ink disabled:opacity-40'

  return (
    <div className="card-pop w-[min(100%,372px)] shrink-0 bg-paper p-3.5 sm:w-[408px] sm:p-5">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <RACButton slot="previous" className={nav}>
            <ChevronLeft className="size-5 rtl:rotate-180" strokeWidth={2.6} />
          </RACButton>
          <span className="flex-1 text-center font-display text-xl font-extrabold tracking-tight rtl:tracking-normal" aria-live="polite">
            {title}
          </span>
          <RACButton slot="next" className={nav}>
            <ChevronRight className="size-5 rtl:rotate-180" strokeWidth={2.6} />
          </RACButton>
        </div>
        <CalendarGrid
          weekdayStyle={latinWeekdays ? 'short' : 'narrow'}
          className="-m-1.5 self-center border-separate outline-none"
          style={{ borderSpacing: `${GAP}px ${GAP + 2}px` }}
        >
          <CalendarGridHeader>
            {(day) => (
              <CalendarHeaderCell className="pb-0 text-center text-[12px] font-bold tracking-wide text-ink-soft uppercase rtl:tracking-normal">
                {latinWeekdays ? day.slice(0, 2) : day}
              </CalendarHeaderCell>
            )}
          </CalendarGridHeader>
          <CalendarGridBody>
            {(date) => (
              <CalendarCell date={date} className="p-0 outline-none">
                {(cellProps) => <DayCell {...cellProps} showToday={showToday} mark={getMark?.(date) ?? null} />}
              </CalendarCell>
            )}
          </CalendarGridBody>
        </CalendarGrid>
      </div>
    </div>
  )
}
