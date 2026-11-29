import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { WORDMARK_LETTERS, WORDMARK_STROKE, viewBoxString } from '../art/wordmark'

const COLORS = ['#ff3c8e', '#ffc83d', '#1fd1a1', '#47b8ff']
const KEY = 'arys-intro-seen'

function shouldShow() {
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    return !sessionStorage.getItem(KEY)
  } catch {
    return true
  }
}

/** A quick "paint the logo" intro, shown once per browser session. */
export function Loader() {
  const [show, setShow] = useState(shouldShow)
  useEffect(() => {
    if (!show) return
    try {
      sessionStorage.setItem(KEY, '1')
    } catch {
      /* ignore */
    }
    const id = setTimeout(() => setShow(false), 1650)
    return () => clearTimeout(id)
  }, [show])

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-0 z-[100] grid place-items-center bg-ink"
          initial={{ clipPath: 'circle(150% at 50% 50%)' }}
          exit={{ clipPath: 'circle(0% at 50% 45%)' }}
          transition={{ duration: 0.75, ease: [0.76, 0, 0.24, 1] }}
          onClick={() => setShow(false)}
        >
          <svg viewBox={viewBoxString} className="w-[min(78vw,620px)] overflow-visible" aria-hidden>
            {WORDMARK_LETTERS.map((l, i) => (
              <g key={l.id} transform={`rotate(${l.rotate} ${l.cx} 110)`}>
                <motion.path
                  d={l.d}
                  fill="none"
                  stroke={COLORS[i]}
                  strokeWidth={WORDMARK_STROKE}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.55, delay: 0.1 + i * 0.16, ease: [0.65, 0, 0.35, 1] }}
                />
              </g>
            ))}
          </svg>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
