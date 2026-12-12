import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { ArrowRight, ArrowLeft, Store, MapPin } from 'lucide-react'
import { PaintLogo } from '../components/PaintLogo'
import { StatusBadge } from '../components/StatusBadge'
import { useI18n } from '../lib/i18n'
import { useAppState } from '../lib/app-state'
import { burstFromElement, useNow } from '../lib/hooks'
import { cn, dayAndMonth, scrollToId } from '../lib/utils'
import { eventStatus } from '../data/events'
import { useEvents } from '../lib/events-store'
import { themeOf } from '../data/themes'
import { ThemeBand } from '../components/FestivalArt'
import * as S from '../art/Stickers'

const WORD_COLORS = ['#e8344e', '#7c4dff', '#ff3c8e', '#ff7a1a', '#1fd1a1']

function RotatingWord({ words }: { words: string[] }) {
  const [i, setI] = useState(0)
  const reduce = useReducedMotion()
  useEffect(() => {
    const id = setInterval(() => setI((v) => (v + 1) % words.length), 2200)
    return () => clearInterval(id)
  }, [words.length])
  return (
    <span className="relative inline-grid align-bottom">
      {/* reserve width of the longest word */}
      {words.map((w) => (
        <span key={w} className="invisible col-start-1 row-start-1 px-[0.18em]" aria-hidden>
          {w}
        </span>
      ))}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={words[i]}
          className="col-start-1 row-start-1 inline-block px-[0.18em] whitespace-nowrap"
          initial={reduce ? { opacity: 0 } : { y: '70%', opacity: 0, rotate: -8, scale: 0.9 }}
          animate={{ y: '0%', opacity: 1, rotate: 0, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { y: '-70%', opacity: 0, rotate: 6, scale: 0.9 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20 }}
        >
          <span
            className="absolute inset-x-0 top-[0.16em] bottom-[0.06em] -z-10 -rotate-2 rounded-[0.3em] border-[2.5px] border-ink"
            style={{ background: WORD_COLORS[i % WORD_COLORS.length], boxShadow: '3px 3px 0 #1e1030' }}
          />
          <span className="text-white [text-shadow:2px_2px_0_#1e1030]">{words[i]}</span>
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

function StringLights() {
  const bulbs = 15
  const colors = ['#ff3c8e', '#ffc83d', '#1fd1a1', '#47b8ff', '#ff7a1a', '#7c4dff']
  // catenary-ish sag
  const pts = Array.from({ length: bulbs }, (_, i) => {
    const x = (i + 0.5) * (1000 / bulbs)
    const tt = x / 1000
    const y = 14 + 46 * 4 * tt * (1 - tt)
    return { x, y }
  })
  return (
    <svg viewBox="0 0 1000 90" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-[68px] h-12 w-full sm:top-[84px] sm:h-16" aria-hidden>
      <path d="M0 10 Q 500 116 1000 10" fill="none" stroke="#1e1030" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      {pts.map((pt, i) => (
        <g key={i} transform={`translate(${pt.x} ${pt.y})`}>
          <rect x="-4" y="-2" width="8" height="8" rx="1.5" fill="#1e1030" />
          <ellipse
            cx="0"
            cy="16"
            rx="7"
            ry="11"
            fill={colors[i % colors.length]}
            stroke="#1e1030"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            className="animate-twinkle"
            style={{ animationDelay: `${(i % 5) * 0.37}s` }}
          />
        </g>
      ))}
    </svg>
  )
}

type StickerDef = {
  C: ComponentType<{ className?: string; c?: string; c2?: string }>
  cls: string
  depth: number
  r: number
  c?: string
  c2?: string
  mobile?: boolean
}

const STICKERS: StickerDef[] = [
  { C: S.Balloon, cls: 'top-[17%] start-[3%] w-12 sm:w-20 sm:start-[7%]', depth: -120, r: -10, c: '#ff3c8e', mobile: true },
  { C: S.Star, cls: 'top-[15%] end-[5%] w-11 sm:w-16 sm:end-[10%]', depth: -60, r: 12, mobile: true },
  { C: S.Lantern, cls: 'top-[38%] start-[1%] w-10 sm:w-20 sm:start-[4%]', depth: -180, r: 8, mobile: true },
  { C: S.Ornament, cls: 'top-[37%] end-[2%] w-11 sm:w-16 sm:end-[6%]', depth: -90, r: -14, mobile: true },
  { C: S.CottonCandy, cls: 'bottom-[24%] start-[6%] w-16 hidden sm:block', depth: -140, r: -8 },
  { C: S.FerrisWheel, cls: 'bottom-[18%] end-[5%] w-24 hidden md:block', depth: -70, r: 0 },
  { C: S.Gift, cls: 'bottom-[30%] end-[14%] w-14 hidden lg:block', depth: -200, r: 10 },
  { C: S.Crescent, cls: 'top-[24%] start-[19%] w-12 hidden lg:block', depth: -40, r: -20 },
  { C: S.Sparkle, cls: 'top-[30%] end-[20%] w-8 hidden md:block', depth: -30, r: 0, c: '#fff06a' },
  { C: S.Sparkle, cls: 'top-[12%] start-[30%] w-6 sm:w-7', depth: -20, r: 0, c: '#47b8ff', mobile: true },
  { C: S.Balloon, cls: 'bottom-[36%] start-[16%] w-12 hidden lg:block', depth: -160, r: 12, c: '#47b8ff' },
  { C: S.Lollipop, cls: 'bottom-[30%] end-[24%] w-12 hidden xl:block', depth: -110, r: -16 },
]

function FloatingSticker({ s, i, scrollY }: { s: StickerDef; i: number; scrollY: MotionValue<number> }) {
  const y = useTransform(scrollY, [0, 800], [0, s.depth])
  const rot = useTransform(scrollY, [0, 800], [s.r, s.r + (i % 2 ? 25 : -25)])
  const ref = useRef<HTMLButtonElement>(null)
  return (
    <motion.div className={cn('absolute z-0', s.cls)} style={{ y, rotate: rot }}>
      <motion.button
        ref={ref}
        type="button"
        tabIndex={-1}
        aria-hidden
        className="block w-full drop-shadow-[3px_4px_0_rgba(30,16,48,0.18)]"
        initial={{ scale: 0, rotate: -40 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 200, damping: 12, delay: 0.5 + i * 0.07 }}
        whileHover={{ scale: 1.15, rotate: 10 }}
        whileTap={{ scale: 0.8, rotate: -20 }}
        onClick={() => burstFromElement(ref.current, { particleCount: 28, spread: 55, startVelocity: 22 })}
      >
        <div className="animate-float" style={{ animationDelay: `${i * -0.8}s`, animationDuration: `${5 + (i % 4)}s` }}>
          <s.C className="block h-auto w-full" c={s.c} c2={s.c2} />
        </div>
      </motion.button>
    </motion.div>
  )
}

function Countdown({ target }: { target: string }) {
  const { t } = useI18n()
  const now = useNow(1000)
  const diff = Math.max(0, new Date(target).getTime() - now)
  const parts = [
    { v: Math.floor(diff / 86_400_000), u: t.hero.units.d },
    { v: Math.floor((diff / 3_600_000) % 24), u: t.hero.units.h },
    { v: Math.floor((diff / 60_000) % 60), u: t.hero.units.m },
    { v: Math.floor((diff / 1000) % 60), u: t.hero.units.s },
  ]
  return (
    <div className="flex gap-1.5" dir="ltr">
      {parts.map((pt, i) => (
        <div key={i} className="flex min-w-[2.65rem] flex-col items-center rounded-xl bg-ink px-1.5 py-1 text-paper">
          <span className="font-display text-lg leading-none font-extrabold tabular-nums">{String(pt.v).padStart(2, '0')}</span>
          <span className="text-[10px] font-bold uppercase opacity-70">{pt.u}</span>
        </div>
      ))}
    </div>
  )
}

function NextEventCard() {
  const { t, p, lang, dir } = useI18n()
  const { openEvent } = useAppState()
  const next = useEvents().upcoming[0]
  if (!next) return null
  const theme = themeOf(next)
  const { day, month } = dayAndMonth(next.start, lang)
  const live = eventStatus(next) === 'live'
  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight
  return (
    <motion.button
      onClick={() => openEvent(next.slug)}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.9, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
      className="group card-pop relative flex w-full max-w-md items-stretch gap-3 overflow-hidden bg-paper p-2.5 text-start transition-transform hover:-translate-y-1 active:translate-y-0.5"
    >
      <ThemeBand theme={theme} className="flex w-[4.4rem] shrink-0 flex-col items-center justify-center rounded-[1.2rem] border-[2.5px] border-ink">
        <span className="relative font-display text-[1.9rem] leading-none font-extrabold">{day}</span>
        <span className="relative text-xs font-bold uppercase">{month}</span>
      </ThemeBand>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 py-0.5">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-extrabold tracking-wider text-pink uppercase rtl:tracking-normal">{t.hero.nextUp}</span>
          {live && <StatusBadge event={next} className="py-0.5" />}
        </div>
        <div className="truncate font-display text-[1.05rem] leading-tight font-extrabold">{p(next.title)}</div>
        <div className="flex items-center gap-1 truncate text-[13px] text-ink-soft">
          <MapPin className="size-3.5 shrink-0" /> {p(next.venue)}
        </div>
        {!live && <Countdown target={next.start} />}
      </div>
      <span className="grid w-10 shrink-0 place-items-center self-center">
        <span className="grid size-9 place-items-center rounded-full border-[2.5px] border-ink transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" style={{ background: theme.accent }}>
          <Arrow className="size-4" strokeWidth={2.6} />
        </span>
      </span>
    </motion.button>
  )
}

function StirHint() {
  const { t } = useI18n()
  const [show, setShow] = useState(false)
  useEffect(() => {
    const on = setTimeout(() => setShow(true), 1800)
    const off = setTimeout(() => setShow(false), 9000)
    const hide = () => setShow(false)
    window.addEventListener('scroll', hide, { once: true, passive: true })
    return () => {
      clearTimeout(on)
      clearTimeout(off)
      window.removeEventListener('scroll', hide)
    }
  }, [])
  return (
    <AnimatePresence>
      {show && (
        <motion.span
          initial={{ opacity: 0, scale: 0.5, rotate: -10 }}
          animate={{ opacity: 1, scale: 1, rotate: 4 }}
          exit={{ opacity: 0, scale: 0.6 }}
          transition={{ type: 'spring', stiffness: 260, damping: 16 }}
          className="pop-border shadow-pop-sm pointer-events-none absolute -bottom-2 z-10 rounded-full bg-lemon px-3 py-1 text-[12px] font-bold whitespace-nowrap ltr:right-[3%] rtl:left-[3%] sm:text-[13px]"
        >
          <span className="me-1 inline-block animate-wiggle">👆</span>
          {t.hero.tapHint}
        </motion.span>
      )}
    </AnimatePresence>
  )
}

export function Hero() {
  const { t, dir } = useI18n()
  const { scrollY } = useScroll()
  const logoScale = useTransform(scrollY, [0, 600], [1, 0.86])
  const logoY = useTransform(scrollY, [0, 600], [0, 60])
  const burstY = useTransform(scrollY, [0, 800], [0, 200])
  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight

  return (
    <section id="home" className="relative isolate overflow-hidden pt-[104px] pb-32 sm:pt-32 lg:pt-28 lg:pb-24">
      {/* backdrop */}
      <div className="absolute inset-0 -z-10 bg-cream" />
      <motion.div className="absolute top-[30%] left-1/2 -z-10 aspect-square w-[220vmax] -translate-x-1/2 -translate-y-1/2" style={{ y: burstY }} aria-hidden>
        <div
          className="sunburst size-full animate-spin-slow"
          style={{
            maskImage: 'radial-gradient(circle, #000 0%, rgba(0,0,0,.7) 14%, transparent 34%)',
            WebkitMaskImage: 'radial-gradient(circle, #000 0%, rgba(0,0,0,.7) 14%, transparent 34%)',
            ['--ray-a' as string]: '#ffe2bd',
          }}
        />
      </motion.div>
      <div className="dot-grid absolute inset-0 -z-10 opacity-60 [mask-image:linear-gradient(to_bottom,#000,transparent_85%)]" aria-hidden />
      <StringLights />
      {STICKERS.map((s, i) => (
        <FloatingSticker key={i} s={s} i={i} scrollY={scrollY} />
      ))}

      <div className="relative z-10 mx-auto flex max-w-6xl flex-col items-center px-4 text-center">
        <motion.div
          initial={{ opacity: 0, y: -12, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.2, type: 'spring', stiffness: 220, damping: 18 }}
          className="pop-border shadow-pop-sm mt-6 inline-flex items-center gap-2 rounded-full bg-paper px-3.5 py-1.5 text-[13px] font-bold sm:mt-8 sm:text-sm lg:mt-6"
        >
          <span className="text-base leading-none">🎪</span>
          {t.hero.badge}
        </motion.div>

        <motion.div
          style={{ scale: logoScale, y: logoY }}
          initial={{ opacity: 0, scale: 0.6, rotate: -6 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 120, damping: 12, delay: 0.25 }}
          className="relative mt-5 w-[min(94vw,860px)] sm:mt-7 lg:mt-5 lg:w-[min(58vw,740px)]"
        >
          <PaintLogo interactive className="w-full cursor-crosshair" resolution={0.55} scale={1.5} />
          <StirHint />
        </motion.div>

        <h1 className="mt-5 font-display text-[clamp(2.1rem,8.6vw,4.6rem)] leading-[1.02] font-extrabold tracking-[-0.035em] sm:mt-7 lg:mt-5 lg:text-[clamp(3rem,4.4vw,4.2rem)] rtl:leading-[1.3] rtl:tracking-normal">
          <span className="block">{t.hero.lineA}</span>
          <span className="block">
            {t.hero.lineB} <RotatingWord words={t.hero.words} />
          </span>
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7, duration: 0.7 }}
          className="mt-4 max-w-xl text-[1.02rem] leading-relaxed text-ink-soft sm:text-lg"
        >
          {t.hero.sub}
        </motion.p>

        <div className="mt-6 flex w-full flex-col items-center gap-6 lg:mt-8 lg:max-w-[920px] lg:flex-row lg:items-center lg:justify-center lg:gap-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8, duration: 0.7 }}
          className="grid w-full max-w-md grid-cols-2 gap-3 lg:max-w-[400px]"
        >
          <button onClick={() => scrollToId('events')} className="btn-pop h-14 bg-ink px-4 text-[1.02rem] text-paper">
            {t.hero.ctaEvents} <Arrow className="size-5" />
          </button>
          <button onClick={() => scrollToId('tents')} className="btn-pop h-14 bg-sun px-4 text-[1.02rem]">
            <Store className="size-5" /> {t.hero.ctaTents}
          </button>
        </motion.div>

        <div className="w-full max-w-md">
          <NextEventCard />
        </div>
        </div>
      </div>
    </section>
  )
}
