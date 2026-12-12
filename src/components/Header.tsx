import { motion, useMotionValueEvent, useScroll } from 'motion/react'
import { useState } from 'react'
import { Home, CalendarDays, Store, Baby, MessageCircleHeart } from 'lucide-react'
import { PaintLogo } from './PaintLogo'
import { BrandIcon } from './BrandIcon'
import { AccountMenu } from './AccountMenu'
import { useI18n } from '../lib/i18n'
import { cn, scrollToId, whatsappUrl } from '../lib/utils'
import { useActiveSection } from '../lib/hooks'

const SECTION_IDS = ['home', 'seasons', 'events', 'kids', 'tents', 'connect', 'faq', 'contact']

function LangToggle({ className }: { className?: string }) {
  const { t, toggle } = useI18n()
  return (
    <button
      onClick={toggle}
      aria-label={t.nav.langLabel}
      className={cn('btn-pop shadow-pop-sm h-10 min-w-12 bg-paper px-3 text-sm', className)}
    >
      <span
        className="text-base leading-none font-bold"
        style={{ fontFamily: t.nav.lang === 'عربي' ? '"Baloo Bhaijaan 2 Variable", sans-serif' : '"Bricolage Grotesque Variable", sans-serif' }}
      >
        {t.nav.lang}
      </span>
    </button>
  )
}

export function Header() {
  const { t } = useI18n()
  const { scrollY } = useScroll()
  const [scrolled, setScrolled] = useState(false)
  const active = useActiveSection(SECTION_IDS)
  useMotionValueEvent(scrollY, 'change', (v) => setScrolled(v > 24))

  const links = [
    { id: 'seasons', label: t.nav.seasons },
    { id: 'events', label: t.nav.events },
    { id: 'kids', label: t.nav.kids },
    { id: 'tents', label: t.nav.tents },
    { id: 'faq', label: t.nav.faq },
    { id: 'contact', label: t.nav.contact },
  ]

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
        <div
          className={cn(
            'mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 rounded-full px-2 ps-4 transition-all duration-300 sm:h-16',
            scrolled ? 'pop-border shadow-pop bg-paper/85 backdrop-blur-md' : 'border-[2.5px] border-transparent',
          )}
        >
          <button onClick={() => scrollToId('top')} aria-label="ARYS — home" className="shrink-0 rounded-full">
            <PaintLogo variant="outline" className="h-8 sm:h-9" resolution={0.9} seed={3.1} />
          </button>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {links.map((l) => (
              <button
                key={l.id}
                onClick={() => scrollToId(l.id)}
                className={cn(
                  'relative rounded-full px-3.5 py-2 text-[15px] font-semibold transition-colors',
                  active === l.id ? 'text-ink' : 'text-ink-soft hover:text-ink',
                )}
              >
                {active === l.id && (
                  <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-full bg-sun" transition={{ type: 'spring', bounce: 0.3, duration: 0.5 }} />
                )}
                {l.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <a
              href={whatsappUrl(t.contact.hello)}
              target="_blank"
              rel="noreferrer"
              aria-label={t.nav.whatsapp}
              className="btn-pop shadow-pop-sm size-10 bg-mint text-ink lg:hidden"
            >
              <BrandIcon name="whatsapp" className="size-[18px]" />
            </a>
            <LangToggle />
            <AccountMenu />
            <button onClick={() => scrollToId('tents')} className="btn-pop hidden h-11 bg-pink px-5 text-[15px] text-white sm:inline-flex">
              {t.nav.bookTent}
            </button>
          </div>
        </div>
      </header>
      <TabBar active={active} />
    </>
  )
}

function TabBar({ active }: { active: string }) {
  const { t } = useI18n()
  const items = [
    { id: 'home', label: t.nav.home, icon: Home, match: ['home'] },
    { id: 'events', label: t.nav.events, icon: CalendarDays, match: ['events', 'seasons'] },
    { id: 'kids', label: t.nav.kids, icon: Baby, match: ['kids'] },
    { id: 'tents', label: t.nav.tents, icon: Store, match: ['tents'] },
    { id: 'contact', label: t.nav.contact, icon: MessageCircleHeart, match: ['connect', 'faq', 'contact'] },
  ]
  return (
    <nav aria-label="Quick" className="pb-safe fixed inset-x-0 bottom-0 z-50 px-3 lg:hidden">
      <div className="pop-border shadow-pop mx-auto flex max-w-md items-stretch justify-between rounded-[1.6rem] bg-paper/90 p-1.5 backdrop-blur-md">
        {items.map(({ id, label, icon: Icon, match }) => {
          const on = match.includes(active)
          return (
            <button
              key={id}
              onClick={() => scrollToId(id === 'home' ? 'top' : id)}
              className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[1.1rem] py-1.5"
              aria-current={on ? 'page' : undefined}
            >
              {on && (
                <motion.span
                  layoutId="tab-pill"
                  className="pop-border absolute inset-0 rounded-[1.1rem] bg-sun"
                  transition={{ type: 'spring', bounce: 0.35, duration: 0.5 }}
                />
              )}
              <Icon className={cn('relative size-[22px] transition-transform', on && '-translate-y-px scale-110')} strokeWidth={2.3} />
              <span className="relative max-w-full truncate px-1 text-[11px] leading-tight font-bold">{label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
