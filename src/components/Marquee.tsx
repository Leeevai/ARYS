import { motion, useScroll, useVelocity, useSpring, useTransform } from 'motion/react'
import { useI18n } from '../lib/i18n'
import { cn } from '../lib/utils'
import { Sparkle } from '../art/Stickers'

function Tape({ items, className, reverse, speed = 38 }: { items: string[]; className?: string; reverse?: boolean; speed?: number }) {
  const { dir } = useI18n()
  const rtl = dir === 'rtl'
  const anim = (reverse ? !rtl : rtl) ? 'marquee-x-rev' : 'marquee-x'
  const row = (
    <div className="flex shrink-0 items-center" aria-hidden>
      {items.map((it, i) => (
        <span key={i} className="flex items-center">
          <span className="px-4 font-display text-[1.6rem] font-extrabold tracking-tight whitespace-nowrap uppercase sm:px-6 sm:text-4xl rtl:tracking-normal rtl:normal-case">
            {it}
          </span>
          <Sparkle className="size-6 shrink-0 sm:size-8" c={i % 2 ? '#fff06a' : '#ffffff'} />
        </span>
      ))}
    </div>
  )
  return (
    <div className={cn('pop-border flex overflow-hidden py-2.5 sm:py-3.5', className)} dir="ltr">
      <div
        className="flex w-max"
        style={{ animation: `${anim} ${speed}s linear infinite` }}
      >
        {row}
        {row}
      </div>
    </div>
  )
}

export function Marquee() {
  const { t } = useI18n()
  const { scrollY } = useScroll()
  const v = useSpring(useVelocity(scrollY), { damping: 40, stiffness: 300 })
  const skew = useTransform(v, [-2000, 0, 2000], [4, 0, -4])
  const items = t.marquee
  return (
    <div className="relative z-10 -my-4 overflow-x-clip py-10" aria-label={items.join(' · ')}>
      <motion.div style={{ skewY: skew }}>
        <Tape items={items} className="-mx-4 -rotate-2 bg-pink text-white" />
        <Tape items={[...items].reverse()} reverse speed={46} className="relative -mx-4 -mt-3 rotate-[1.5deg] bg-sun text-ink" />
      </motion.div>
    </div>
  )
}
