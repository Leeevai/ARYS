import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useRef, useState } from 'react'
import { RotateCcw, Wand2, Palette, PartyPopper, Castle, BookOpen, Scissors } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { SectionHeading } from '../components/ui'
import { Balloon, Bear, Clown, Star } from '../art/Stickers'
import { bigCelebration, burst } from '../lib/hooks'
import { cn } from '../lib/utils'

const BALLOON_COLORS = ['#ff3c8e', '#ffc83d', '#1fd1a1', '#7c4dff', '#ff7a1a', '#e8344e', '#47b8ff']
const ACT_ICONS = [Wand2, Palette, PartyPopper, Castle, BookOpen, Scissors]
const ACT_COLORS = ['bg-pink text-white', 'bg-sun', 'bg-mint', 'bg-orange text-white', 'bg-lilac', 'bg-lime']
const GOAL = 10

type B = { id: number; x: number; color: string; dur: number; delay: number; size: number }

let uid = 0
const makeBalloon = (initial = false): B => ({
  id: ++uid,
  x: 6 + Math.random() * 78,
  color: BALLOON_COLORS[Math.floor(Math.random() * BALLOON_COLORS.length)],
  dur: 6 + Math.random() * 4,
  delay: initial ? -Math.random() * 8 : Math.random() * 1.2,
  size: 54 + Math.random() * 18,
})

function BalloonGame() {
  const { t } = useI18n()
  const [balloons, setBalloons] = useState<B[]>(() => Array.from({ length: 7 }, () => makeBalloon(true)))
  const [score, setScore] = useState(0)
  const [pops, setPops] = useState<Array<{ id: number; x: number; y: number }>>([])
  const box = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()

  const pop = useCallback(
    (b: B, e: React.PointerEvent<HTMLButtonElement>) => {
      const rect = box.current?.getBoundingClientRect()
      const el = e.currentTarget.getBoundingClientRect()
      const cx = el.left + el.width / 2
      const cy = el.top + el.height * 0.4
      burst(cx / window.innerWidth, cy / window.innerHeight, { particleCount: 26, spread: 80, startVelocity: 20, colors: [b.color, '#ffffff', '#1e1030'], scalar: 0.8 })
      if (rect) setPops((p) => [...p, { id: b.id, x: cx - rect.left, y: cy - rect.top }])
      setTimeout(() => setPops((p) => p.filter((q) => q.id !== b.id)), 600)
      setBalloons((list) => list.map((q) => (q.id === b.id ? makeBalloon() : q)))
      setScore((s) => {
        const n = s + 1
        if (n === GOAL) setTimeout(bigCelebration, 120)
        return n
      })
      if (navigator.vibrate) navigator.vibrate(12)
    },
    [],
  )

  const won = score >= GOAL

  return (
    <div className="card-pop relative overflow-hidden bg-gradient-to-b from-[#bfe7ff] to-[#e8f6ff]">
      <div className="relative z-20 flex items-center justify-between gap-2 border-b-[2.5px] border-ink bg-paper px-4 py-3">
        <div>
          <div className="font-display text-lg leading-tight font-extrabold">{t.kids.game.title}</div>
          <div className="text-[13px] font-medium text-ink-soft">{won ? t.kids.game.win : t.kids.game.hint}</div>
        </div>
        <div className="flex items-center gap-2">
          <motion.div
            key={score}
            initial={{ scale: 1.5 }}
            animate={{ scale: 1 }}
            className="pop-border flex items-center gap-1.5 rounded-full bg-sun px-3 py-1 font-display font-extrabold tabular-nums"
            dir="ltr"
          >
            🎈 {score}
          </motion.div>
          {score > 0 && (
            <button onClick={() => setScore(0)} className="btn-pop shadow-pop-sm size-9 bg-paper" aria-label={t.kids.game.again}>
              <RotateCcw className="size-4" />
            </button>
          )}
        </div>
      </div>

      <div ref={box} className="relative h-[330px] touch-manipulation overflow-hidden sm:h-[380px]">
        {/* clouds */}
        <div className="absolute top-8 left-[8%] h-8 w-24 rounded-full bg-white/90 shadow-[24px_-10px_0_4px_rgba(255,255,255,.9)]" />
        <div className="absolute top-28 right-[10%] h-7 w-20 rounded-full bg-white/80 shadow-[18px_-8px_0_3px_rgba(255,255,255,.8)]" />
        {/* progress bar */}
        <div className="absolute inset-x-4 bottom-3 z-10 h-3 overflow-hidden rounded-full border-2 border-ink bg-white">
          <motion.div className="h-full bg-gradient-to-r from-pink via-sun to-mint" animate={{ width: `${Math.min(100, (score / GOAL) * 100)}%` }} />
        </div>

        {balloons.map((b) => (
          <button
            key={b.id}
            type="button"
            aria-label="Pop balloon"
            onPointerDown={(e) => pop(b, e)}
            className={cn('absolute cursor-pointer touch-manipulation p-1', reduce ? '' : 'bottom-0 -mb-28')}
            style={{
              left: `${b.x}%`,
              width: b.size,
              ...(reduce ? { bottom: `${18 + ((b.id * 37) % 55)}%` } : { animation: `balloon-rise ${b.dur}s linear ${b.delay}s infinite` }),
            }}
          >
            <Balloon c={b.color} className="pointer-events-none block h-auto w-full" />
          </button>
        ))}

        <AnimatePresence>
          {pops.map((p) => (
            <motion.span
              key={p.id}
              className="pointer-events-none absolute z-20 font-display text-2xl font-extrabold text-ink"
              style={{ left: p.x, top: p.y }}
              initial={{ scale: 0.4, opacity: 1, x: '-50%', y: '-50%' }}
              animate={{ scale: 1.4, opacity: 0, y: '-140%' }}
              transition={{ duration: 0.6 }}
            >
              POP!
            </motion.span>
          ))}
        </AnimatePresence>

        <AnimatePresence>
          {won && (
            <motion.div
              className="absolute inset-0 z-30 grid place-items-center bg-white/60 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div initial={{ scale: 0.5, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }} className="flex flex-col items-center gap-3 text-center">
                <Star className="w-20" />
                <div className="font-display text-3xl font-extrabold">{t.kids.game.win}</div>
                <button onClick={() => setScore(0)} className="btn-pop h-12 bg-pink px-5 text-white">
                  <RotateCcw className="size-4" /> {t.kids.game.again}
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="sr-only" aria-live="polite">
        {t.kids.game.popped(score)}
      </div>
    </div>
  )
}

export function Kids() {
  const { t } = useI18n()
  return (
    <section id="kids" className="relative overflow-hidden bg-sky px-4 pt-20 pb-20 sm:pt-28">
      {/* wavy top edge */}
      <svg className="absolute inset-x-0 top-0 h-6 w-full text-cream sm:h-10" viewBox="0 0 1200 40" preserveAspectRatio="none" aria-hidden>
        <path d="M0 0 H1200 V18 Q 1150 40 1100 18 T 1000 18 T 900 18 T 800 18 T 700 18 T 600 18 T 500 18 T 400 18 T 300 18 T 200 18 T 100 18 T 0 18 Z" fill="currentColor" />
      </svg>
      <div className="dot-grid pointer-events-none absolute inset-0 opacity-25" style={{ ['--dot' as string]: '#ffffff' }} />

      <div className="relative mx-auto max-w-5xl">
        <SectionHeading kicker={t.kids.kicker} title={t.kids.title} sub={t.kids.sub} kickerColor="bg-sun" />

        {/* characters */}
        <div className="pointer-events-none relative mx-auto mt-6 flex h-36 max-w-md items-end justify-center gap-4 sm:h-44 lg:h-56">
          <motion.div
            className="w-28 origin-bottom sm:w-36 lg:w-44"
            animate={{ rotate: [-5, 5, -5], y: [0, -6, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          >
            <Clown className="h-auto w-full" />
          </motion.div>
          <motion.div
            className="w-24 origin-bottom sm:w-32 lg:w-40"
            animate={{ rotate: [4, -4, 4], y: [0, -10, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
          >
            <Bear className="h-auto w-full" />
          </motion.div>
        </div>

        <div className="mt-2 grid gap-6 lg:grid-cols-[1fr_1.1fr] lg:items-start">
          <ul className="grid grid-cols-2 gap-3 sm:gap-4">
            {t.kids.activities.map((a, i) => {
              const Icon = ACT_ICONS[i]
              return (
                <motion.li
                  key={a}
                  initial={{ opacity: 0, scale: 0.8 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ type: 'spring', stiffness: 220, damping: 14, delay: i * 0.06 }}
                  className={`card-pop flex items-center gap-3 rounded-[1.3rem] p-3.5 ${ACT_COLORS[i]} ${i % 2 ? 'rotate-1' : '-rotate-1'}`}
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl border-2 border-ink bg-paper text-ink">
                    <Icon className="size-5" />
                  </span>
                  <span className="text-[15px] leading-tight font-bold">{a}</span>
                </motion.li>
              )
            })}
          </ul>
          <BalloonGame />
        </div>
      </div>
    </section>
  )
}
