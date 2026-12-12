/**
 * Phone numbers: Lebanese numbers can be typed the local way (03 123 456,
 * 71 123 456, 01 234 567); other countries need their code (+971 50 123 4567
 * or 00971…). Valid numbers are stored as E.164 (+96171123456).
 * The same rules (src/data/phones.json) are enforced by the API.
 */
import COUNTRIES from '../data/phones.json'

type Country = { iso: string; dial: string; flag: string; rules: [string, number, number][] }
const LIST = COUNTRIES as Country[]
const LB = LIST[0]

const IGNORED = /[\s\-().\/‎‏‪-‮⁦-⁩]/g

function asciiDigits(s: string) {
  return s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
}

function fits(c: Country, nsn: string) {
  return c.rules.some(([prefix, min, max]) => nsn.startsWith(prefix) && nsn.length >= min && nsn.length <= max)
}

function findCountry(intl: string) {
  for (const n of [3, 2, 1]) {
    const c = LIST.find((x) => x.dial === intl.slice(0, n))
    if (c) return c
  }
  return undefined
}

export type PhoneCheck =
  | { ok: true; e164: string; flag: string; iso: string }
  | { ok: false; flag: string; iso?: string; empty: boolean }

export function checkPhone(input: string): PhoneCheck {
  const raw = asciiDigits(input.trim()).replace(IGNORED, '')
  if (!raw) return { ok: false, flag: LB.flag, iso: LB.iso, empty: true }
  if (!/^\+?\d+$/.test(raw)) return { ok: false, flag: '🌍', empty: false }

  let intl: string | null = null
  if (raw.startsWith('+')) intl = raw.slice(1)
  else if (raw.startsWith('00')) intl = raw.slice(2)
  else if (raw.startsWith('961') && raw.length >= 10 && raw.length <= 11) intl = raw

  if (intl === null) {
    const nsn = raw.replace(/^0/, '')
    return fits(LB, nsn) ? { ok: true, e164: `+${LB.dial}${nsn}`, flag: LB.flag, iso: LB.iso } : { ok: false, flag: LB.flag, iso: LB.iso, empty: false }
  }
  const c = findCountry(intl)
  if (!c) {
    const ok = intl.length >= 8 && intl.length <= 15 && !intl.startsWith('0')
    return ok ? { ok: true, e164: `+${intl}`, flag: '🌍', iso: '' } : { ok: false, flag: '🌍', empty: false }
  }
  const nsn = intl.slice(c.dial.length).replace(/^0/, '')
  return fits(c, nsn) ? { ok: true, e164: `+${c.dial}${nsn}`, flag: c.flag, iso: c.iso } : { ok: false, flag: c.flag, iso: c.iso, empty: false }
}

/** "+96171123456" → "+961 71 123 456" (readable, for display only). */
export function formatPhone(value: string | null | undefined) {
  if (!value) return ''
  const m = /^\+(\d+)$/.exec(value)
  if (!m) return value
  const c = findCountry(m[1])
  if (!c) return value
  const nsn = m[1].slice(c.dial.length)
  const head = c.iso === 'LB' ? (nsn.length === 7 ? 1 : 2) : nsn.length > 8 ? nsn.length - 7 : 0
  const parts = [nsn.slice(0, head), nsn.slice(head, head + 3), nsn.slice(head + 3)].filter(Boolean)
  return `+${c.dial} ${parts.join(' ')}`
}
