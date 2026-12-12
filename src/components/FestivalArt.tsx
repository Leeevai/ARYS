/**
 * One look for a festival everywhere it appears (website tickets, details
 * drawer, calendar, admin cards and the admin theme preview).
 */
import type { CSSProperties, ReactNode } from 'react'
import {
  Balloon,
  Butterfly,
  CottonCandy,
  Crescent,
  FerrisWheel,
  Flower,
  Gift,
  IceCream,
  Lantern,
  Mask,
  MusicNote,
  SceneChristmas,
  SceneRamadan,
  SceneSpring,
  SceneSummer,
  Snowflake,
  Sparkle,
  Star,
  Sun,
  Tent,
  Tree,
} from '../art/Stickers'
import { gradient, patternStyle, textOn, type ArtKey, type FestivalTheme } from '../data/themes'
import { cn } from '../lib/utils'

type StickerProps = { className?: string; c?: string; c2?: string; style?: CSSProperties }

const ICONS: Record<string, (p: StickerProps) => ReactNode> = {
  tree: Tree,
  lantern: Lantern,
  flower: Flower,
  sun: Sun,
  snowflake: Snowflake,
  gift: Gift,
  star: Star,
  crescent: Crescent,
  butterfly: Butterfly,
  'ice-cream': IceCream,
  tent: Tent,
  balloon: Balloon,
  'ferris-wheel': FerrisWheel,
  music: MusicNote,
  'cotton-candy': CottonCandy,
  mask: Mask,
}

const SCENES: Partial<Record<string, () => ReactNode>> = {
  tree: SceneChristmas,
  lantern: SceneRamadan,
  flower: SceneSpring,
  sun: SceneSummer,
}

export const ART_LABELS: Record<string, string> = {
  tree: 'Christmas tree',
  lantern: 'Lanterns',
  flower: 'Flowers',
  sun: 'Sun',
  snowflake: 'Snowflake',
  gift: 'Gift',
  star: 'Star',
  crescent: 'Crescent',
  butterfly: 'Butterfly',
  'ice-cream': 'Ice cream',
  tent: 'Market tent',
  balloon: 'Balloons',
  'ferris-wheel': 'Ferris wheel',
  music: 'Music',
  'cotton-candy': 'Cotton candy',
  mask: 'Masks',
}

/** Small artwork (ticket stub, calendar, admin lists). */
export function ArtIcon({ art, className, style }: { art: ArtKey | string; className?: string; style?: CSSProperties }) {
  const Icon = ICONS[art] ?? Star
  return <Icon className={className} style={style} />
}

/** Big artwork for banners: a full scene where one exists, otherwise a composition. */
export function ArtScene({ art, accent }: { art: ArtKey | string; accent: string }) {
  const Scene = SCENES[art]
  if (Scene) return <Scene />
  const Icon = ICONS[art] ?? Star
  return (
    <div className="relative aspect-[300/260] w-full">
      <Icon className="absolute right-[6%] bottom-[4%] w-[72%] rotate-[-8deg] drop-shadow-[4px_4px_0_rgba(30,16,48,.25)]" />
      <Sparkle className="absolute top-[0%] right-[2%] w-[18%]" c={accent} />
      <Star className="absolute top-[18%] right-[24%] w-[11%] rotate-12" c={accent} />
    </div>
  )
}

/**
 * Gradient band with the theme's pattern. `scene` puts the big artwork in the
 * corner (hidden when a cover photo is shown).
 */
export function ThemeBand({
  theme,
  className,
  children,
  scene = false,
  sceneClass,
  style,
}: {
  theme: FestivalTheme
  className?: string
  children?: ReactNode
  scene?: boolean
  sceneClass?: string
  style?: CSSProperties
}) {
  const fg = textOn(theme)
  return (
    <div className={cn('relative overflow-hidden', className)} style={{ background: gradient(theme), color: fg, ...style }}>
      {theme.pattern !== 'none' && <div aria-hidden className="pointer-events-none absolute inset-0 opacity-25" style={patternStyle(theme.pattern, fg)} />}
      {scene && (
        <div aria-hidden className={cn('pointer-events-none absolute -bottom-6 w-44 opacity-95 ltr:-right-4 rtl:-left-4 sm:w-52', sceneClass)}>
          <ArtScene art={theme.art} accent={theme.accent} />
        </div>
      )}
      {children}
    </div>
  )
}
