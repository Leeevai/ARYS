import { Drawer } from 'vaul'
import { toast } from 'sonner'
import { CalendarPlus, Clock, MapPin, Navigation, Share2, Store, X, CalendarDays, Sparkles } from 'lucide-react'
import { useEffect } from 'react'
import { useEvents } from '../lib/events-store'
import { SEASON_THEME } from '../data/seasons'
import { useAppState } from '../lib/app-state'
import { useI18n } from '../lib/i18n'
import { useMediaQuery } from '../lib/hooks'
import { cn, downloadIcs, formatDateRange, googleCalendarUrl, mapsUrl, scrollToId, shareOrCopy, whatsappUrl } from '../lib/utils'
import { SceneChristmas, SceneRamadan, SceneSpring, SceneSummer } from '../art/Stickers'
import { BrandIcon } from './BrandIcon'
import { StatusBadge } from './StatusBadge'

const SCENES = { christmas: SceneChristmas, ramadan: SceneRamadan, spring: SceneSpring, summer: SceneSummer }

type LenisWindow = Window & { __lenis?: { stop: () => void; start: () => void } }

export function EventDrawer() {
  const { eventSlug, closeEvent, setTentEvent } = useAppState()
  const { t, p, pl, lang, dir } = useI18n()
  const desktop = useMediaQuery('(min-width: 768px)')
  const ev = useEvents().bySlug(eventSlug)
  const open = !!ev

  useEffect(() => {
    const l = (window as LenisWindow).__lenis
    if (!l) return
    if (open) l.stop()
    else l.start()
  }, [open])

  const theme = ev ? SEASON_THEME[ev.season] : SEASON_THEME.christmas
  const Scene = ev ? SCENES[ev.season] : SceneChristmas

  const calData = ev && {
    slug: ev.slug,
    title: p(ev.title),
    start: ev.start,
    end: ev.end,
    location: `${p(ev.venue)}, ${p(ev.city)}`,
    description: `${p(ev.tagline)}\n${p(ev.hours)}`,
  }

  const onShare = async () => {
    if (!ev) return
    const url = `${window.location.origin}${window.location.pathname}#event=${ev.slug}`
    const r = await shareOrCopy({ title: p(ev.title), text: `${t.drawer.shareText} ${p(ev.title)} 🎉`, url })
    if (r === 'copied') toast.success(t.drawer.copied)
  }

  return (
    <Drawer.Root
      open={open}
      onOpenChange={(o) => !o && closeEvent()}
      direction={desktop ? (dir === 'rtl' ? 'left' : 'right') : 'bottom'}
      shouldScaleBackground={false}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-[60] bg-ink/50 backdrop-blur-[2px]" />
        <Drawer.Content
          dir={dir}
          aria-describedby={undefined}
          className={cn(
            'pop-border fixed z-[70] flex flex-col overflow-hidden bg-paper outline-none',
            desktop
              ? 'inset-y-3 w-[min(520px,calc(100vw-24px))] rounded-[2rem] ltr:right-3 rtl:left-3'
              : 'inset-x-0 bottom-0 max-h-[92svh] rounded-t-[2rem] border-b-0',
          )}
        >
          {ev && calData && (
            <>
              {!desktop && <div className="absolute top-2.5 left-1/2 z-10 h-1.5 w-12 -translate-x-1/2 rounded-full bg-ink/30" />}
              <div data-lenis-prevent className="no-scrollbar flex-1 overflow-y-auto overscroll-contain">
                {/* header band */}
                <div className="relative overflow-hidden border-b-[2.5px] border-ink px-5 pt-8 pb-5" style={{ background: theme.bg, color: ev.cover ? '#fff' : theme.fg }}>
                  {ev.cover ? (
                    <>
                      <img src={ev.cover.url} alt={ev.cover.alt || ''} className="absolute inset-0 size-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/10" />
                    </>
                  ) : (
                    <>
                      <div className="dot-grid absolute inset-0 opacity-30" style={{ ['--dot' as string]: theme.fg }} />
                      <div className="pointer-events-none absolute -bottom-6 w-44 opacity-95 ltr:-right-4 rtl:-left-4 sm:w-52">
                        <Scene />
                      </div>
                    </>
                  )}
                  <Drawer.Close
                    className="btn-pop shadow-pop-sm absolute top-4 size-10 bg-paper text-ink ltr:right-4 rtl:left-4"
                    aria-label={t.drawer.close}
                  >
                    <X className="size-5" />
                  </Drawer.Close>
                  <div className={cn('relative', ev.cover ? 'max-w-full pt-24' : 'max-w-[68%]')}>
                    <StatusBadge event={ev} className="mb-3" />
                    <Drawer.Title className="font-display text-[2rem] leading-[1] font-extrabold tracking-tight rtl:leading-[1.2] rtl:tracking-normal">
                      {p(ev.title)}
                    </Drawer.Title>
                    <p className="mt-3 text-[15px] leading-snug opacity-90">{p(ev.tagline)}</p>
                  </div>
                </div>

                <div className="min-w-0 space-y-5 p-5">
                  {/* facts */}
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
                    <Fact icon={CalendarDays} label={t.drawer.when} value={formatDateRange(ev.start, ev.end, lang)} />
                    <Fact icon={Clock} label={t.drawer.hours} value={p(ev.hours)} />
                    <a href={mapsUrl(ev.mapsQuery)} target="_blank" rel="noreferrer" className="block">
                      <Fact icon={MapPin} label={t.drawer.where} value={`${p(ev.venue)} · ${p(ev.city)}`} action={<Navigation className="size-4" />} />
                    </a>
                  </div>

                  {/* highlights */}
                  <div>
                    <h3 className="mb-3 flex items-center gap-2 text-lg font-extrabold">
                      <Sparkles className="size-5 text-pink" /> {t.drawer.highlights}
                    </h3>
                    <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                      {pl(ev.highlights).map((h, i) => (
                        <li key={i} className="flex items-start gap-3 rounded-2xl bg-cream px-3.5 py-2.5 text-[15px] font-medium">
                          <span
                            className="mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-ink"
                            style={{ background: ['#ff3c8e', '#ffc83d', '#1fd1a1', '#47b8ff', '#7c4dff'][i % 5] }}
                          />
                          {h}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* photos */}
                  {ev.images && ev.images.length > 1 && (
                    <div>
                      <h3 className="mb-3 text-lg font-extrabold">{t.drawer.photos}</h3>
                      <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-5 pb-1">
                        {ev.images.map((img) => (
                          <a key={img.id} href={img.url} target="_blank" rel="noreferrer" className="pop-border block h-36 shrink-0 snap-start overflow-hidden rounded-2xl bg-cream">
                            <img src={img.url} alt={img.alt || p(ev.title)} loading="lazy" className="h-full w-auto object-cover" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* calendar */}
                  <div>
                    <h3 className="mb-3 flex items-center gap-2 text-lg font-extrabold">
                      <CalendarPlus className="size-5 text-violet" /> {t.drawer.addCalendar}
                    </h3>
                    <div className="grid grid-cols-2 gap-2.5">
                      <a href={googleCalendarUrl(calData)} target="_blank" rel="noreferrer" className="btn-pop shadow-pop-sm h-12 bg-paper px-3 text-sm">
                        {t.drawer.google}
                      </a>
                      <button onClick={() => downloadIcs(calData)} className="btn-pop shadow-pop-sm h-12 bg-paper px-3 text-sm">
                        {t.drawer.apple}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* sticky actions */}
              <div className="pb-safe grid grid-cols-[auto_auto_1fr] gap-2.5 border-t-[2.5px] border-ink bg-paper p-3.5">
                <button onClick={onShare} className="btn-pop shadow-pop-sm size-12 bg-sun" aria-label={t.drawer.share}>
                  <Share2 className="size-5" />
                </button>
                <a
                  href={whatsappUrl(t.drawer.remindMsg(p(ev.title)))}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-pop shadow-pop-sm size-12 bg-mint"
                  aria-label={t.drawer.remind}
                >
                  <BrandIcon name="whatsapp" className="size-5" />
                </a>
                <button
                  onClick={() => {
                    setTentEvent(ev.slug)
                    closeEvent()
                    setTimeout(() => scrollToId('tents'), 350)
                  }}
                  className="btn-pop h-12 bg-pink px-4 text-white"
                >
                  <Store className="size-5" /> {t.drawer.bookTent}
                </button>
              </div>
            </>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

function Fact({
  icon: Icon,
  label,
  value,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
  action?: React.ReactNode
}) {
  return (
    <div className="pop-border flex items-center gap-3 rounded-2xl bg-paper px-3.5 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-lilac/60">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold tracking-wide text-ink-soft uppercase rtl:tracking-normal">{label}</div>
        <div className="truncate text-[15px] font-semibold">{value}</div>
      </div>
      {action && <span className="grid size-9 place-items-center rounded-full bg-sun">{action}</span>}
    </div>
  )
}
