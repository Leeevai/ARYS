import { Drawer } from 'vaul'
import { toast } from 'sonner'
import { CalendarClock, CalendarPlus, Clock, ExternalLink, ListChecks, MapPin, Navigation, Share2, Sparkles, Store, Ticket, X, CalendarDays } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useEvents } from '../lib/events-store'
import { themeOf } from '../data/themes'
import { useAppState } from '../lib/app-state'
import { useI18n } from '../lib/i18n'
import { useMediaQuery } from '../lib/hooks'
import { cn, downloadIcs, formatDateRange, formatMoney, googleCalendarUrl, mapsUrl, scrollToId, shareOrCopy, whatsappUrl } from '../lib/utils'
import { requestsOpen } from '../lib/festival'
import { Tent } from '../art/Stickers'
import { BrandIcon } from './BrandIcon'
import { StatusBadge } from './StatusBadge'
import { FestivalHeader } from './FestivalTicket'
import { AMENITY_ICONS } from './amenityIcons'

type LenisWindow = Window & { __lenis?: { stop: () => void; start: () => void } }

function H3({ icon, children, color }: { icon: ReactNode; children: ReactNode; color?: string }) {
  return (
    <h3 className="mb-3 flex items-center gap-2 text-lg font-extrabold">
      <span style={color ? { color } : undefined} className="flex">
        {icon}
      </span>
      {children}
    </h3>
  )
}

export function EventDrawer() {
  const { eventSlug, closeEvent, setTentEvent } = useAppState()
  const { t, p, pl, lang, dir } = useI18n()
  const desktop = useMediaQuery('(min-width: 768px)')
  const { bySlug, pricing } = useEvents()
  const ev = bySlug(eventSlug)
  const open = !!ev

  useEffect(() => {
    const l = (window as LenisWindow).__lenis
    if (!l) return
    if (open) l.stop()
    else l.start()
  }, [open])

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

  const theme = ev ? themeOf(ev) : null
  const canBook = ev ? requestsOpen(ev) : false
  const entry = ev?.entry ? p(ev.entry) : ''
  const program = ev?.program?.filter((x) => p(x.title)) ?? []
  const vendorInfo = ev?.vendorInfo ? p(ev.vendorInfo) : ''
  const deadline = ev?.requestsCloseAt && canBook ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Beirut' }).format(new Date(ev.requestsCloseAt)) : null
  const price = (minor: number | null, unit: 'event' | 'day') =>
    minor === null ? t.money.onRequest : `${formatMoney(minor, pricing.currency, lang)}${unit === 'day' ? ` ${t.money.perDay}` : ''}`

  return (
    <Drawer.Root open={open} onOpenChange={(o) => !o && closeEvent()} direction={desktop ? (dir === 'rtl' ? 'left' : 'right') : 'bottom'} shouldScaleBackground={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-[60] bg-ink/50 backdrop-blur-[2px]" />
        <Drawer.Content
          dir={dir}
          aria-describedby={undefined}
          className={cn(
            'pop-border fixed z-[70] flex flex-col overflow-hidden bg-paper outline-none',
            desktop ? 'inset-y-3 w-[min(520px,calc(100vw-24px))] rounded-[2rem] ltr:right-3 rtl:left-3' : 'inset-x-0 bottom-0 max-h-[92svh] rounded-t-[2rem] border-b-0',
          )}
        >
          {ev && calData && theme && (
            <>
              {!desktop && <div className="absolute top-2.5 left-1/2 z-10 h-1.5 w-12 -translate-x-1/2 rounded-full bg-ink/30" />}
              <div data-lenis-prevent className="no-scrollbar flex-1 overflow-y-auto overscroll-contain">
                <FestivalHeader
                  theme={theme}
                  cover={ev.cover}
                  badge={<StatusBadge event={ev} />}
                  title={p(ev.title)}
                  tagline={p(ev.tagline)}
                  titleAs={(props) => <Drawer.Title className={props.className}>{props.children}</Drawer.Title>}
                  action={
                    <Drawer.Close className="btn-pop shadow-pop-sm absolute top-4 z-10 size-10 bg-paper text-ink ltr:right-4 rtl:left-4" aria-label={t.drawer.close}>
                      <X className="size-5" />
                    </Drawer.Close>
                  }
                />

                <div className="min-w-0 space-y-6 p-5">
                  {/* facts */}
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
                    <Fact icon={CalendarDays} label={t.drawer.when} value={formatDateRange(ev.start, ev.end, lang)} tint={theme.from} />
                    {p(ev.hours) && <Fact icon={Clock} label={t.drawer.hours} value={p(ev.hours)} tint={theme.from} />}
                    <a href={mapsUrl(ev.mapsQuery)} target="_blank" rel="noreferrer" className="block">
                      <Fact icon={MapPin} label={t.drawer.where} value={[p(ev.venue), p(ev.city)].filter(Boolean).join(' · ')} tint={theme.from} action={<Navigation className="size-4" />} accent={theme.accent} />
                    </a>
                    {entry && <Fact icon={Ticket} label={t.drawer.entry} value={entry} tint={theme.from} />}
                  </div>

                  {/* good to know */}
                  {ev.amenities && ev.amenities.length > 0 && (
                    <div>
                      <H3 icon={<ListChecks className="size-5" />} color={theme.from}>
                        {t.drawer.goodToKnow}
                      </H3>
                      <ul className="flex flex-wrap gap-2">
                        {ev.amenities.map((a) => {
                          const Icon = AMENITY_ICONS[a]
                          return (
                            <li key={a} className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink/80 bg-paper px-3 py-1.5 text-[13.5px] font-semibold">
                              {Icon && <Icon className="size-4" />} {t.amenities[a as keyof typeof t.amenities] ?? a}
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  )}

                  {/* highlights */}
                  {pl(ev.highlights).length > 0 && (
                    <div>
                      <H3 icon={<Sparkles className="size-5" />} color="#ff3c8e">
                        {t.drawer.highlights}
                      </H3>
                      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                        {pl(ev.highlights).map((h, i) => (
                          <li key={i} className="flex items-start gap-3 rounded-2xl bg-cream px-3.5 py-2.5 text-[15px] font-medium">
                            <span className="mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-ink" style={{ background: [theme.from, theme.accent, theme.to][i % 3] }} />
                            {h}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* program */}
                  {program.length > 0 && (
                    <div>
                      <H3 icon={<CalendarClock className="size-5" />} color={theme.from}>
                        {t.drawer.program}
                      </H3>
                      <ol className="relative space-y-2.5 ps-5 before:absolute before:inset-y-2 before:start-[7px] before:w-[2.5px] before:rounded-full before:bg-ink/15">
                        {program.map((it, i) => (
                          <li key={i} className="relative">
                            <span className="absolute top-3 -start-5 size-4 rounded-full border-[2.5px] border-ink" style={{ background: i % 2 ? theme.accent : theme.from }} />
                            <div className="rounded-2xl bg-cream px-3.5 py-2.5">
                              {p(it.when) && <div className="text-[12px] font-extrabold tracking-wide text-ink-soft uppercase rtl:tracking-normal">{p(it.when)}</div>}
                              <div className="text-[15px] font-semibold">{p(it.title)}</div>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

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

                  {/* vendors */}
                  {((ev.tents && ev.tents.length > 0) || vendorInfo) && (
                    <div className="rounded-[1.6rem] border-[2.5px] border-ink bg-cream p-4">
                      <H3 icon={<Store className="size-5" />}>{t.drawer.vendors}</H3>
                      <p className={cn('mb-3 inline-flex rounded-full px-2.5 py-1 text-[12.5px] font-bold', canBook ? 'bg-mint/40 text-pine' : 'bg-ink/10 text-ink-soft')}>
                        {canBook ? (deadline ? t.drawer.deadline(deadline) : t.events.vendors.open) : t.drawer.requestsClosed}
                      </p>
                      {ev.tents && ev.tents.length > 0 && (
                        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                          {ev.tents.map((tt) => (
                            <li key={tt.key} className={cn('flex items-center gap-3 rounded-2xl bg-paper px-3 py-2.5', tt.soldOut && 'opacity-60')}>
                              <span className="w-9 shrink-0">
                                <Tent c={tt.color} className="block h-auto w-full" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[15px] font-extrabold">{p(tt.name)}</span>
                                <span className="block truncate text-[12.5px] text-ink-soft">
                                  {[tt.width && tt.depth ? t.money.size(String(tt.width), String(tt.depth)) : '', tt.soldOut ? t.money.soldOut : tt.left !== null ? t.money.left(tt.left) : ''].filter(Boolean).join(' · ')}
                                </span>
                              </span>
                              {ev.showPrices && <span className="shrink-0 text-end text-[13.5px] font-extrabold tabular-nums">{price(tt.price, tt.unit)}</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                      {ev.services && ev.services.length > 0 && (
                        <p className="mt-3 text-[13.5px] text-ink-soft">
                          <span className="font-bold text-ink">{t.tents.form.extras}: </span>
                          {ev.services.map((s) => (ev.showPrices && s.price !== null ? `${p(s.name)} (${price(s.price, s.unit)})` : p(s.name))).join(' · ')}
                        </p>
                      )}
                      {vendorInfo && (
                        <div className="mt-3 rounded-2xl bg-paper px-3.5 py-3">
                          <div className="mb-1 text-[12px] font-extrabold tracking-wide text-ink-soft uppercase rtl:tracking-normal">{t.drawer.vendorNotes}</div>
                          <p className="text-[14.5px] leading-relaxed whitespace-pre-line">{vendorInfo}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* more info + calendar */}
                  {ev.link && (
                    <a href={ev.link} target="_blank" rel="noreferrer noopener" className="btn-pop shadow-pop-sm h-12 w-full bg-paper px-4 text-[15px]">
                      <ExternalLink className="size-4" /> {t.drawer.moreInfo}
                    </a>
                  )}
                  <div>
                    <H3 icon={<CalendarPlus className="size-5" />} color="#7c4dff">
                      {t.drawer.addCalendar}
                    </H3>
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
                <button onClick={onShare} className="btn-pop shadow-pop-sm size-12" style={{ background: theme.accent }} aria-label={t.drawer.share}>
                  <Share2 className="size-5" />
                </button>
                <a href={whatsappUrl(t.drawer.remindMsg(p(ev.title)), ev.contactPhone)} target="_blank" rel="noreferrer" className="btn-pop shadow-pop-sm size-12 bg-mint" aria-label={t.drawer.remind}>
                  <BrandIcon name="whatsapp" className="size-5" />
                </a>
                {canBook ? (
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
                ) : (
                  <a href={whatsappUrl(t.drawer.tentMsg(p(ev.title)), ev.contactPhone)} target="_blank" rel="noreferrer" className="btn-pop h-12 bg-ink px-4 text-[15px] text-paper">
                    <BrandIcon name="whatsapp" className="size-5" /> {t.drawer.remind}
                  </a>
                )}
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
  tint,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
  action?: React.ReactNode
  tint: string
  accent?: string
}) {
  return (
    <div className="pop-border flex items-center gap-3 rounded-2xl bg-paper px-3.5 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: `${tint}22`, color: tint }}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold tracking-wide text-ink-soft uppercase rtl:tracking-normal">{label}</div>
        <div className="truncate text-[15px] font-semibold">{value}</div>
      </div>
      {action && (
        <span className="grid size-9 place-items-center rounded-full border-2 border-ink" style={{ background: accent ?? '#ffc83d' }}>
          {action}
        </span>
      )}
    </div>
  )
}
