/**
 * ARYS wordmark — a hand-built, stroke-based bubble logo.
 * Every letter is a centre-line path drawn with a fat round stroke, which
 * makes outlines, sticker borders and "draw-on" animations trivial.
 */
export const WORDMARK_VIEWBOX = { x: -40, y: -14, w: 696, h: 250 }
export const WORDMARK_STROKE = 34

export const WORDMARK_LETTERS = [
  { id: 'A', d: 'M4 190 L70 30 L136 190 M32 142 H108', rotate: -5, cx: 70 },
  { id: 'R', d: 'M186 190 V30 H230 C288 30 288 112 230 112 H186 M230 112 L286 190', rotate: 4, cx: 236 },
  { id: 'Y', d: 'M336 30 L392 112 L448 30 M392 112 V190', rotate: -3, cx: 392 },
  {
    id: 'S',
    d: 'M594 60 C586 38 566 30 546 30 C520 30 502 46 502 68 C502 92 524 100 548 108 C574 116 596 124 596 150 C596 176 574 190 546 190 C522 190 504 180 496 160',
    rotate: 6,
    cx: 546,
  },
] as const

export const viewBoxString = `${WORDMARK_VIEWBOX.x} ${WORDMARK_VIEWBOX.y} ${WORDMARK_VIEWBOX.w} ${WORDMARK_VIEWBOX.h}`

function lettersMarkup(stroke: string, width: number) {
  return WORDMARK_LETTERS.map(
    (l) =>
      `<g transform="rotate(${l.rotate} ${l.cx} 110)"><path d="${l.d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/></g>`,
  ).join('')
}

/** Data-URI SVG of the wordmark, used as a CSS mask over the paint canvas. */
export function wordmarkMaskUri(width = WORDMARK_STROKE) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBoxString}">${lettersMarkup('#000', width)}</svg>`
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`
}
