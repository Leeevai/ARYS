/**
 * Tiny WebGL "washed paint" engine.
 *
 * Every <PaintCanvas> registers here. One shared animation loop reads the
 * page scroll, eases it, picks a palette for the current scroll position and
 * renders a domain-warped marbling shader into each visible canvas.
 * Scrolling stirs and re-mixes the paint; scrolling back un-mixes it.
 */

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
uniform float uFlow;
uniform float uStir;
uniform float uScale;
uniform float uSeed;
uniform vec3 uPointer;
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(dot(hash2(i), f), dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
    mix(dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x),
    u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

void main() {
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5) * uScale + uSeed;

  // finger / cursor swirl
  vec2 pp = vec2((uPointer.x - 0.5) * aspect, uPointer.y - 0.5) * uScale + uSeed;
  vec2 d = p - pp;
  float ang = uPointer.z * 2.6 * exp(-dot(d, d) * 1.4);
  float ca = cos(ang);
  float sa = sin(ang);
  p = pp + mat2(ca, -sa, sa, ca) * d;

  float t = uTime * 0.05;
  vec2 q = vec2(
    fbm(p + vec2(0.0, t) + uFlow * 0.55),
    fbm(p + vec2(5.2, 1.3) - t * 0.8 - uFlow * 0.4));
  vec2 r = vec2(
    fbm(p + 3.0 * q + vec2(1.7, 9.2) + 0.15 * t + uFlow * 0.3),
    fbm(p + 3.0 * q + vec2(8.3, 2.8) - 0.12 * t - uFlow * 0.2));
  float f = fbm(p + (3.0 + uStir * 2.0) * r);

  float k = f * 1.25 + 0.5;
  vec3 col = mix(uC0, uC1, smoothstep(0.28, 0.66, k));
  col = mix(col, uC2, smoothstep(0.22, 0.62, length(q) * 1.6));
  float band = r.x * 1.4 + 0.5 + 0.12 * sin(f * 10.0 + t * 3.0);
  col = mix(col, uC3, smoothstep(0.52, 0.86, band));

  // wet-paint sheen + soft pigment pooling
  float sheen = smoothstep(0.18, 0.5, fbm(p * 1.8 + r * 1.6 - t));
  col = mix(col, vec3(1.0), sheen * 0.12);
  col *= 0.92 + 0.08 * smoothstep(-0.4, 0.4, f);

  // paper grain
  float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  col += (g - 0.5) * 0.03;
  gl_FragColor = vec4(col, 1.0);
}`

/* ---------------- palettes (scroll journey) ---------------- */

type RGB = [number, number, number]
type Palette = [RGB, RGB, RGB, RGB]

const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** Festival palettes the logo travels through as you scroll down the page. */
export const PALETTES: Palette[] = [
  ['#ff3c8e', '#ff7a1a', '#ffc83d', '#7c4dff'], // party
  ['#3d5afe', '#1fd1a1', '#ffc83d', '#ff3c8e'], // carnival
  ['#e8344e', '#127a55', '#ffc83d', '#ff8fc2'], // christmas
  ['#2b1e7a', '#f7b733', '#18a999', '#e04fd0'], // ramadan nights
  ['#ff6fb0', '#8fdc3c', '#a98bff', '#ffd23f'], // spring
  ['#ff7a1a', '#22a7ff', '#ffd23f', '#ff3c8e'], // summer
  ['#ff3c8e', '#7c4dff', '#1fd1a1', '#ffc83d'], // finale
].map((p) => p.map(hex) as Palette)

// sRGB <-> OKLab so palette blends stay vivid instead of turning muddy
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

function rgbToOklab([r, g, b]: RGB): RGB {
  const lr = toLinear(r), lg = toLinear(g), lb = toLinear(b)
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function oklabToRgb([L, a, b]: RGB): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  return [
    clamp(toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    clamp(toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    clamp(toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  ]
}

const LAB_PALETTES = PALETTES.map((p) => p.map(rgbToOklab) as Palette)

function paletteAt(progress: number): Palette {
  const pos = Math.min(0.9999, Math.max(0, progress)) * (LAB_PALETTES.length - 1)
  const i = Math.floor(pos)
  const raw = pos - i
  const f = raw * raw * (3 - 2 * raw)
  const a = LAB_PALETTES[i]
  const b = LAB_PALETTES[Math.min(i + 1, LAB_PALETTES.length - 1)]
  return a.map((c, k) =>
    oklabToRgb([c[0] + (b[k][0] - c[0]) * f, c[1] + (b[k][1] - c[1]) * f, c[2] + (b[k][2] - c[2]) * f]),
  ) as Palette
}

/** CSS colours for the current palette, handy for non-WebGL accents. */
export function currentPaletteCss(): string[] {
  return paletteAt(scrollState.progress).map(
    ([r, g, b]) => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`,
  )
}

/* ---------------- shared scroll state ---------------- */

export const scrollState = {
  y: 0,
  progress: 0,
  flow: 0,
  stir: 0,
}

let lastY = typeof window !== 'undefined' ? window.scrollY : 0

function updateScroll() {
  const y = window.scrollY
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
  const target = y / max
  scrollState.progress += (target - scrollState.progress) * 0.07
  scrollState.y += (y - scrollState.y) * 0.08
  scrollState.flow = scrollState.y / Math.max(400, window.innerHeight)
  const v = Math.abs(y - lastY)
  lastY = y
  scrollState.stir += (Math.min(1, v / 60) - scrollState.stir) * 0.06
}

/* ---------------- instances ---------------- */

export interface PaintOptions {
  /** pattern zoom; larger = busier marbling */
  scale?: number
  /** render resolution relative to CSS pixels (paint is soft, so < 1 is fine) */
  resolution?: number
  /** random-ish offset so two logos don't look identical */
  seed?: number
}

interface Instance {
  canvas: HTMLCanvasElement
  gl: WebGLRenderingContext
  program: WebGLProgram
  loc: Record<string, WebGLUniformLocation | null>
  visible: boolean
  opts: Required<PaintOptions>
  pointer: { x: number; y: number; s: number; target: number }
}

const instances = new Set<Instance>()
let rafId = 0
const start = performance.now()
const reducedMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s)
    gl.deleteShader(s)
    throw new Error(`Shader compile failed: ${log}`)
  }
  return s
}

function setup(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    powerPreference: 'low-power',
    preserveDrawingBuffer: false,
  })
  if (!gl) return null
  const program = gl.createProgram()!
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT))
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const aPos = gl.getAttribLocation(program, 'aPos')
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)
  const names = ['uRes', 'uTime', 'uFlow', 'uStir', 'uScale', 'uSeed', 'uPointer', 'uC0', 'uC1', 'uC2', 'uC3']
  const loc: Instance['loc'] = {}
  for (const n of names) loc[n] = gl.getUniformLocation(program, n)
  return { gl, program, loc }
}

function frame() {
  rafId = requestAnimationFrame(frame)
  updateScroll()
  const pal = paletteAt(scrollState.progress)
  const time = reducedMotion ? 12 : (performance.now() - start) / 1000
  const dpr = Math.min(window.devicePixelRatio || 1, 2)

  for (const inst of instances) {
    // ease pointer swirl strength
    inst.pointer.s += (inst.pointer.target - inst.pointer.s) * 0.08
    inst.pointer.target *= 0.96
    if (!inst.visible) continue
    const { canvas, gl, loc, opts } = inst
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr * opts.resolution))
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr * opts.resolution))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    gl.viewport(0, 0, w, h)
    gl.uniform2f(loc.uRes, w, h)
    gl.uniform1f(loc.uTime, time)
    gl.uniform1f(loc.uFlow, scrollState.flow)
    gl.uniform1f(loc.uStir, scrollState.stir)
    gl.uniform1f(loc.uScale, opts.scale)
    gl.uniform1f(loc.uSeed, opts.seed)
    gl.uniform3f(loc.uPointer, inst.pointer.x, inst.pointer.y, inst.pointer.s)
    gl.uniform3fv(loc.uC0, pal[0])
    gl.uniform3fv(loc.uC1, pal[1])
    gl.uniform3fv(loc.uC2, pal[2])
    gl.uniform3fv(loc.uC3, pal[3])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

function ensureLoop() {
  if (!rafId && instances.size) rafId = requestAnimationFrame(frame)
}

function stopLoopIfIdle() {
  if (!instances.size && rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
}

export interface PaintHandle {
  stir: (x: number, y: number, strength?: number) => void
  destroy: () => void
}

/** Attach the paint shader to a canvas. Returns null if WebGL isn't available. */
export function createPaint(canvas: HTMLCanvasElement, options: PaintOptions = {}): PaintHandle | null {
  let ctx: ReturnType<typeof setup> = null
  try {
    ctx = setup(canvas)
  } catch {
    ctx = null
  }
  if (!ctx) return null

  const inst: Instance = {
    canvas,
    ...ctx,
    visible: true,
    opts: { scale: 1.6, resolution: 0.6, seed: 0, ...options },
    pointer: { x: 0.5, y: 0.5, s: 0, target: 0 },
  }
  instances.add(inst)

  const io = new IntersectionObserver(([entry]) => {
    inst.visible = entry.isIntersecting
  })
  io.observe(canvas)

  const onLost = (e: Event) => {
    e.preventDefault()
    inst.visible = false
  }
  const onRestored = () => {
    const again = setup(canvas)
    if (again) Object.assign(inst, again, { visible: true })
  }
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)
  ensureLoop()

  return {
    stir(x, y, strength = 1) {
      inst.pointer.x = x
      inst.pointer.y = y
      inst.pointer.target = Math.min(1.4, inst.pointer.target + strength)
    },
    destroy() {
      io.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      instances.delete(inst)
      stopLoopIfIdle()
    },
  }
}
