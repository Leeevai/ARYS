/**
 * Festival themes: colours, gradient, pattern and artwork. The same file
 * (themes.json) is read by the API to validate what admins save.
 */
import THEMES from './themes.json'
import type { L, Season } from './events'

export type ArtKey = (typeof THEMES.arts)[number]
export type PatternKey = 'dots' | 'grid' | 'stripes' | 'none'
export type AmenityId = (typeof THEMES.amenities)[number]

export interface FestivalTheme {
  preset?: string
  from: string
  to: string
  accent: string
  angle: number
  pattern: PatternKey
  art: ArtKey
}

export interface ThemePreset extends FestivalTheme {
  id: string
  name: L
}

export const PRESETS = THEMES.presets as ThemePreset[]
export const ARTS = THEMES.arts as ArtKey[]
export const PATTERNS = THEMES.patterns as PatternKey[]
export const AMENITIES = THEMES.amenities as AmenityId[]

export function presetFor(season: Season | string): FestivalTheme {
  return PRESETS.find((p) => p.id === season) ?? PRESETS[0]
}

/** The festival's theme, or its season's preset (events bundled with the site have none). */
export function themeOf(ev: { theme?: FestivalTheme | null; season: Season | string }): FestivalTheme {
  return ev.theme && ev.theme.from ? ev.theme : presetFor(ev.season)
}

export function gradient(t: FestivalTheme) {
  return `linear-gradient(${t.angle}deg, ${t.from}, ${t.to})`
}

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

function contrast(a: number, b: number) {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

const INK = '#1e1030'
const WHITE = '#ffffff'

/** Ink or white, whichever reads better on both ends of the gradient. */
export function textOn(t: Pick<FestivalTheme, 'from' | 'to'>) {
  const l = [luminance(t.from), luminance(t.to)]
  const ink = Math.min(...l.map((x) => contrast(x, luminance(INK))))
  const white = Math.min(...l.map((x) => contrast(x, 1)))
  return white >= ink ? WHITE : INK
}

/** Decorative overlay for a festival banner. */
export function patternStyle(p: PatternKey, color: string): React.CSSProperties {
  switch (p) {
    case 'dots':
      return { backgroundImage: `radial-gradient(${color} 1.6px, transparent 1.7px)`, backgroundSize: '16px 16px' }
    case 'grid':
      return {
        backgroundImage: `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`,
        backgroundSize: '22px 22px',
      }
    case 'stripes':
      return { backgroundImage: `repeating-linear-gradient(135deg, ${color} 0 8px, transparent 8px 22px)` }
    default:
      return {}
  }
}

export function isHex(s: string) {
  return /^#[0-9a-f]{6}$/i.test(s)
}

/** Blend two #rrggbb colours (t = share of `b`). */
export function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t)
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`
}
