import { useEffect, useState } from 'react'
import confetti from 'canvas-confetti'

export const FESTIVAL_COLORS = ['#ff3c8e', '#ff7a1a', '#ffc83d', '#1fd1a1', '#47b8ff', '#7c4dff']

/** Ticking "now" for countdowns. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatches(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return matches
}

/** Which section is in the middle of the screen (for nav highlighting). */
export function useActiveSection(ids: string[]) {
  const [active, setActive] = useState(ids[0])
  useEffect(() => {
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[]
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id)
      },
      { rootMargin: '-45% 0px -50% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [ids])
  return active
}

/** Confetti burst from a screen point (defaults to centre). */
export function burst(x = 0.5, y = 0.5, opts: confetti.Options = {}) {
  confetti({
    particleCount: 60,
    spread: 70,
    startVelocity: 32,
    gravity: 0.9,
    scalar: 0.9,
    ticks: 160,
    origin: { x, y },
    colors: FESTIVAL_COLORS,
    disableForReducedMotion: true,
    zIndex: 90,
    ...opts,
  })
}

export function burstFromElement(el: Element | null, opts: confetti.Options = {}) {
  if (!el) return burst(0.5, 0.5, opts)
  const r = el.getBoundingClientRect()
  burst((r.left + r.width / 2) / window.innerWidth, (r.top + r.height / 2) / window.innerHeight, opts)
}

export function bigCelebration() {
  const end = Date.now() + 900
  const frame = () => {
    confetti({ particleCount: 6, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors: FESTIVAL_COLORS, disableForReducedMotion: true, zIndex: 90 })
    confetti({ particleCount: 6, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors: FESTIVAL_COLORS, disableForReducedMotion: true, zIndex: 90 })
    if (Date.now() < end) requestAnimationFrame(frame)
  }
  frame()
}
