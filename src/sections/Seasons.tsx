import { motion, useScroll, useTransform } from 'motion/react'
import { useRef } from 'react'
import { ArrowDown } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { useAppState } from '../lib/app-state'
import { SectionHeading } from '../components/ui'
import { SEASON_ORDER, SEASON_THEME } from '../data/seasons'
import type { Season } from '../data/events'
import { scrollToId } from '../lib/utils'
import { SceneChristmas, SceneRamadan, SceneSpring, SceneSummer, Snowflake, Lantern, Flower, Sun } from '../art/Stickers'

const SCENES = { christmas: SceneChristmas, ramadan: SceneRamadan, spring: SceneSpring, summer: SceneSummer }
const ICONS = { christmas: Snowflake, ramadan: Lantern, spring: Flower, summer: Sun }

const STICK_TOP = 84
const STEP = 14

function SeasonCard({
  season,
  index,
  setRef,
  getNext,
}: {
  season: Season
  index: number
  setRef: (el: HTMLDivElement | null) => void
  getNext: () => HTMLDivElement | null
}) {
  const { t } = useI18n()
  const { setSeasonFilter } = useAppState()
  const theme = SEASON_THEME[season]
  const copy = t.seasons.items[season]
  const Scene = SCENES[season]
  const Icon = ICONS[season]
  const total = SEASON_ORDER.length
  const { scrollY } = useScroll()
  // how far the NEXT card has slid over this one (0 → 1)
  const cover = useTransform(scrollY, () => {
    const next = getNext()
    if (!next) return 0
    const vh = window.innerHeight
    const stick = STICK_TOP + (index + 1) * STEP
    const top = next.getBoundingClientRect().top
    return Math.min(1, Math.max(0, (vh - top) / Math.max(1, vh - stick)))
  })
  const scale = useTransform(cover, [0, 1], [1, 0.93])
  const dim = useTransform(cover, [0, 1], [0, 0.32])

  return (
    <div ref={setRef} className="sticky h-[min(76svh,640px)] sm:h-[min(72vh,560px)]" style={{ top: STICK_TOP + index * STEP }}>
      <motion.article
        style={{ scale, background: theme.bg, color: theme.fg }}
        className="card-pop relative mx-auto flex h-full max-w-5xl origin-top flex-col overflow-hidden md:flex-row"
      >
        <div className="dot-grid pointer-events-none absolute inset-0 opacity-25" style={{ ['--dot' as string]: theme.fg }} />
        <motion.div style={{ opacity: dim }} className="pointer-events-none absolute inset-0 z-20 bg-ink" />

        <div className="relative z-10 flex flex-1 flex-col p-5 sm:p-8 md:p-10">
          <div className="flex items-center justify-between">
            <span className="font-display text-sm font-extrabold tracking-widest opacity-80" dir="ltr">
              0{index + 1} / 0{total}
            </span>
            <span className="pop-border rounded-full px-3 py-1 text-[13px] font-bold text-ink" style={{ background: theme.accent }}>
              {copy.when}
            </span>
          </div>
          <div className="mt-4 flex items-center gap-3 sm:mt-6">
            <Icon className="size-11 shrink-0 sm:size-14" c={season === 'christmas' ? '#ffffff' : undefined} />
            <h3 className="font-display text-[clamp(2.2rem,9vw,4.4rem)] leading-[0.92] font-extrabold tracking-[-0.03em] rtl:leading-[1.2] rtl:tracking-normal">
              {copy.name}
            </h3>
          </div>
          <p className="mt-4 max-w-md text-[1.02rem] leading-relaxed opacity-90 sm:text-lg">{copy.desc}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {copy.chips.map((c) => (
              <span key={c} className="rounded-full border-2 px-3 py-1 text-[13px] font-semibold" style={{ borderColor: theme.fg }}>
                {c}
              </span>
            ))}
          </div>
          <button
            onClick={() => {
              setSeasonFilter(season)
              scrollToId('events')
            }}
            className="btn-pop shadow-pop-sm mt-5 h-12 self-start bg-paper px-5 text-[15px] text-ink"
          >
            {t.seasons.see} <ArrowDown className="size-4" />
          </button>
        </div>

        <div className="relative z-10 flex min-h-0 flex-1 items-end justify-center px-6 md:items-center md:p-8">
          <div
            className="absolute bottom-[-35%] aspect-square w-[130%] rounded-full md:bottom-auto md:w-[110%]"
            style={{ background: `radial-gradient(circle, ${theme.accent} 0%, transparent 62%)`, opacity: 0.55 }}
          />
          <div className="sunburst absolute bottom-[-60%] aspect-square w-[180%] animate-spin-slow rounded-full opacity-[0.13] md:bottom-auto md:w-[150%]" style={{ ['--ray-a' as string]: theme.fg, maskImage: 'radial-gradient(circle, #000 20%, transparent 60%)', WebkitMaskImage: 'radial-gradient(circle, #000 20%, transparent 60%)' }} />
          <div className="relative w-[min(78%,300px)] translate-y-2 md:w-full md:max-w-[360px] md:translate-y-0">
            <Scene />
          </div>
        </div>
      </motion.article>
    </div>
  )
}

export function Seasons() {
  const { t } = useI18n()
  const refs = useRef<Array<HTMLDivElement | null>>([])
  return (
    <section id="seasons" className="relative px-4 pt-16 pb-10 sm:pt-24">
      <SectionHeading kicker={t.seasons.kicker} title={t.seasons.title} kickerColor="bg-mint" />
      <div className="relative mt-10 flex flex-col gap-[14svh] sm:mt-14">
        {SEASON_ORDER.map((s, i) => (
          <SeasonCard key={s} season={s} index={i} setRef={(el) => {
            refs.current[i] = el
          }} getNext={() => refs.current[i + 1] ?? null} />
        ))}
      </div>
    </section>
  )
}
