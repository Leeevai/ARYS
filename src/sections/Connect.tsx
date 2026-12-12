import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ArrowUpRight, Check, Mail, Heart, Loader2, RotateCcw } from 'lucide-react'
import * as Accordion from '@radix-ui/react-accordion'
import { Plus } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { SectionHeading } from '../components/ui'
import { BrandIcon, type Brand } from '../components/BrandIcon'
import { SITE } from '../data/site'
import { checkPhone } from '../lib/phone'
import { cn, mailtoUrl, whatsappUrl } from '../lib/utils'
import { burstFromElement } from '../lib/hooks'
import { Sparkle } from '../art/Stickers'
import { isUnreachable, postJson } from '../lib/api'
import { INTEREST_IDS } from '../data/options'

const SOCIALS: Array<{ id: Brand; name: string; cls: string; handle: string; url: string }> = [
  {
    id: 'instagram',
    name: 'Instagram',
    cls: 'text-white [background:radial-gradient(circle_at_30%_110%,#ffd23f_0%,#ff7a1a_25%,#ff3c8e_50%,#c13584_70%,#7c4dff_100%)]',
    ...SITE.socials.instagram,
  },
  { id: 'tiktok', name: 'TikTok', cls: 'bg-ink text-white', ...SITE.socials.tiktok },
  { id: 'facebook', name: 'Facebook', cls: 'bg-[#0866ff] text-white', ...SITE.socials.facebook },
  { id: 'youtube', name: 'YouTube', cls: 'bg-[#ff2a2a] text-white', ...SITE.socials.youtube },
]

const inputCls =
  'h-12 w-full rounded-2xl border-[2.5px] border-ink bg-paper px-4 text-[16px] font-medium outline-none placeholder:text-ink/40 focus:shadow-[4px_4px_0_#7c4dff]'

function JoinCard() {
  const { t, lang } = useI18n()
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [website, setWebsite] = useState('') // honeypot
  const [picked, setPicked] = useState<number[]>([])
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)
  const toggle = (i: number) => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (sending) return
    let c = contact.trim()
    const isEmail = c.includes('@')
    if (isEmail ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c) : !checkPhone(c).ok) {
      toast.error(c && !isEmail ? t.phone.invalid : t.connect.join.required)
      return
    }
    if (!name.trim()) {
      toast.error(t.connect.join.required)
      return
    }
    if (!isEmail) {
      const p = checkPhone(c)
      if (p.ok) c = p.e164
    }
    const button = e.currentTarget.querySelector('button[type=submit]')
    setSending(true)
    const res = await postJson('/api/signups', { name, contact: c, interests: picked.map((i) => INTEREST_IDS[i]), lang, website })
    setSending(false)
    if (res.ok) {
      burstFromElement(button)
      setDone(true)
      return
    }
    if (isUnreachable(res)) {
      toast(t.tents.form.offline)
      const labels = (picked.length ? picked : [0, 1]).map((i) => t.connect.join.options[i])
      window.open(whatsappUrl(t.connect.join.msg(name.trim(), labels.join(', '))), '_blank', 'noopener')
      return
    }
    toast.error(res.status === 429 ? t.tents.form.tooMany : t.connect.join.required)
  }

  return (
    <div className="card-pop relative overflow-hidden bg-lemon p-5 sm:p-7">
      <Sparkle className="absolute -top-2 w-14 ltr:-right-2 rtl:-left-2" c="#ff8fc2" />
      <AnimatePresence mode="wait" initial={false}>
        {done ? (
          <motion.div
            key="done"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 18 }}
            className="flex min-h-[320px] flex-col items-center justify-center text-center"
            role="status"
          >
            <span className="grid size-16 place-items-center rounded-full border-[2.5px] border-ink bg-pink text-white">
              <Heart className="size-8 fill-current" />
            </span>
            <h3 className="mt-4 font-display text-3xl font-extrabold">{t.connect.join.doneTitle}</h3>
            <p className="mt-2 max-w-sm text-[15.5px] text-ink-soft">{t.connect.join.doneText}</p>
            <button
              onClick={() => {
                setName('')
                setContact('')
                setPicked([])
                setDone(false)
              }}
              className="btn-pop shadow-pop-sm mt-5 h-11 bg-paper px-5 text-[14px]"
            >
              <RotateCcw className="size-4" /> {t.connect.join.again}
            </button>
          </motion.div>
        ) : (
          <motion.form key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onSubmit={submit} noValidate aria-busy={sending}>
            <div className="flex items-center gap-2">
              <Heart className="size-6 fill-pink text-ink" />
              <h3 className="font-display text-2xl font-extrabold sm:text-3xl">{t.connect.join.title}</h3>
            </div>
            <p className="mt-1.5 text-[15px] text-ink-soft">{t.connect.join.sub}</p>
            <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" value={website} onChange={(e) => setWebsite(e.target.value)} />
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              <input aria-label={t.connect.join.name} placeholder={t.connect.join.name} value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" required className={inputCls} />
              <input
                aria-label={t.connect.join.contact}
                placeholder={t.connect.join.contact}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                autoComplete="tel"
                dir="ltr"
                required
                className={cn(inputCls, 'rtl:text-right')}
              />
            </div>
            <div className="mt-4 text-[13px] font-bold text-ink-soft">{t.connect.join.interests}</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {t.connect.join.options.map((o, i) => {
                const on = picked.includes(i)
                return (
                  <button
                    type="button"
                    key={o}
                    onClick={() => toggle(i)}
                    aria-pressed={on}
                    className={cn(
                      'flex h-10 items-center gap-1.5 rounded-full border-[2.5px] border-ink px-3.5 text-[14px] font-bold transition-all',
                      on ? 'bg-ink text-lemon' : 'bg-paper',
                    )}
                  >
                    {on && <Check className="size-4" strokeWidth={3} />}
                    {o}
                  </button>
                )
              })}
            </div>
            <button type="submit" disabled={sending} className="btn-pop mt-5 h-13 w-full bg-pink py-3.5 text-[1.05rem] text-white disabled:opacity-80">
              {sending ? <Loader2 className="size-5 animate-spin" /> : <Heart className="size-5 fill-current" />}
              {sending ? t.connect.join.sending : t.connect.join.button}
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  )
}

export function Connect() {
  const { t } = useI18n()
  return (
    <section id="connect" className="relative px-4 pt-20 pb-10 sm:pt-28">
      <SectionHeading kicker={t.connect.kicker} title={t.connect.title} sub={t.connect.sub} kickerColor="bg-bubble" />
      <div className="mx-auto mt-10 grid max-w-5xl gap-5 lg:grid-cols-[1fr_1fr]">
        <ul className="grid grid-cols-2 gap-3.5">
          {SOCIALS.map((s, i) => (
            <motion.li
              key={s.id}
              initial={{ opacity: 0, y: 30, rotate: i % 2 ? 4 : -4 }}
              whileInView={{ opacity: 1, y: 0, rotate: 0 }}
              viewport={{ once: true }}
              transition={{ type: 'spring', stiffness: 180, damping: 16, delay: i * 0.07 }}
            >
              <a
                href={s.url}
                target="_blank"
                rel="noreferrer"
                className={cn(
                  'group card-pop relative flex aspect-square flex-col justify-between overflow-hidden p-4 transition-transform duration-300 ease-[var(--ease-bounce)] hover:-translate-y-1.5 hover:rotate-[-1.5deg] sm:aspect-[5/4]',
                  s.cls,
                )}
              >
                <div className="flex items-start justify-between">
                  <BrandIcon name={s.id} className="size-9 transition-transform duration-500 group-hover:scale-110 group-hover:rotate-[-8deg] sm:size-11" />
                  <span className="grid size-9 place-items-center rounded-full border-2 border-current/60 transition-transform group-hover:rotate-45">
                    <ArrowUpRight className="size-4 rtl:-scale-x-100" />
                  </span>
                </div>
                <div>
                  <div className="font-display text-xl leading-tight font-extrabold sm:text-2xl">{s.name}</div>
                  <div className="truncate text-[13px] font-semibold opacity-85" dir="ltr">
                    {s.handle}
                  </div>
                </div>
              </a>
            </motion.li>
          ))}
        </ul>
        <JoinCard />
      </div>
    </section>
  )
}

export function Faq() {
  const { t } = useI18n()
  return (
    <section id="faq" className="relative px-4 pt-16 pb-10 sm:pt-24">
      <SectionHeading kicker={t.faq.kicker} title={t.faq.title} kickerColor="bg-sky" />
      <Accordion.Root type="single" collapsible className="mx-auto mt-10 flex max-w-3xl flex-col gap-3">
        {t.faq.items.map((it, i) => (
          <Accordion.Item key={i} value={`q${i}`} className="group card-pop overflow-hidden bg-paper shadow-[4px_4px_0_#1e1030] data-[state=open]:bg-lilac/40">
            <Accordion.Header>
              <Accordion.Trigger className="flex w-full items-center justify-between gap-4 p-4 text-start text-[1.05rem] font-bold sm:p-5 sm:text-lg">
                {it.q}
                <span className="grid size-9 shrink-0 place-items-center rounded-full border-[2.5px] border-ink bg-sun transition-transform duration-300 group-data-[state=open]:rotate-45 group-data-[state=open]:bg-pink group-data-[state=open]:text-white">
                  <Plus className="size-4" strokeWidth={3} />
                </span>
              </Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Content className="overflow-hidden data-[state=closed]:animate-[acc-up_.25s_ease] data-[state=open]:animate-[acc-down_.3s_var(--ease-out-expo)]">
              <p className="px-4 pb-5 text-[15.5px] leading-relaxed text-ink-soft sm:px-5">{it.a}</p>
            </Accordion.Content>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    </section>
  )
}

export function Contact() {
  const { t } = useI18n()
  const cards = [
    { href: whatsappUrl(t.contact.hello), label: t.contact.whatsapp, sub: SITE.phoneDisplay || t.contact.whatsappSub, icon: <BrandIcon name="whatsapp" className="size-7" />, cls: 'bg-mint' },
    { href: mailtoUrl('Hello ARYS', t.contact.hello), label: t.contact.email, sub: SITE.email, icon: <Mail className="size-7" />, cls: 'bg-sun' },
    { href: SITE.socials.instagram.url, label: t.contact.instagram, sub: SITE.socials.instagram.handle, icon: <BrandIcon name="instagram" className="size-7" />, cls: 'bg-bubble' },
  ]
  return (
    <section id="contact" className="relative px-4 pt-16 pb-16 sm:pt-24">
      <div className="card-pop relative mx-auto max-w-5xl overflow-hidden bg-violet px-5 py-10 text-paper sm:px-10 sm:py-14">
        <div className="dot-grid pointer-events-none absolute inset-0 opacity-25" style={{ ['--dot' as string]: '#fff' }} />
        <div className="sunburst pointer-events-none absolute -top-1/2 left-1/2 aspect-square w-[160%] -translate-x-1/2 animate-spin-slow opacity-20" style={{ ['--ray-a' as string]: '#ffffff' }} />
        <div className="relative">
          <SectionHeading kicker={t.contact.kicker} title={t.contact.title} sub={t.contact.sub} kickerColor="bg-sun text-ink" light />
          <div className="mx-auto mt-8 grid max-w-3xl gap-3 sm:grid-cols-3">
            {cards.map((c) => (
              <a
                key={c.label}
                href={c.href}
                target={c.href.startsWith('mailto') ? undefined : '_blank'}
                rel="noreferrer"
                className={cn('btn-pop !justify-start gap-3 rounded-[1.4rem] p-4 text-start text-ink sm:flex-col sm:!items-start sm:gap-2', c.cls)}
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-ink bg-paper sm:size-auto sm:border-0 sm:bg-transparent">{c.icon}</span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-lg leading-tight font-extrabold">{c.label}</span>
                  <span className="max-w-full truncate text-[13px] font-semibold opacity-75" dir="auto">
                    {c.sub}
                  </span>
                </span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
