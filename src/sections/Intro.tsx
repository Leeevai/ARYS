import { animate, motion, useInView, useMotionValue, useScroll, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../lib/i18n'
import { Kicker, Reveal } from '../components/ui'

type Token = { text: string; pill?: string; color?: string }

function Word({ token, progress, range }: { token: Token; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.14, 1])
  const y = useTransform(progress, range, [8, 0])
  const scale = useTransform(progress, range, [0.6, 1])
  if (token.pill) {
    return (
      <motion.span
        style={{ opacity, scale }}
        className="relative isolate mx-[0.12em] inline-flex origin-bottom items-center gap-[0.18em] rounded-full border-[2.5px] border-ink px-[0.38em] py-[0.02em] align-middle shadow-[3px_3px_0_#1e1030]"
      >
        <span style={{ background: token.color }} className="absolute inset-0 -z-10 rounded-full" />
        <span className="text-[0.8em] leading-none">{token.pill}</span>
        <span className="leading-[1.15]">{token.text}</span>
      </motion.span>
    )
  }
  return (
    <motion.span style={{ opacity, y }} className="inline-block">
      {token.text}&nbsp;
    </motion.span>
  )
}

function Statement() {
  const { t } = useI18n()
  const ref = useRef<HTMLParagraphElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.85', 'end 0.45'] })
  // flatten into word tokens, keeping pills intact
  const tokens: Token[] = []
  for (const part of t.intro.parts) {
    if ('pill' in part && part.pill) tokens.push({ text: part.t, pill: part.pill, color: part.color })
    else part.t.split(' ').forEach((w) => w && tokens.push({ text: w }))
  }
  return (
    <p ref={ref} className="relative font-display text-[clamp(1.75rem,6.4vw,3.6rem)] leading-[1.18] font-bold tracking-[-0.02em] rtl:leading-[1.5] rtl:tracking-normal">
      {tokens.map((tok, i) => (
        <span key={i} className="relative">
          <Word token={tok} progress={scrollYProgress} range={[i / tokens.length, (i + 1) / tokens.length]} />
          {tok.pill ? ' ' : null}
        </span>
      ))}
    </p>
  )
}

function Counter({ value, suffix }: { value: number; suffix: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '-10% 0px' })
  const mv = useMotionValue(0)
  const [display, setDisplay] = useState(0)
  useEffect(() => {
    if (!inView) return
    const c = animate(mv, value, { duration: 1.6, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => setDisplay(Math.round(v)) })
    return () => c.stop()
  }, [inView, mv, value])
  return (
    <span ref={ref} className="tabular-nums" dir="ltr">
      {display}
      {suffix}
    </span>
  )
}

const STAT_COLORS = ['bg-pink text-white', 'bg-sun', 'bg-mint', 'bg-sky']
const STAT_TILT = ['-rotate-2', 'rotate-1', '-rotate-1', 'rotate-2']

export function Intro() {
  const { t } = useI18n()
  return (
    <section className="relative px-4 pt-20 pb-16 sm:pt-28">
      <div className="mx-auto max-w-5xl">
        <Reveal className="mb-6">
          <Kicker color="bg-lilac">{t.intro.kicker}</Kicker>
        </Reveal>
        <Statement />
        <div className="mt-14 grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
          {t.intro.stats.map((s, i) => (
            <Reveal key={i} delay={i * 0.08}>
              <div className={`card-pop ${STAT_COLORS[i]} ${STAT_TILT[i]} flex h-full flex-col justify-between gap-2 p-4 transition-transform hover:rotate-0 sm:p-6`}>
                <div className="font-display text-[clamp(2.4rem,11vw,4rem)] leading-none font-extrabold tracking-tight">
                  <Counter value={s.value} suffix={s.suffix} />
                </div>
                <div className="text-[15px] font-semibold opacity-90 sm:text-base">{s.label}</div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
