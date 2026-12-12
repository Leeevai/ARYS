import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Check, Loader2, PartyPopper, RotateCcw, Send } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { useAppState } from '../lib/app-state'
import { SectionHeading } from '../components/ui'
import { Tent } from '../art/Stickers'
import { useEvents } from '../lib/events-store'
import { cn, formatMoney, whatsappUrl } from '../lib/utils'
import { isUnreachable, postJson } from '../lib/api'
import { BrandIcon } from '../components/BrandIcon'
import { CATEGORY_IDS } from '../data/options'
import type { FestivalEvent, TentOffer } from '../data/events'
import { estimate, requestsOpen, servicesFor, vendorState } from '../lib/festival'
import { burstFromElement } from '../lib/hooks'
import { PhoneInput } from '../components/PhoneInput'
import { checkPhone } from '../lib/phone'

const TENT_COLORS = [
  ['#ff3c8e', '#fff'],
  ['#ffc83d', '#fff'],
  ['#1fd1a1', '#fff'],
  ['#7c4dff', '#fff'],
  ['#ff7a1a', '#fff'],
  ['#47b8ff', '#fff'],
  ['#e8344e', '#fff'],
]

function TentRow() {
  return (
    <div className="pointer-events-none flex items-end justify-center gap-0 overflow-hidden" aria-hidden>
      {TENT_COLORS.concat(TENT_COLORS).map(([c, c2], i) => (
        <motion.div
          key={i}
          className={cn('shrink-0', i % 3 === 1 ? 'w-24 sm:w-32' : 'w-20 sm:w-28')}
          initial={{ y: 60, opacity: 0 }}
          whileInView={{ y: 0, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ type: 'spring', stiffness: 180, damping: 14, delay: (i % 7) * 0.06 }}
        >
          <Tent c={c} c2={c2} className="block h-auto w-full" />
        </motion.div>
      ))}
    </div>
  )
}

function Field({ label, children, htmlFor }: { label: string; children: ReactNode; htmlFor: string }) {
  return (
    <label htmlFor={htmlFor} className="flex flex-col gap-1.5">
      <span className="text-[13px] font-bold text-ink-soft">{label}</span>
      {children}
    </label>
  )
}

const inputCls =
  'h-12 w-full rounded-2xl border-[2.5px] border-ink bg-paper px-4 text-[16px] font-medium text-ink placeholder:text-ink/40 outline-none transition-shadow focus:shadow-[4px_4px_0_#7c4dff]'

/** Tent types for a festival; bundled (offline) festivals fall back to the classic four. */
function useTentOptions(ev: FestivalEvent | undefined): TentOffer[] {
  const { t } = useI18n()
  if (ev?.tents) return ev.tents
  return t.tents.types.map((ty, i) => ({
    key: ty.id,
    name: { en: ty.name, ar: ty.name },
    description: { en: ty.desc, ar: ty.desc },
    width: null,
    depth: null,
    color: TENT_COLORS[i][0],
    price: null,
    unit: 'event' as const,
    capacity: null,
    left: null,
    soldOut: false,
  }))
}

function Stepper({ value, max, onChange, label }: { value: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <span className="inline-flex items-center rounded-full border-2 border-ink bg-paper" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(Math.max(0, value - 1))} className="grid size-8 place-items-center rounded-full text-lg font-extrabold" aria-label="−">
        −
      </button>
      <span className="w-6 text-center font-display font-extrabold tabular-nums">{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} className="grid size-8 place-items-center rounded-full text-lg font-extrabold disabled:opacity-30" aria-label="+">
        +
      </button>
    </span>
  )
}

export function Tents() {
  const { t, p, lang } = useI18n()
  const { tentEvent, setTentEvent } = useAppState()
  const { upcoming: events, pricing, reload } = useEvents()
  const [tentKey, setTentKey] = useState<string>('')
  const [picked, setPicked] = useState<Record<string, number>>({})
  const [form, setForm] = useState({ name: '', brand: '', category: 0, phone: '', website: '', note: '' })
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState<{ quote: { total: number; partial: boolean; currency: string; days: number } | null } | null>(null)
  const [tried, setTried] = useState(false)
  const ids = useId()
  const eventSlug = tentEvent || events.find((e) => requestsOpen(e))?.slug || events[0]?.slug || ''
  const ev = events.find((e) => e.slug === eventSlug)
  const tents = useTentOptions(ev)
  const open = ev ? requestsOpen(ev) : false
  const tent = tents.find((x) => x.key === tentKey && !x.soldOut) ?? tents.find((x) => !x.soldOut)
  const extras = ev && tent ? servicesFor(ev, tent.key) : []
  const est = ev && tent ? estimate(ev, tent, picked) : null
  const showPrices = !!ev?.showPrices
  const money = (minor: number) => formatMoney(minor, pricing.currency, lang)
  const priceLabel = (minor: number | null, unit: 'event' | 'day') => (minor === null ? t.money.onRequest : `${money(minor)}${unit === 'day' ? ` ${t.money.perDay}` : ''}`)

  // a different festival or tent: drop extras that no longer apply
  useEffect(() => {
    setPicked((cur) => {
      const ok = Object.fromEntries(Object.entries(cur).filter(([k]) => extras.some((x) => x.key === k)))
      return Object.keys(ok).length === Object.keys(cur).length ? cur : ok
    })
  }, [eventSlug, tent?.key]) // eslint-disable-line react-hooks/exhaustive-deps

  const whatsappText = () => {
    const chosen = extras.filter((x) => picked[x.key]).map((x) => (picked[x.key] > 1 ? `${p(x.name)} ×${picked[x.key]}` : p(x.name)))
    return [
      t.tents.form.msg,
      '',
      `${t.tents.form.name}: ${form.name}`,
      form.brand && `${t.tents.form.brand}: ${form.brand}`,
      `${t.tents.form.category}: ${t.tents.form.categories[form.category]}`,
      ev && `${t.tents.form.event}: ${p(ev.title)}`,
      tent && `${t.tents.form.tent}: ${p(tent.name)}`,
      chosen.length > 0 && `${t.tents.form.extras}: ${chosen.join(', ')}`,
      form.note && `${t.tents.form.note} ${form.note}`,
      `${t.tents.form.phone}: ${form.phone}`,
    ]
      .filter(Boolean)
      .join('\n')
  }

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (sending || !tent) return
    const phone = checkPhone(form.phone)
    if (!form.name.trim() || !phone.ok) {
      setTried(true)
      toast.error(phone.ok || phone.empty ? t.tents.form.required : t.phone.invalid)
      return
    }
    const button = e.currentTarget.querySelector('button[type=submit]')
    setSending(true)
    const res = await postJson('/api/tent-requests', {
      name: form.name,
      phone: phone.e164,
      brand: form.brand,
      category: CATEGORY_IDS[form.category],
      eventSlug,
      tentType: tent.key,
      services: Object.entries(picked)
        .filter(([, q]) => q > 0)
        .map(([key, qty]) => ({ key, qty })),
      note: form.note,
      lang,
      website: form.website,
    })
    setSending(false)
    if (res.ok) {
      burstFromElement(button)
      setSent({ quote: (res.data.quote as NonNullable<typeof sent>['quote']) ?? null })
      reload()
      return
    }
    if (isUnreachable(res)) {
      // no backend reachable: fall back to WhatsApp so the request isn't lost
      toast(t.tents.form.offline)
      window.open(whatsappUrl(whatsappText(), ev?.contactPhone), '_blank', 'noopener')
      return
    }
    if (res.status === 409) {
      toast.error(res.error ?? t.tents.form.soldOut)
      reload()
      return
    }
    toast.error(res.status === 429 ? t.tents.form.tooMany : res.error || t.tents.form.required)
  }
  const selectCls = cn(inputCls, 'appearance-none truncate bg-[length:18px] bg-no-repeat pe-10 ltr:bg-[right_14px_center] rtl:bg-[left_14px_center]')

  return (
    <section id="tents" className="relative overflow-hidden bg-ink pt-20 text-paper sm:pt-28">
      <div className="pointer-events-none absolute inset-0 opacity-[0.5] [background:radial-gradient(60%_40%_at_20%_10%,rgba(255,60,142,.35),transparent),radial-gradient(50%_40%_at_90%_30%,rgba(124,77,255,.35),transparent),radial-gradient(60%_50%_at_50%_100%,rgba(31,209,161,.25),transparent)]" />
      <div className="relative mx-auto max-w-5xl px-4">
        <SectionHeading kicker={t.tents.kicker} title={t.tents.title} sub={t.tents.sub} kickerColor="bg-lime text-ink" light />

        {/* steps */}
        <ol className="mt-10 grid gap-3 sm:grid-cols-3 sm:gap-4">
          {t.tents.steps.map((s, i) => (
            <motion.li
              key={i}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1, duration: 0.6 }}
              className="flex items-start gap-3.5 rounded-[1.6rem] border-[2.5px] border-paper/20 bg-white/[0.06] p-4"
            >
              <span className={cn('grid size-11 shrink-0 place-items-center rounded-full border-[2.5px] border-paper font-display text-xl font-extrabold text-ink', ['bg-pink', 'bg-sun', 'bg-mint'][i])}>{i + 1}</span>
              <div>
                <div className="font-display text-lg font-extrabold">{s.title}</div>
                <div className="text-[14.5px] text-paper/70">{s.desc}</div>
              </div>
            </motion.li>
          ))}
        </ol>

        {/* form */}
        <AnimatePresence mode="wait" initial={false}>
          {sent ? (
            <motion.div
              key="sent"
              initial={{ opacity: 0, scale: 0.92, rotate: -2 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 220, damping: 18 }}
              className="card-pop mt-8 flex flex-col items-center bg-paper px-5 py-10 text-center text-ink shadow-[7px_7px_0_#1fd1a1] sm:py-14"
              role="status"
            >
              <span className="grid size-16 place-items-center rounded-full border-[2.5px] border-ink bg-mint">
                <PartyPopper className="size-8" />
              </span>
              <h3 className="mt-4 font-display text-3xl font-extrabold">{t.tents.form.successTitle}</h3>
              <p className="mt-2 max-w-md text-[15.5px] text-ink-soft">{t.tents.form.successText}</p>
              {sent.quote && (
                <div className="mt-5 rounded-2xl border-[2.5px] border-ink bg-cream px-5 py-3">
                  <div className="text-[12px] font-extrabold tracking-wide text-ink-soft uppercase rtl:tracking-normal">{t.tents.form.yourQuote}</div>
                  <div className="font-display text-3xl font-extrabold tabular-nums" dir="auto">
                    {formatMoney(sent.quote.total, sent.quote.currency, lang)}
                  </div>
                  <div className="text-[13px] text-ink-soft">
                    {t.tents.form.estimateDays(sent.quote.days)}
                    {sent.quote.partial && ` · ${t.tents.form.plusOnRequest}`}
                  </div>
                </div>
              )}
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <button
                  onClick={() => {
                    setForm({ name: '', brand: '', category: 0, phone: '', website: '', note: '' })
                    setPicked({})
                    setTried(false)
                    setSent(null)
                  }}
                  className="btn-pop h-12 bg-sun px-5 text-[15px]"
                >
                  <RotateCcw className="size-4" /> {t.tents.form.another}
                </button>
                <a href={whatsappUrl(whatsappText(), ev?.contactPhone)} target="_blank" rel="noreferrer" className="btn-pop shadow-pop-sm h-12 bg-paper px-5 text-[15px]">
                  <BrandIcon name="whatsapp" className="size-4" /> {t.tents.form.orWhatsapp}
                </a>
              </div>
            </motion.div>
          ) : (
            <motion.form
              key="form"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onSubmit={submit}
              className="card-pop mt-8 bg-paper p-4 text-ink shadow-[7px_7px_0_#ff3c8e] sm:p-7"
              noValidate
              aria-busy={sending}
            >
              {/* honeypot: hidden from people, bots tend to fill it */}
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-2xl font-extrabold sm:text-3xl">{t.tents.form.title}</h3>
                <span className="text-[13px] font-semibold text-ink-soft">{t.tents.rates}</span>
              </div>

              {/* 1. festival */}
              <div className="mt-5">
                <Field label={t.tents.form.event} htmlFor={`${ids}-event`}>
                  <select id={`${ids}-event`} className={selectCls} style={{ backgroundImage: CHEVRON }} value={eventSlug} onChange={(e) => setTentEvent(e.target.value)}>
                    {events.map((x) => (
                      <option key={x.slug} value={x.slug}>
                        {p(x.title)} — {t.events.vendors[vendorState(x)]}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              {!open ? (
                <div className="mt-5 flex flex-col items-start gap-3 rounded-2xl border-[2.5px] border-dashed border-ink/40 bg-cream p-5" role="status">
                  <p className="text-[16px] font-extrabold">{t.tents.form.closed}</p>
                  <p className="text-[14.5px] text-ink-soft">{t.tents.form.closedHint}</p>
                  <a href={whatsappUrl(ev ? t.drawer.tentMsg(p(ev.title)) : t.tents.form.msg, ev?.contactPhone)} target="_blank" rel="noreferrer" className="btn-pop h-12 bg-mint px-5 text-[15px]">
                    <BrandIcon name="whatsapp" className="size-5" /> {t.tents.form.orWhatsapp}
                  </a>
                </div>
              ) : (
                <>
                  {/* 2. tent type */}
                  <fieldset className="mt-5">
                    <legend className="mb-2 text-[13px] font-bold text-ink-soft">{t.tents.form.tent}</legend>
                    {tents.length === 0 ? (
                      <p className="rounded-2xl bg-cream p-4 text-[14.5px] font-semibold">{t.tents.form.noTents}</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                        {tents.map((ty) => {
                          const on = tent?.key === ty.key
                          return (
                            <button
                              type="button"
                              key={ty.key}
                              disabled={ty.soldOut}
                              onClick={() => setTentKey(ty.key)}
                              aria-pressed={on}
                              className={cn(
                                'relative flex flex-col items-start gap-1 rounded-2xl border-[2.5px] border-ink p-3 text-start transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50',
                                on ? '-translate-y-0.5 bg-sun shadow-[4px_4px_0_#1e1030]' : 'bg-cream hover:bg-sun/30',
                              )}
                            >
                              <span className="flex w-full items-center justify-between">
                                <span className="w-9">
                                  <Tent c={ty.color} className="block h-auto w-full" />
                                </span>
                                <span className={cn('grid size-6 place-items-center rounded-full border-2 border-ink transition-colors', on ? 'bg-ink text-sun' : 'bg-paper')}>{on && <Check className="size-3.5" strokeWidth={3.5} />}</span>
                              </span>
                              <span className="mt-1 text-[15px] leading-tight font-extrabold">{p(ty.name)}</span>
                              {ty.width && ty.depth ? (
                                <span className="text-xs font-bold text-pink" dir="auto">
                                  {t.money.size(String(ty.width), String(ty.depth))}
                                </span>
                              ) : null}
                              {p(ty.description) && <span className="text-[12.5px] leading-snug text-ink-soft">{p(ty.description)}</span>}
                              <span className="mt-auto flex w-full flex-wrap items-center justify-between gap-1 pt-1.5">
                                {showPrices && <span className="text-[13.5px] font-extrabold tabular-nums">{priceLabel(ty.price, ty.unit)}</span>}
                                {(ty.soldOut || ty.left !== null) && (
                                  <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', ty.soldOut ? 'bg-ink text-paper' : ty.left !== null && ty.left <= 3 ? 'bg-pink text-white' : 'bg-mint/40 text-pine')}>
                                    {ty.soldOut ? t.money.soldOut : t.money.left(ty.left ?? 0)}
                                  </span>
                                )}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </fieldset>

                  {/* 3. extras */}
                  {extras.length > 0 && (
                    <fieldset className="mt-5">
                      <legend className="mb-1 text-[13px] font-bold text-ink-soft">{t.tents.form.extras}</legend>
                      <p className="mb-2 text-[12.5px] text-ink-soft">{t.tents.form.extrasHint}</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {extras.map((x) => {
                          const qty = picked[x.key] ?? 0
                          const on = qty > 0
                          const set = (v: number) => setPicked((cur) => ({ ...cur, [x.key]: v }))
                          return (
                            <div key={x.key} className={cn('flex items-center gap-3 rounded-2xl border-[2.5px] border-ink p-3 transition-colors', on ? 'bg-lemon' : 'bg-cream')}>
                              {x.maxQty > 1 ? (
                                <Stepper value={qty} max={x.maxQty} onChange={set} label={`${t.tents.form.qty}: ${p(x.name)}`} />
                              ) : (
                                <button type="button" role="checkbox" aria-checked={on} aria-label={p(x.name)} onClick={() => set(on ? 0 : 1)} className={cn('grid size-7 shrink-0 place-items-center rounded-lg border-[2.5px] border-ink transition-colors', on ? 'bg-ink text-sun' : 'bg-paper')}>
                                  {on && <Check className="size-4" strokeWidth={3.5} />}
                                </button>
                              )}
                              <button type="button" onClick={() => set(on ? 0 : 1)} className="min-w-0 flex-1 text-start">
                                <span className="block text-[15px] leading-tight font-extrabold">{p(x.name)}</span>
                                {p(x.description) && <span className="block text-[12.5px] leading-snug text-ink-soft">{p(x.description)}</span>}
                              </button>
                              {showPrices && <span className="shrink-0 text-[13px] font-extrabold tabular-nums">{priceLabel(x.price, x.unit)}</span>}
                            </div>
                          )
                        })}
                      </div>
                    </fieldset>
                  )}

                  {/* 4. about you */}
                  <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
                    <Field label={t.tents.form.name} htmlFor={`${ids}-name`}>
                      <input id={`${ids}-name`} className={inputCls} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                    </Field>
                    <Field label={t.tents.form.phone} htmlFor={`${ids}-phone`}>
                      <PhoneInput id={`${ids}-phone`} className={inputCls} placeholder="03 123 456" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} showError={tried} required />
                    </Field>
                    <Field label={t.tents.form.brand} htmlFor={`${ids}-brand`}>
                      <input id={`${ids}-brand`} className={inputCls} autoComplete="organization" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
                    </Field>
                    <Field label={t.tents.form.category} htmlFor={`${ids}-cat`}>
                      <select id={`${ids}-cat`} className={selectCls} style={{ backgroundImage: CHEVRON }} value={form.category} onChange={(e) => setForm({ ...form, category: Number(e.target.value) })}>
                        {t.tents.form.categories.map((c, i) => (
                          <option key={c} value={i}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <div className="sm:col-span-2">
                      <Field label={t.tents.form.note} htmlFor={`${ids}-note`}>
                        <textarea id={`${ids}-note`} rows={3} maxLength={600} className={cn(inputCls, 'h-auto py-3 leading-snug')} placeholder={t.tents.form.notePlaceholder} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
                      </Field>
                    </div>
                  </div>

                  {/* 5. estimate */}
                  {est && est.total > 0 && (
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl border-[2.5px] border-ink bg-lilac/40 px-4 py-3" aria-live="polite">
                      <div>
                        <div className="text-[12px] font-extrabold tracking-wide text-ink-soft uppercase rtl:tracking-normal">{t.tents.form.estimate}</div>
                        <div className="text-[12.5px] text-ink-soft">
                          {t.tents.form.estimateDays(est.days)}
                          {est.partial && ` · ${t.tents.form.plusOnRequest}`}
                        </div>
                      </div>
                      <div className="font-display text-3xl font-extrabold tabular-nums" dir="auto">
                        {money(est.total)}
                      </div>
                      <p className="w-full text-[12px] text-ink-soft">{t.tents.form.estimateNote}</p>
                    </div>
                  )}

                  <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <button type="submit" disabled={sending || !tent} className="btn-pop h-14 bg-pink px-6 text-[1.05rem] text-white disabled:opacity-60 sm:flex-1">
                      {sending ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5 rtl:-scale-x-100" />}
                      {sending ? t.tents.form.sending : t.tents.form.send}
                    </button>
                    <a href={whatsappUrl(whatsappText(), ev?.contactPhone)} target="_blank" rel="noreferrer" className="btn-pop shadow-pop-sm h-14 bg-paper px-6 text-[15px]">
                      <BrandIcon name="whatsapp" className="size-5" /> {t.tents.form.orWhatsapp}
                    </a>
                  </div>
                </>
              )}
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      <div className="relative mt-14">
        <TentRow />
        <div className="h-4 border-t-[2.5px] border-paper/30 bg-ink" />
      </div>
    </section>
  )
}

const CHEVRON = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%231e1030' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'><path d='M6 9l6 6 6-6'/></svg>")`
