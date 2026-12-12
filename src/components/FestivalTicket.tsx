/**
 * The festival "ticket" card and the banner at the top of the details drawer.
 * Pure display components (strings come in as props), so the admin theme
 * preview renders exactly what visitors see.
 */
import type { ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Clock, MapPin } from 'lucide-react'
import type { FestivalTheme } from '../data/themes'
import { cn, dayAndMonth, type Lang } from '../lib/utils'
import { ArtIcon, ThemeBand } from './FestivalArt'

export function FestivalTicket({
  theme,
  title,
  place,
  hours,
  start,
  end,
  lang,
  badges,
  chips,
  onClick,
  as = 'button',
}: {
  theme: FestivalTheme
  title: string
  place: string
  hours: string
  start: string
  end: string
  lang: Lang
  badges?: ReactNode
  chips?: ReactNode
  onClick?: () => void
  as?: 'button' | 'div'
}) {
  const s = dayAndMonth(start, lang)
  const e = dayAndMonth(end, lang)
  const multi = s.day !== e.day || s.month !== e.month
  const Arrow = lang === 'ar' ? ArrowLeft : ArrowRight
  const Root = as
  return (
    <Root
      onClick={onClick}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="group card-pop relative flex w-full items-stretch overflow-hidden bg-paper text-start text-ink transition-transform duration-300 ease-[var(--ease-bounce)] hover:-translate-y-1.5 hover:-rotate-[0.6deg] active:translate-y-0.5"
    >
      {/* stub */}
      <ThemeBand theme={theme} className="flex w-[5.6rem] shrink-0 flex-col items-center justify-center gap-0.5 px-2 py-4 sm:w-28">
        <span className="relative mb-1 grid size-10 place-items-center rounded-full bg-white/85 shadow-[0_2px_0_rgba(30,16,48,.25)] transition-transform duration-500 group-hover:rotate-[14deg]">
          <ArtIcon art={theme.art} className="size-7" />
        </span>
        <span className="relative font-display text-[2.1rem] leading-none font-extrabold">{s.day}</span>
        <span className="relative text-[13px] font-bold uppercase">{s.month}</span>
        {multi && (
          <span className="relative mt-1 rounded-full bg-black/20 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-white" dir="auto">
            → {e.day} {e.month}
          </span>
        )}
      </ThemeBand>
      {/* perforation */}
      <div className="relative w-0 border-s-[2.5px] border-dashed border-ink/70">
        <span className="absolute -top-3 left-1/2 size-5 -translate-x-1/2 rounded-full border-[2.5px] border-ink bg-cream" />
        <span className="absolute -bottom-3 left-1/2 size-5 -translate-x-1/2 rounded-full border-[2.5px] border-ink bg-cream" />
      </div>
      {/* body */}
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        {badges && <div className="flex flex-wrap items-center gap-1.5">{badges}</div>}
        <h3 className="font-display text-[1.3rem] leading-[1.08] font-extrabold tracking-tight rtl:leading-snug rtl:tracking-normal">{title}</h3>
        <div className="flex flex-col gap-1 text-[13.5px] text-ink-soft">
          {place && (
            <span className="flex items-center gap-1.5 truncate">
              <MapPin className="size-3.5 shrink-0" /> <span className="truncate">{place}</span>
            </span>
          )}
          {hours && (
            <span className="flex items-center gap-1.5 truncate">
              <Clock className="size-3.5 shrink-0" /> <span className="truncate">{hours}</span>
            </span>
          )}
        </div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <div className="flex min-w-0 flex-wrap gap-1.5">{chips}</div>
          <span className="grid size-9 shrink-0 place-items-center rounded-full border-[2.5px] border-ink transition-transform group-hover:scale-110" style={{ background: theme.accent }}>
            <Arrow className="size-4" strokeWidth={2.6} />
          </span>
        </div>
      </div>
    </Root>
  )
}

/** Drawer banner: a cover photo when there is one, otherwise the theme's gradient and artwork. */
export function FestivalHeader({
  theme,
  cover,
  badge,
  title,
  tagline,
  action,
  titleAs,
}: {
  theme: FestivalTheme
  cover?: { url: string; alt?: string } | null
  badge?: ReactNode
  title: ReactNode
  tagline?: string
  action?: ReactNode
  titleAs?: (p: { className: string; children: ReactNode }) => ReactNode
}) {
  const titleCls = 'font-display text-[2rem] leading-[1] font-extrabold tracking-tight rtl:leading-[1.2] rtl:tracking-normal'
  return (
    <ThemeBand theme={theme} scene={!cover} className="border-b-[2.5px] border-ink px-5 pt-8 pb-5" style={cover ? { color: '#fff' } : undefined}>
      {cover && (
        <>
          <img src={cover.url} alt={cover.alt || ''} className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/10" />
        </>
      )}
      {action}
      <div className={cn('relative', cover ? 'max-w-full pt-24' : 'max-w-[68%]')}>
        {badge && <div className="mb-3">{badge}</div>}
        {titleAs ? titleAs({ className: titleCls, children: title }) : <h2 className={titleCls}>{title}</h2>}
        {tagline && <p className="mt-3 text-[15px] leading-snug opacity-90">{tagline}</p>}
      </div>
    </ThemeBand>
  )
}
