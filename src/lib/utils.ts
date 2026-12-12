import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { SITE } from '../data/site'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export type Lang = 'en' | 'ar'

export const localeFor = (lang: Lang) => (lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB')

const TZ = 'Asia/Beirut'

export function formatDateRange(startIso: string, endIso: string, lang: Lang) {
  const start = new Date(startIso)
  const end = new Date(endIso)
  const sameDay = start.toDateString() === end.toDateString()
  const fmt = new Intl.DateTimeFormat(localeFor(lang), { day: 'numeric', month: 'short', timeZone: TZ })
  if (sameDay) {
    return new Intl.DateTimeFormat(localeFor(lang), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: TZ,
    }).format(start)
  }
  try {
    return (fmt as Intl.DateTimeFormat & { formatRange: (a: Date, b: Date) => string }).formatRange(start, end) +
      ` ${new Intl.DateTimeFormat(localeFor(lang), { year: 'numeric', timeZone: TZ }).format(end)}`
  } catch {
    return `${fmt.format(start)} – ${fmt.format(end)}`
  }
}

export function dayAndMonth(iso: string, lang: Lang) {
  const d = new Date(iso)
  return {
    day: new Intl.DateTimeFormat(localeFor(lang), { day: 'numeric', timeZone: TZ }).format(d),
    month: new Intl.DateTimeFormat(localeFor(lang), { month: 'short', timeZone: TZ }).format(d),
    weekday: new Intl.DateTimeFormat(localeFor(lang), { weekday: 'short', timeZone: TZ }).format(d),
  }
}

export function daysUntil(iso: string, now = Date.now()) {
  return Math.ceil((new Date(iso).getTime() - now) / 86_400_000)
}

/* ---------- calendar ---------- */

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const icsEscape = (s: string) => s.replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n')

export function downloadIcs(opts: { slug: string; title: string; start: string; end: string; location: string; description: string }) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ARYS//Festivals//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${opts.slug}@arys`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(new Date(opts.start))}`,
    `DTEND:${icsDate(new Date(opts.end))}`,
    `SUMMARY:${icsEscape(opts.title)}`,
    `LOCATION:${icsEscape(opts.location)}`,
    `DESCRIPTION:${icsEscape(opts.description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${opts.slug}.ics`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function googleCalendarUrl(opts: { title: string; start: string; end: string; location: string; description: string }) {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: opts.title,
    dates: `${icsDate(new Date(opts.start))}/${icsDate(new Date(opts.end))}`,
    location: opts.location,
    details: opts.description,
  })
  return `https://calendar.google.com/calendar/render?${p.toString()}`
}

/* ---------- links ---------- */

export const mapsUrl = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`

/** WhatsApp chat link; `to` overrides the main ARYS number (e.g. a festival's own). */
export function whatsappUrl(text: string, to?: string | null) {
  const num = (to || SITE.whatsapp).replace(/\D/g, '')
  return num ? `https://wa.me/${num}?text=${encodeURIComponent(text)}` : `https://wa.me/?text=${encodeURIComponent(text)}`
}

export function mailtoUrl(subject: string, body: string) {
  return `mailto:${SITE.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

/** Native share sheet on phones, clipboard everywhere else. Returns how it was shared. */
export async function shareOrCopy(data: { title: string; text: string; url: string }): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share(data)
      return 'shared'
    }
  } catch (e) {
    if ((e as DOMException)?.name === 'AbortError') return 'failed'
  }
  try {
    await navigator.clipboard.writeText(data.url)
    return 'copied'
  } catch {
    return 'failed'
  }
}

/* ---------- scrolling ---------- */

type LenisLike = { scrollTo: (target: HTMLElement | number, opts?: { offset?: number; duration?: number }) => void }
let lenisRef: LenisLike | null = null
export const registerLenis = (l: LenisLike | null) => {
  lenisRef = l
}

export function scrollToId(id: string) {
  if (id === 'top') {
    if (lenisRef) lenisRef.scrollTo(0, { duration: 1.2 })
    else window.scrollTo({ top: 0, behavior: 'smooth' })
    return
  }
  const el = document.getElementById(id)
  if (!el) return
  const offset = -72
  if (lenisRef) lenisRef.scrollTo(el, { offset, duration: 1.2 })
  else window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + offset, behavior: 'smooth' })
}

/** Minor units (cents) → "$150". Same form in both languages (as prices are usually
 *  written in Lebanon), isolated left-to-right so it reads correctly inside Arabic text. */
export function formatMoney(minor: number, currency: string, lang: Lang = 'en') {
  const value = minor / 100
  let out: string
  try {
    out = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(value)
  } catch {
    out = `${value.toFixed(Number.isInteger(value) ? 0 : 2)} ${currency}`
  }
  return lang === 'ar' ? `\u2066${out}\u2069` : out
}
