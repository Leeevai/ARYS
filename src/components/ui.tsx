import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { cn } from '../lib/utils'

export function Reveal({
  children,
  className,
  delay = 0,
  y = 28,
  as = 'div',
}: {
  children: ReactNode
  className?: string
  delay?: number
  y?: number
  as?: 'div' | 'li' | 'section'
}) {
  const reduce = useReducedMotion()
  const M = motion[as]
  return (
    <M
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      transition={{ duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </M>
  )
}

export function Kicker({ children, className, color = 'bg-sun' }: { children: ReactNode; className?: string; color?: string }) {
  return (
    <span
      className={cn(
        'pop-border shadow-pop-sm inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-bold tracking-wide uppercase rtl:tracking-normal',
        color,
        className,
      )}
    >
      <span className="size-2 rounded-full bg-current opacity-80" />
      {children}
    </span>
  )
}

export function SectionHeading({
  kicker,
  title,
  sub,
  kickerColor,
  className,
  align = 'center',
  light = false,
}: {
  kicker: string
  title: string
  sub?: string
  kickerColor?: string
  className?: string
  align?: 'center' | 'start'
  light?: boolean
}) {
  const reduce = useReducedMotion()
  const words = title.split(' ')
  return (
    <div className={cn('flex flex-col gap-4', align === 'center' ? 'items-center text-center' : 'items-start text-start', className)}>
      <Reveal>
        <Kicker color={kickerColor}>{kicker}</Kicker>
      </Reveal>
      <motion.h2
        initial={reduce ? false : 'hidden'}
        whileInView="show"
        viewport={{ once: true, margin: '0px 0px -8% 0px' }}
        className={cn(
          'font-display text-[clamp(2.3rem,9vw,5rem)] leading-[0.95] font-extrabold tracking-[-0.03em] rtl:leading-[1.15] rtl:tracking-normal',
          light ? 'text-paper' : 'text-ink',
        )}
      >
        {words.map((w, i) => (
          <span key={i} className="inline-block overflow-hidden pb-[0.08em] align-bottom">
            <motion.span
              className="inline-block"
              variants={{
                hidden: { y: '110%', rotate: 6 },
                show: { y: '0%', rotate: 0, transition: { duration: 0.8, delay: 0.05 * i, ease: [0.16, 1, 0.3, 1] } },
              }}
            >
              {w}
              {i < words.length - 1 ? '\u00a0' : ''}
            </motion.span>
          </span>
        ))}
      </motion.h2>
      {sub && (
        <Reveal delay={0.15}>
          <p className={cn('max-w-xl text-base sm:text-lg', light ? 'text-paper/75' : 'text-ink-soft')}>{sub}</p>
        </Reveal>
      )}
    </div>
  )
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border-2 border-ink/90 px-3 py-1 text-[13px] font-semibold', className)}>
      {children}
    </span>
  )
}
