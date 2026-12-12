/* Hand-built festival sticker illustrations. Flat colour + ink outline. */
import type { SVGProps } from 'react'

const INK = '#1e1030'
type P = SVGProps<SVGSVGElement> & { c?: string; c2?: string }

const base = (p: P) => {
  const { c: _c, c2: _c2, ...rest } = p
  void _c
  void _c2
  return { viewBox: '0 0 100 100', fill: 'none', stroke: INK, strokeWidth: 3.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const, ...rest }
}

export function Balloon(p: P) {
  const c = p.c ?? '#ff3c8e'
  return (
    <svg {...base(p)}>
      <path d="M50 70 C 44 80, 58 86, 50 98" strokeWidth={2.5} />
      <path d="M50 8 C 28 8, 18 26, 20 40 C 22 56, 38 68, 50 70 C 62 68, 78 56, 80 40 C 82 26, 72 8, 50 8 Z" fill={c} />
      <path d="M44 70 L56 70 L52 76 L48 76 Z" fill={c} />
      <path d="M33 26 C 36 19, 42 16, 47 16" stroke="#fff" strokeWidth={5} opacity={0.85} />
    </svg>
  )
}

export function Star(p: P) {
  const c = p.c ?? '#ffc83d'
  return (
    <svg {...base(p)}>
      <path
        d="M50 8 L61 36 L91 38 L68 57 L76 87 L50 70 L24 87 L32 57 L9 38 L39 36 Z"
        fill={c}
        strokeWidth={4}
      />
      <path d="M42 30 L46 22" stroke="#fff" strokeWidth={4} opacity={0.8} />
    </svg>
  )
}

export function Sparkle(p: P) {
  const c = p.c ?? '#fff06a'
  return (
    <svg {...base(p)}>
      <path d="M50 6 C 54 36, 64 46, 94 50 C 64 54, 54 64, 50 94 C 46 64, 36 54, 6 50 C 36 46, 46 36, 50 6 Z" fill={c} />
    </svg>
  )
}

export function Lantern(p: P) {
  const c = p.c ?? '#f7b733'
  const glass = p.c2 ?? '#fff06a'
  return (
    <svg {...base(p)}>
      <circle cx="50" cy="8" r="5" />
      <path d="M50 13 V18" />
      <path d="M34 30 C 38 20, 62 20, 66 30 Z" fill={c} />
      <path d="M30 30 H70 L74 36 H26 Z" fill={c} />
      <path d="M30 36 H70 L64 74 H36 Z" fill={glass} />
      <path d="M50 36 V74 M40 36 L43 74 M60 36 L57 74" strokeWidth={2.5} />
      <path d="M34 50 H66" strokeWidth={2.5} />
      <path d="M34 74 H66 L60 84 H40 Z" fill={c} />
      <path d="M45 84 L50 94 L55 84" fill={c} />
      <circle cx="50" cy="56" r="6" fill="#ff7a1a" stroke="none" opacity={0.75} />
    </svg>
  )
}

export function Crescent(p: P) {
  const c = p.c ?? '#ffc83d'
  return (
    <svg {...base(p)}>
      <path d="M62 10 A 40 40 0 1 0 90 66 A 32 32 0 1 1 62 10 Z" fill={c} />
      <path d="M78 22 L80 28 L86 30 L80 32 L78 38 L76 32 L70 30 L76 28 Z" fill="#fff" strokeWidth={2} />
    </svg>
  )
}

export function Ornament(p: P) {
  const c = p.c ?? '#e8344e'
  const c2 = p.c2 ?? '#ffc83d'
  return (
    <svg {...base(p)}>
      <path d="M50 4 C 44 4, 44 12, 50 12 C 56 12, 56 4, 50 4" strokeWidth={2.5} />
      <rect x="41" y="12" width="18" height="11" rx="2" fill={c2} />
      <circle cx="50" cy="60" r="36" fill={c} />
      <path d="M16 52 C 30 44, 70 44, 84 52 M16 68 C 30 76, 70 76, 84 68" stroke={c2} strokeWidth={6} />
      <path d="M16 52 C 30 44, 70 44, 84 52 M16 68 C 30 76, 70 76, 84 68" strokeWidth={2} />
      <path d="M30 36 C 34 30, 40 28, 44 28" stroke="#fff" strokeWidth={5} opacity={0.8} />
    </svg>
  )
}

export function Gift(p: P) {
  const c = p.c ?? '#1fd1a1'
  const c2 = p.c2 ?? '#ff3c8e'
  return (
    <svg {...base(p)}>
      <rect x="16" y="42" width="68" height="50" rx="4" fill={c} />
      <rect x="10" y="30" width="80" height="16" rx="4" fill={c} />
      <path d="M43 30 H57 V92 H43 Z" fill={c2} />
      <path d="M50 30 C 40 12, 22 16, 30 28 C 34 32, 44 30, 50 30 Z" fill={c2} />
      <path d="M50 30 C 60 12, 78 16, 70 28 C 66 32, 56 30, 50 30 Z" fill={c2} />
    </svg>
  )
}

export function CottonCandy(p: P) {
  const c = p.c ?? '#ff8fc2'
  return (
    <svg {...base(p)}>
      <path d="M42 58 L50 96 L58 58 Z" fill="#fff06a" />
      <path d="M45 66 L55 66 M47 76 L53 76" strokeWidth={2.5} />
      <path
        d="M30 58 C 18 58, 14 44, 24 38 C 20 26, 34 18, 42 24 C 46 12, 64 12, 66 24 C 76 20, 86 32, 78 42 C 88 48, 82 62, 70 58 Z"
        fill={c}
      />
      <path d="M36 34 C 40 30, 46 30, 48 32" stroke="#fff" strokeWidth={4} opacity={0.8} />
    </svg>
  )
}

export function FerrisWheel(p: P) {
  const c = p.c ?? '#47b8ff'
  return (
    <svg {...base(p)}>
      <path d="M50 46 L30 94 M50 46 L70 94 M24 94 H76" strokeWidth={4} />
      <circle cx="50" cy="44" r="34" fill="#fff" />
      <circle cx="50" cy="44" r="34" stroke={c} strokeWidth={6} />
      <circle cx="50" cy="44" r="34" />
      <path d="M50 10 V78 M16 44 H84 M26 20 L74 68 M74 20 L26 68" strokeWidth={2.5} />
      {[
        [50, 10, '#ff3c8e'],
        [84, 44, '#ffc83d'],
        [50, 78, '#1fd1a1'],
        [16, 44, '#7c4dff'],
        [74, 20, '#ff7a1a'],
        [26, 68, '#ff7a1a'],
        [26, 20, '#47b8ff'],
        [74, 68, '#e8344e'],
      ].map(([x, y, f], i) => (
        <rect key={i} x={(x as number) - 6} y={(y as number) - 3} width="12" height="10" rx="3" fill={f as string} strokeWidth={2.5} />
      ))}
      <circle cx="50" cy="44" r="5" fill={INK} />
    </svg>
  )
}

export function Snowflake(p: P) {
  const c = p.c ?? '#ffffff'
  return (
    <svg {...base(p)}>
      <g stroke={INK} strokeWidth={9}>
        <path d="M50 8 V92 M14 29 L86 71 M14 71 L86 29" />
      </g>
      <g stroke={c} strokeWidth={4.5}>
        <path d="M50 8 V92 M14 29 L86 71 M14 71 L86 29" />
        <path d="M40 14 L50 24 L60 14 M40 86 L50 76 L60 86 M18 42 L30 36 L26 22 M82 58 L70 64 L74 78 M18 58 L30 64 L26 78 M82 42 L70 36 L74 22" />
      </g>
    </svg>
  )
}

export function Flower(p: P) {
  const c = p.c ?? '#ff8fc2'
  const c2 = p.c2 ?? '#ffc83d'
  return (
    <svg {...base(p)}>
      {[0, 60, 120, 180, 240, 300].map((r) => (
        <ellipse key={r} cx="50" cy="26" rx="14" ry="20" fill={c} transform={`rotate(${r} 50 50)`} />
      ))}
      <circle cx="50" cy="50" r="13" fill={c2} />
      <circle cx="46" cy="47" r="3" fill="#fff" stroke="none" />
    </svg>
  )
}

export function Sun(p: P) {
  const c = p.c ?? '#ffc83d'
  return (
    <svg {...base(p)}>
      {Array.from({ length: 12 }).map((_, i) => (
        <path key={i} d="M50 4 L55 18 L45 18 Z" fill="#ff7a1a" transform={`rotate(${i * 30} 50 50)`} strokeWidth={2.5} />
      ))}
      <circle cx="50" cy="50" r="27" fill={c} />
      <circle cx="41" cy="46" r="3" fill={INK} stroke="none" />
      <circle cx="59" cy="46" r="3" fill={INK} stroke="none" />
      <path d="M40 57 C 45 64, 55 64, 60 57" />
      <circle cx="35" cy="55" r="4" fill="#ff8fc2" stroke="none" opacity={0.8} />
      <circle cx="65" cy="55" r="4" fill="#ff8fc2" stroke="none" opacity={0.8} />
    </svg>
  )
}

export function IceCream(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M30 52 L50 96 L70 52 Z" fill="#ffb84d" />
      <path d="M38 60 L58 80 M48 56 L64 70 M60 56 L44 88 M36 58 L52 92" strokeWidth={2} />
      <circle cx="40" cy="44" r="14" fill={p.c ?? '#ff8fc2'} />
      <circle cx="60" cy="44" r="14" fill={p.c2 ?? '#a8e94f'} />
      <circle cx="50" cy="28" r="15" fill="#fff6e0" />
      <circle cx="50" cy="12" r="5" fill="#e8344e" />
      <path d="M52 8 C 54 4, 58 3, 60 4" strokeWidth={2.5} />
    </svg>
  )
}

export function MusicNote(p: P) {
  const c = p.c ?? '#7c4dff'
  return (
    <svg {...base(p)}>
      <path d="M38 76 V22 L82 12 V66" strokeWidth={6} stroke={INK} />
      <path d="M38 22 L82 12 V26 L38 36 Z" fill={c} />
      <ellipse cx="28" cy="78" rx="14" ry="11" fill={c} transform="rotate(-18 28 78)" />
      <ellipse cx="72" cy="68" rx="14" ry="11" fill={c} transform="rotate(-18 72 68)" />
    </svg>
  )
}

export function Lollipop(p: P) {
  const c = p.c ?? '#ff3c8e'
  return (
    <svg {...base(p)}>
      <path d="M50 60 V96" strokeWidth={7} />
      <path d="M50 60 V96" stroke="#fff" strokeWidth={3} />
      <circle cx="50" cy="36" r="28" fill="#fff" />
      <path d="M50 36 m0 -4 a4 4 0 1 1 -4 4 a8 8 0 1 1 8 8 a12 12 0 1 1 -12 -12 a16 16 0 1 1 16 16 a20 20 0 1 1 -20 -20 a24 24 0 0 1 24 22" stroke={c} strokeWidth={6} />
      <circle cx="50" cy="36" r="28" />
    </svg>
  )
}

export function CandyCane(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M40 94 V36 C 40 14, 72 14, 72 36 V42" strokeWidth={17} />
      <path d="M40 94 V36 C 40 14, 72 14, 72 36 V42" stroke="#fff" strokeWidth={11} strokeLinecap="butt" />
      <path d="M40 94 V36 C 40 14, 72 14, 72 36 V42" stroke={p.c ?? '#e8344e'} strokeWidth={11} strokeDasharray="7 7" strokeLinecap="butt" />
    </svg>
  )
}

export function Tent(p: P) {
  const c = p.c ?? '#ff3c8e'
  const c2 = p.c2 ?? '#fff'
  return (
    <svg {...base(p)}>
      <path d="M50 6 V14" />
      <path d="M50 6 L62 9 L50 12" fill="#ffc83d" strokeWidth={2.5} />
      <path d="M50 14 L10 44 H90 Z" fill={c2} />
      <path d="M50 14 L22 44 H36 Z M50 14 L50 44 H64 Z M50 14 L78 44 H90 Z" fill={c} strokeWidth={2.5} />
      <path d="M10 44 Q 16 54, 23 44 Q 30 54, 36 44 Q 43 54, 50 44 Q 57 54, 64 44 Q 70 54, 77 44 Q 84 54, 90 44" fill={c} />
      <path d="M16 50 V92 H84 V50" fill={c2} />
      <path d="M38 92 V66 C 38 56, 62 56, 62 66 V92" fill="#ffc83d" />
      <path d="M8 92 H92" strokeWidth={4} />
    </svg>
  )
}

export function Tree(p: P) {
  const c = p.c ?? '#127a55'
  return (
    <svg {...base(p)}>
      <path d="M50 12 L74 42 H64 L80 62 H68 L84 82 H16 L32 62 H20 L36 42 H26 Z" fill={c} />
      <path d="M36 58 Q 50 64, 66 54 M30 74 Q 50 80, 72 70" stroke="#ffc83d" strokeWidth={4} />
      <path d="M36 58 Q 50 64, 66 54 M30 74 Q 50 80, 72 70" strokeWidth={1.5} />
      <rect x="44" y="82" width="12" height="10" fill="#8a4b2a" />
      <path d="M50 2 L53 9 L60 10 L55 15 L56 22 L50 18 L44 22 L45 15 L40 10 L47 9 Z" fill="#ffc83d" strokeWidth={2.5} />
      <circle cx="42" cy="48" r="3.5" fill="#ff3c8e" strokeWidth={2} />
      <circle cx="60" cy="66" r="3.5" fill="#47b8ff" strokeWidth={2} />
      <circle cx="40" cy="70" r="3.5" fill="#fff" strokeWidth={2} />
    </svg>
  )
}

export function Butterfly(p: P) {
  const c = p.c ?? '#7c4dff'
  const c2 = p.c2 ?? '#ff8fc2'
  return (
    <svg {...base(p)}>
      <path d="M50 46 C 36 20, 8 18, 12 40 C 14 52, 34 54, 48 50 Z" fill={c} />
      <path d="M50 46 C 64 20, 92 18, 88 40 C 86 52, 66 54, 52 50 Z" fill={c} />
      <path d="M48 52 C 34 56, 20 72, 32 80 C 42 86, 48 70, 50 58 Z" fill={c2} />
      <path d="M52 52 C 66 56, 80 72, 68 80 C 58 86, 52 70, 50 58 Z" fill={c2} />
      <path d="M50 36 V74" strokeWidth={6} />
      <path d="M50 36 C 46 26, 40 22, 36 22 M50 36 C 54 26, 60 22, 64 22" strokeWidth={2.5} />
    </svg>
  )
}

export function Mask(p: P) {
  // drama / party mask
  const c = p.c ?? '#ffc83d'
  return (
    <svg {...base(p)}>
      <path d="M8 36 C 22 28, 40 32, 50 38 C 60 32, 78 28, 92 36 C 92 58, 80 70, 66 68 C 58 66, 54 58, 50 58 C 46 58, 42 66, 34 68 C 20 70, 8 58, 8 36 Z" fill={c} />
      <ellipse cx="31" cy="48" rx="9" ry="6" fill={INK} />
      <ellipse cx="69" cy="48" rx="9" ry="6" fill={INK} />
      <path d="M92 36 C 96 26, 92 16, 84 12" stroke="#ff3c8e" strokeWidth={5} />
    </svg>
  )
}

export function PartyHat(p: P) {
  const c = p.c ?? '#7c4dff'
  return (
    <svg {...base(p)}>
      <path d="M50 10 L80 86 H20 Z" fill={c} />
      <path d="M38 40 L60 46 M30 62 L70 70" stroke="#ffc83d" strokeWidth={7} />
      <path d="M38 40 L60 46 M30 62 L70 70" strokeWidth={2} opacity={0} />
      <path d="M16 86 Q 24 94, 32 86 Q 40 94, 50 86 Q 60 94, 68 86 Q 76 94, 84 86" fill="#ff3c8e" />
      <circle cx="50" cy="10" r="7" fill="#ffc83d" />
    </svg>
  )
}

export function Confetti({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect x="10" y="12" width="8" height="16" rx="2" fill="#ff3c8e" transform="rotate(25 14 20)" />
      <circle cx="70" cy="18" r="5" fill="#ffc83d" />
      <rect x="44" y="40" width="7" height="14" rx="2" fill="#1fd1a1" transform="rotate(-30 47 47)" />
      <path d="M80 60 l6 10 l-12 0 z" fill="#7c4dff" />
      <circle cx="22" cy="72" r="4" fill="#47b8ff" />
      <rect x="60" y="80" width="12" height="5" rx="2" fill="#ff7a1a" transform="rotate(15 66 82)" />
    </svg>
  )
}

/* --------- characters --------- */

export function Clown(p: P) {
  return (
    <svg {...base(p)} viewBox="0 0 200 220">
      {/* hair puffs */}
      <circle cx="40" cy="104" r="30" fill="#ff7a1a" />
      <circle cx="160" cy="104" r="30" fill="#ff7a1a" />
      <circle cx="30" cy="80" r="20" fill="#ff3c8e" />
      <circle cx="170" cy="80" r="20" fill="#ff3c8e" />
      {/* collar */}
      <path d="M40 186 Q 55 168, 70 186 Q 85 168, 100 186 Q 115 168, 130 186 Q 145 168, 160 186 Q 150 214, 100 214 Q 50 214, 40 186 Z" fill="#47b8ff" />
      {/* face */}
      <circle cx="100" cy="116" r="62" fill="#fff6ec" />
      {/* hat */}
      <path d="M62 64 L100 4 L138 64 Z" fill="#7c4dff" />
      <path d="M78 38 L122 38 M70 52 L130 52" stroke="#ffc83d" strokeWidth={6} />
      <circle cx="100" cy="6" r="9" fill="#ffc83d" />
      <path d="M56 64 H144" strokeWidth={6} />
      {/* eyes */}
      <path d="M68 100 L80 92 L92 100 L80 108 Z" fill="#a8e94f" strokeWidth={2.5} />
      <path d="M108 100 L120 92 L132 100 L120 108 Z" fill="#a8e94f" strokeWidth={2.5} />
      <circle cx="80" cy="100" r="5" fill={INK} stroke="none" />
      <circle cx="120" cy="100" r="5" fill={INK} stroke="none" />
      {/* cheeks */}
      <circle cx="64" cy="128" r="9" fill="#ff8fc2" stroke="none" />
      <circle cx="136" cy="128" r="9" fill="#ff8fc2" stroke="none" />
      {/* mouth */}
      <path d="M70 138 Q 100 176, 130 138 Q 100 152, 70 138 Z" fill="#e8344e" />
      {/* nose */}
      <circle cx="100" cy="122" r="13" fill="#e8344e" />
      <circle cx="96" cy="118" r="3.5" fill="#fff" stroke="none" />
    </svg>
  )
}

export function Bear(p: P) {
  return (
    <svg {...base(p)} viewBox="0 0 200 220">
      <circle cx="52" cy="58" r="24" fill="#c98a4b" />
      <circle cx="148" cy="58" r="24" fill="#c98a4b" />
      <circle cx="52" cy="58" r="11" fill="#f2c79a" />
      <circle cx="148" cy="58" r="11" fill="#f2c79a" />
      <path d="M48 214 C 40 160, 70 150, 100 150 C 130 150, 160 160, 152 214 Z" fill="#c98a4b" />
      <path d="M78 214 C 76 186, 88 176, 100 176 C 112 176, 124 186, 122 214" fill="#f2c79a" />
      <circle cx="100" cy="104" r="60" fill="#c98a4b" />
      <ellipse cx="100" cy="126" rx="26" ry="20" fill="#f2c79a" />
      <circle cx="78" cy="98" r="6" fill={INK} stroke="none" />
      <circle cx="122" cy="98" r="6" fill={INK} stroke="none" />
      <circle cx="80" cy="96" r="2" fill="#fff" stroke="none" />
      <circle cx="124" cy="96" r="2" fill="#fff" stroke="none" />
      <ellipse cx="100" cy="118" rx="9" ry="6" fill={INK} />
      <path d="M90 132 Q 100 140, 110 132" />
      <circle cx="64" cy="120" r="8" fill="#ff8fc2" stroke="none" opacity={0.7} />
      <circle cx="136" cy="120" r="8" fill="#ff8fc2" stroke="none" opacity={0.7} />
      {/* bow tie */}
      <path d="M100 158 L78 146 V170 Z M100 158 L122 146 V170 Z" fill="#ff3c8e" />
      <circle cx="100" cy="158" r="6" fill="#ffc83d" />
    </svg>
  )
}

/* --------- season scenes (used in stacked season cards) --------- */

export function SceneChristmas() {
  return (
    <svg viewBox="0 0 300 260" fill="none" stroke={INK} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M150 20 L215 110 H190 L235 170 H205 L250 230 H50 L95 170 H65 L110 110 H85 Z" fill="#127a55" />
      <path d="M100 150 Q 150 170, 200 140 M80 200 Q 150 222, 222 190" stroke="#ffc83d" strokeWidth={6} />
      <path d="M100 150 Q 150 170, 200 140 M80 200 Q 150 222, 222 190" strokeWidth={2} />
      <rect x="135" y="230" width="30" height="24" fill="#8a4b2a" />
      <path d="M150 4 L156 16 L170 18 L160 27 L162 41 L150 34 L138 41 L140 27 L130 18 L144 16 Z" fill="#ffc83d" />
      {[
        [120, 125, '#ff3c8e'],
        [180, 120, '#47b8ff'],
        [150, 168, '#ffc83d'],
        [110, 192, '#e8344e'],
        [195, 186, '#fff'],
        [150, 90, '#e8344e'],
        [90, 220, '#47b8ff'],
        [210, 222, '#ff3c8e'],
      ].map(([x, y, f], i) => (
        <circle key={i} cx={x as number} cy={y as number} r="8" fill={f as string} strokeWidth={3} />
      ))}
      <rect x="40" y="214" width="40" height="36" rx="3" fill="#ffc83d" />
      <path d="M60 214 V250 M40 228 H80" stroke="#e8344e" strokeWidth={6} />
      <rect x="226" y="222" width="34" height="28" rx="3" fill="#47b8ff" />
      <path d="M243 222 V250" stroke="#fff" strokeWidth={6} />
    </svg>
  )
}

export function SceneRamadan() {
  return (
    <svg viewBox="0 0 300 260" fill="none" stroke={INK} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M10 30 Q 150 90, 290 30" strokeWidth={3} />
      {[
        [60, 52],
        [150, 60],
        [240, 52],
      ].map(([x, y], i) => (
        <g key={i} transform={`translate(${x - 26} ${y - 4}) scale(0.52)`}>
          <path d="M50 0 V18" />
          <path d="M34 30 C 38 20, 62 20, 66 30 Z" fill="#f7b733" />
          <path d="M30 30 H70 L74 36 H26 Z" fill="#f7b733" />
          <path d="M30 36 H70 L64 74 H36 Z" fill={i === 1 ? '#ff8fc2' : '#fff06a'} />
          <path d="M50 36 V74 M34 50 H66" strokeWidth={3} />
          <path d="M34 74 H66 L60 84 H40 Z" fill="#f7b733" />
        </g>
      ))}
      <path d="M196 116 A 56 56 0 1 0 250 200 A 44 44 0 1 1 196 116 Z" fill="#ffc83d" />
      <path d="M40 250 V170 Q 40 140, 70 130 Q 100 140, 100 170 V250 Z" fill="#18a999" />
      <path d="M70 130 V108" />
      <path d="M64 112 A 7 7 0 1 0 74 104 A 5 5 0 1 1 64 112 Z" fill="#ffc83d" strokeWidth={2.5} />
      <path d="M54 250 V196 Q 54 184, 70 180 Q 86 184, 86 196 V250" fill="#211a5c" />
      <path d="M120 250 V200 H180 V250" fill="#e04fd0" />
      <path d="M116 200 Q 150 170, 184 200 Z" fill="#e04fd0" />
      <path d="M140 250 V222 Q 150 212, 160 222 V250" fill="#211a5c" />
      {[
        [130, 120],
        [270, 120],
        [110, 160],
        [270, 220],
        [20, 110],
      ].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y - 8} L${x + 2} ${y - 2} L${x + 8} ${y} L${x + 2} ${y + 2} L${x} ${y + 8} L${x - 2} ${y + 2} L${x - 8} ${y} L${x - 2} ${y - 2} Z`} fill="#fff6dc" strokeWidth={2} />
      ))}
      <path d="M0 250 H300" />
    </svg>
  )
}

export function SceneSpring() {
  return (
    <svg viewBox="0 0 300 260" fill="none" stroke={INK} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M0 210 Q 75 180, 150 205 Q 225 230, 300 200 V260 H0 Z" fill="#a8e94f" />
      {[
        [60, 150, '#ffffff', '#ffc83d'],
        [150, 120, '#7c4dff', '#fff06a'],
        [240, 155, '#ff3c8e', '#ffc83d'],
      ].map(([x, y, c, c2], i) => (
        <g key={i}>
          <path d={`M${x} ${(y as number) + 20} Q ${(x as number) + 10} ${(y as number) + 60}, ${x} ${(y as number) + 90}`} stroke="#127a55" strokeWidth={6} />
          <path d={`M${x} ${(y as number) + 20} Q ${(x as number) + 10} ${(y as number) + 60}, ${x} ${(y as number) + 90}`} strokeWidth={2} />
          <path d={`M${x} ${(y as number) + 60} q 20 -14 30 -4 q -14 14 -30 4`} fill="#1fd1a1" strokeWidth={3} />
          <g transform={`translate(${(x as number) - 30} ${(y as number) - 30}) scale(0.6)`}>
            {[0, 60, 120, 180, 240, 300].map((r) => (
              <ellipse key={r} cx="50" cy="26" rx="14" ry="20" fill={c as string} transform={`rotate(${r} 50 50)`} strokeWidth={5} />
            ))}
            <circle cx="50" cy="50" r="13" fill={c2 as string} strokeWidth={5} />
          </g>
        </g>
      ))}
      <g transform="translate(180 20) scale(0.7)">
        <path d="M50 46 C 36 20, 8 18, 12 40 C 14 52, 34 54, 48 50 Z" fill="#ffc83d" />
        <path d="M50 46 C 64 20, 92 18, 88 40 C 86 52, 66 54, 52 50 Z" fill="#ffc83d" />
        <path d="M48 52 C 34 56, 20 72, 32 80 C 42 86, 48 70, 50 58 Z" fill="#47b8ff" />
        <path d="M52 52 C 66 56, 80 72, 68 80 C 58 86, 52 70, 50 58 Z" fill="#47b8ff" />
        <path d="M50 36 V74" strokeWidth={7} />
      </g>
      <ellipse cx="70" cy="232" rx="14" ry="18" fill="#47b8ff" />
      <path d="M58 228 L64 222 L70 228 L76 222 L82 228" strokeWidth={3} />
      <ellipse cx="230" cy="238" rx="13" ry="16" fill="#ffc83d" />
      <path d="M218 236 H242" stroke="#ff3c8e" strokeWidth={5} />
      <path d="M40 40 Q 60 20, 90 34 Q 110 20, 120 40 Q 140 44, 120 56 H40 Q 24 50, 40 40 Z" fill="#fff" strokeWidth={3} />
    </svg>
  )
}

export function SceneSummer() {
  return (
    <svg viewBox="0 0 300 260" fill="none" stroke={INK} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <g transform="translate(170 6) scale(1.1)">
        {Array.from({ length: 12 }).map((_, i) => (
          <path key={i} d="M50 4 L55 18 L45 18 Z" fill="#ff7a1a" transform={`rotate(${i * 30} 50 50)`} strokeWidth={2.5} />
        ))}
        <circle cx="50" cy="50" r="27" fill="#fff06a" />
        <circle cx="41" cy="46" r="3" fill={INK} stroke="none" />
        <circle cx="59" cy="46" r="3" fill={INK} stroke="none" />
        <path d="M40 57 C 45 64, 55 64, 60 57" />
      </g>
      <path d="M0 170 Q 25 156, 50 170 T 100 170 T 150 170 T 200 170 T 250 170 T 300 170 V260 H0 Z" fill="#22a7ff" />
      <path d="M0 196 Q 25 182, 50 196 T 100 196 T 150 196 T 200 196 T 250 196 T 300 196" stroke="#fff" strokeWidth={5} />
      <path d="M0 230 H300 V260 H0 Z" fill="#ffd98a" />
      <path d="M40 230 L70 120" strokeWidth={5} />
      <path d="M70 120 C 30 110, 10 130, 8 140 C 30 126, 50 128, 70 120 Z" fill="#1fd1a1" />
      <path d="M70 120 C 110 104, 130 120, 134 132 C 110 120, 90 122, 70 120 Z" fill="#1fd1a1" />
      <path d="M70 120 C 64 90, 80 76, 92 74 C 82 92, 78 104, 70 120 Z" fill="#127a55" />
      <g transform="translate(176 120) scale(0.95)">
        <path d="M30 52 L50 96 L70 52 Z" fill="#ffb84d" />
        <circle cx="40" cy="44" r="14" fill="#ff8fc2" />
        <circle cx="60" cy="44" r="14" fill="#a8e94f" />
        <circle cx="50" cy="28" r="15" fill="#fff6e0" />
        <circle cx="50" cy="12" r="5" fill="#e8344e" />
      </g>
      <path d="M110 230 A 30 30 0 0 1 170 230 Z" fill="#ff3c8e" />
      <path d="M140 200 V230 M125 204 L140 230 L155 204" strokeWidth={3} />
    </svg>
  )
}

export const STICKERS = {
  Tree,
  Balloon,
  Star,
  Sparkle,
  Lantern,
  Crescent,
  Ornament,
  Gift,
  CottonCandy,
  FerrisWheel,
  Snowflake,
  Flower,
  Sun,
  IceCream,
  MusicNote,
  Lollipop,
  CandyCane,
  Tent,
  Butterfly,
  Mask,
  PartyHat,
}
