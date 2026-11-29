import { motion } from 'motion/react'
import { useId, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Check, Mail, Send } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { useAppState } from '../lib/app-state'
import { SectionHeading } from '../components/ui'
import { Tent } from '../art/Stickers'
import { upcomingEvents } from '../data/events'
import { cn, mailtoUrl, whatsappUrl } from '../lib/utils'
import { burstFromElement } from '../lib/hooks'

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

export function Tents() {
  const { t, p } = useI18n()
  const { tentEvent, setTentEvent } = useAppState()
  const events = upcomingEvents()
  const [tent, setTent] = useState('classic')
  const [form, setForm] = useState({ name: '', brand: '', category: 0, phone: '' })
  const ids = useId()
  const eventSlug = tentEvent || events.find((e) => e.vendors === 'open')?.slug || events[0]?.slug || ''

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!form.name.trim() || !form.phone.trim()) {
      toast.error(t.tents.form.required)
      return
    }
    const ev = events.find((x) => x.slug === eventSlug)
    const tentName = t.tents.types.find((x) => x.id === tent)?.name ?? tent
    const lines = [
      t.tents.form.msg,
      '',
      `${t.tents.form.name}: ${form.name}`,
      form.brand && `${t.tents.form.brand}: ${form.brand}`,
      `${t.tents.form.category}: ${t.tents.form.categories[form.category]}`,
      ev && `${t.tents.form.event}: ${p(ev.title)}`,
      `${t.tents.form.tent}: ${tentName}`,
      `${t.tents.form.phone}: ${form.phone}`,
    ].filter(Boolean)
    burstFromElement(e.currentTarget.querySelector('button[type=submit]'))
    toast.success(t.tents.form.sent)
    window.open(whatsappUrl(lines.join('\n')), '_blank', 'noopener')
  }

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
              <span className={cn('grid size-11 shrink-0 place-items-center rounded-full border-[2.5px] border-paper font-display text-xl font-extrabold text-ink', ['bg-pink', 'bg-sun', 'bg-mint'][i])}>
                {i + 1}
              </span>
              <div>
                <div className="font-display text-lg font-extrabold">{s.title}</div>
                <div className="text-[14.5px] text-paper/70">{s.desc}</div>
              </div>
            </motion.li>
          ))}
        </ol>

        {/* form */}
        <form onSubmit={submit} className="card-pop mt-8 bg-paper p-4 text-ink shadow-[7px_7px_0_#ff3c8e] sm:p-7" noValidate>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-2xl font-extrabold sm:text-3xl">{t.tents.form.title}</h3>
            <span className="text-[13px] font-semibold text-ink-soft">{t.tents.rates}</span>
          </div>

          {/* tent picker */}
          <fieldset className="mt-5">
            <legend className="mb-2 text-[13px] font-bold text-ink-soft">{t.tents.form.tent}</legend>
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {t.tents.types.map((ty, i) => {
                const on = tent === ty.id
                return (
                  <button
                    type="button"
                    key={ty.id}
                    onClick={() => setTent(ty.id)}
                    aria-pressed={on}
                    className={cn(
                      'relative flex flex-col items-start gap-1 rounded-2xl border-[2.5px] border-ink p-3 text-start transition-all duration-200',
                      on ? 'bg-sun shadow-[4px_4px_0_#1e1030] -translate-y-0.5' : 'bg-cream hover:bg-sun/30',
                    )}
                  >
                    <span className="flex w-full items-center justify-between">
                      <span className="w-9">
                        <Tent c={TENT_COLORS[i][0]} className="block h-auto w-full" />
                      </span>
                      <span className={cn('grid size-6 place-items-center rounded-full border-2 border-ink transition-colors', on ? 'bg-ink text-sun' : 'bg-paper')}>
                        {on && <Check className="size-3.5" strokeWidth={3.5} />}
                      </span>
                    </span>
                    <span className="mt-1 text-[15px] leading-tight font-extrabold">{ty.name}</span>
                    <span className="text-xs font-bold text-pink" dir="ltr">
                      {ty.size}
                    </span>
                    <span className="text-[12.5px] leading-snug text-ink-soft">{ty.desc}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
            <Field label={t.tents.form.name} htmlFor={`${ids}-name`}>
              <input id={`${ids}-name`} className={inputCls} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </Field>
            <Field label={t.tents.form.phone} htmlFor={`${ids}-phone`}>
              <input
                id={`${ids}-phone`}
                className={inputCls}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+961"
                dir="ltr"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                required
              />
            </Field>
            <Field label={t.tents.form.brand} htmlFor={`${ids}-brand`}>
              <input id={`${ids}-brand`} className={inputCls} autoComplete="organization" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
            </Field>
            <Field label={t.tents.form.category} htmlFor={`${ids}-cat`}>
              <select id={`${ids}-cat`} className={cn(inputCls, 'appearance-none truncate bg-[length:18px] bg-no-repeat pe-10 ltr:bg-[right_14px_center] rtl:bg-[left_14px_center]')} style={{ backgroundImage: CHEVRON }} value={form.category} onChange={(e) => setForm({ ...form, category: Number(e.target.value) })}>
                {t.tents.form.categories.map((c, i) => (
                  <option key={c} value={i}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <Field label={t.tents.form.event} htmlFor={`${ids}-event`}>
                <select id={`${ids}-event`} className={cn(inputCls, 'appearance-none truncate bg-[length:18px] bg-no-repeat pe-10 ltr:bg-[right_14px_center] rtl:bg-[left_14px_center]')} style={{ backgroundImage: CHEVRON }} value={eventSlug} onChange={(e) => setTentEvent(e.target.value)}>
                  {events.map((ev) => (
                    <option key={ev.slug} value={ev.slug}>
                      {p(ev.title)} — {t.events.vendors[ev.vendors]}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button type="submit" className="btn-pop h-14 bg-pink px-6 text-[1.05rem] text-white sm:flex-1">
              <Send className="size-5 rtl:-scale-x-100" /> {t.tents.form.send}
            </button>
            <a href={mailtoUrl('Tent request — ARYS', `${t.tents.form.msg}\n\n${t.tents.form.name}: ${form.name}\n${t.tents.form.phone}: ${form.phone}`)} className="btn-pop shadow-pop-sm h-14 bg-paper px-6 text-[15px]">
              <Mail className="size-5" /> {t.tents.form.email}
            </a>
          </div>
        </form>
      </div>

      <div className="relative mt-14">
        <TentRow />
        <div className="h-4 border-t-[2.5px] border-paper/30 bg-ink" />
      </div>
    </section>
  )
}

const CHEVRON = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%231e1030' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'><path d='M6 9l6 6 6-6'/></svg>")`
