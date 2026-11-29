import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import type { ComponentType, PointerEvent } from 'react'
import { useI18n } from '../lib/i18n'
import { SectionHeading } from '../components/ui'
import { cn } from '../lib/utils'
import * as S from '../art/Stickers'

type Art = ComponentType<{ className?: string; c?: string; c2?: string }>

const TILES: Record<string, { bg: string; fg?: string; span: string; art: Art[]; artCls: string }> = {
  food: { bg: '#ffc83d', span: 'col-span-2 lg:col-span-2 lg:row-span-2', art: [S.IceCream, S.CottonCandy, S.Lollipop], artCls: 'w-[30%] max-w-36' },
  makers: { bg: '#1fd1a1', span: 'col-span-1', art: [S.Gift], artCls: 'w-[52%] max-w-28' },
  kids: { bg: '#47b8ff', span: 'col-span-1', art: [S.Balloon], artCls: 'w-[46%] max-w-24' },
  stage: { bg: '#7c4dff', fg: '#fff', span: 'col-span-2 lg:col-span-2', art: [S.MusicNote, S.Star], artCls: 'w-[22%] max-w-28' },
  workshops: { bg: '#ff8fc2', span: 'col-span-1 lg:col-span-2', art: [S.Lantern], artCls: 'w-[46%] max-w-24' },
  lights: { bg: '#ff7a1a', span: 'col-span-1 lg:col-span-2', art: [S.Sparkle], artCls: 'w-[46%] max-w-24' },
}

function Tile({ id, title, desc, index }: { id: string; title: string; desc: string; index: number }) {
  const cfg = TILES[id]
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [7, -7]), { stiffness: 200, damping: 18 })
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-9, 9]), { stiffness: 200, damping: 18 })
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    mx.set((e.clientX - r.left) / r.width - 0.5)
    my.set((e.clientY - r.top) / r.height - 0.5)
  }
  const reset = () => {
    mx.set(0)
    my.set(0)
  }
  const big = id === 'food'
  return (
    <motion.div
      className={cn('[perspective:900px]', cfg.span)}
      initial={{ opacity: 0, y: 40, rotate: index % 2 ? 3 : -3 }}
      whileInView={{ opacity: 1, y: 0, rotate: 0 }}
      viewport={{ once: true, margin: '-8% 0px' }}
      transition={{ type: 'spring', stiffness: 160, damping: 18, delay: (index % 3) * 0.08 }}
    >
      <motion.div
        onPointerMove={onMove}
        onPointerLeave={reset}
        style={{ rotateX: rx, rotateY: ry, background: cfg.bg, color: cfg.fg ?? '#1e1030' }}
        className={cn(
          'group card-pop relative flex h-full flex-col justify-between overflow-hidden p-4 [transform-style:preserve-3d] sm:p-6',
          big ? 'min-h-[300px] lg:min-h-[420px]' : 'min-h-[210px]',
        )}
      >
        <div className="dot-grid pointer-events-none absolute inset-0 opacity-20" style={{ ['--dot' as string]: cfg.fg ?? '#1e1030' }} />
        <div className={cn('relative flex gap-2 [transform:translateZ(40px)]', big ? 'justify-start' : 'justify-end')}>
          {cfg.art.map((A, i) => (
            <div
              key={i}
              className={cn(cfg.artCls, 'transition-transform duration-500 ease-[var(--ease-bounce)] group-hover:-translate-y-2 group-hover:rotate-[8deg]')}
              style={{ transitionDelay: `${i * 60}ms` }}
            >
              <div className="animate-float" style={{ animationDelay: `${i * -1.3 - index}s` }}>
                <A className="block h-auto w-full" />
              </div>
            </div>
          ))}
        </div>
        <div className="relative [transform:translateZ(30px)]">
          <h3 className={cn('font-display leading-[0.98] font-extrabold tracking-tight rtl:leading-snug rtl:tracking-normal', big ? 'text-[clamp(2rem,8vw,3.4rem)]' : 'text-[1.45rem] sm:text-2xl')}>
            {title}
          </h3>
          <p className={cn('mt-1.5 leading-snug opacity-85', big ? 'max-w-sm text-base sm:text-lg' : 'text-[13.5px] sm:text-[15px]')}>{desc}</p>
        </div>
      </motion.div>
    </motion.div>
  )
}

export function Experience() {
  const { t } = useI18n()
  return (
    <section id="experience" className="relative px-4 pt-16 pb-16 sm:pt-24">
      <SectionHeading kicker={t.experience.kicker} title={t.experience.title} kickerColor="bg-orange text-white" />
      <div className="mx-auto mt-10 grid max-w-5xl auto-rows-auto grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
        {t.experience.tiles.map((tile, i) => (
          <Tile key={tile.id} id={tile.id} title={tile.title} desc={tile.desc} index={i} />
        ))}
      </div>
    </section>
  )
}
