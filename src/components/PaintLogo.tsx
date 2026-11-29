import { useEffect, useMemo, useRef, useState } from 'react'
import { createPaint, type PaintHandle, type PaintOptions } from '../lib/paint'
import { WORDMARK_LETTERS, WORDMARK_STROKE, WORDMARK_VIEWBOX, viewBoxString, wordmarkMaskUri } from '../art/wordmark'
import { cn } from '../lib/utils'

interface Props extends PaintOptions {
  className?: string
  /** "sticker" adds a white border + hard ink shadow, "plain" is just paint */
  variant?: 'sticker' | 'plain' | 'outline'
  interactive?: boolean
  title?: string
}

const ratio = `${WORDMARK_VIEWBOX.w} / ${WORDMARK_VIEWBOX.h}`

function Letters({ stroke, width }: { stroke: string; width: number }) {
  return (
    <>
      {WORDMARK_LETTERS.map((l) => (
        <g key={l.id} transform={`rotate(${l.rotate} ${l.cx} 110)`}>
          <path d={l.d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}
    </>
  )
}

/**
 * The ARYS logo filled with live, scroll-reactive paint.
 * The WebGL canvas is clipped to the letterforms with a CSS mask, so the
 * edges stay razor sharp even though the paint renders at low resolution.
 */
export function PaintLogo({ className, variant = 'sticker', interactive = false, title = 'ARYS', ...paint }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const handle = useRef<PaintHandle | null>(null)
  const [failed, setFailed] = useState(false)
  const mask = useMemo(() => wordmarkMaskUri(), [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const h = createPaint(canvas, paint)
    if (!h) {
      setFailed(true)
      return
    }
    handle.current = h
    return () => {
      h.destroy()
      handle.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !handle.current) return
    const r = e.currentTarget.getBoundingClientRect()
    handle.current.stir((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height, e.type === 'pointerdown' ? 0.9 : 0.06)
  }

  const maskStyle: React.CSSProperties = {
    maskImage: mask,
    WebkitMaskImage: mask,
    maskSize: '100% 100%',
    WebkitMaskSize: '100% 100%',
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
  }

  return (
    <div
      role="img"
      aria-label={title}
      className={cn('relative select-none', className)}
      style={{ aspectRatio: ratio }}
      onPointerMove={interactive ? onPointer : undefined}
      onPointerDown={interactive ? onPointer : undefined}
    >
      {variant !== 'plain' && (
        <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox={viewBoxString} aria-hidden>
          {variant === 'sticker' ? (
            <>
              <g transform="translate(8 9)">
                <Letters stroke="var(--color-ink)" width={WORDMARK_STROKE + 22} />
              </g>
              <Letters stroke="var(--color-ink)" width={WORDMARK_STROKE + 22} />
              <Letters stroke="#fff" width={WORDMARK_STROKE + 15} />
            </>
          ) : (
            <Letters stroke="var(--color-ink)" width={WORDMARK_STROKE + 9} />
          )}
        </svg>
      )}
      <div className="absolute inset-0" style={maskStyle} aria-hidden>
        {failed ? <div className="paint-fallback h-full w-full" /> : <canvas ref={canvasRef} className="block h-full w-full" />}
      </div>
    </div>
  )
}
