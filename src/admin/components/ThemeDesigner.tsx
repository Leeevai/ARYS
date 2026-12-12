import { ArrowLeftRight } from 'lucide-react'
import { ARTS, PATTERNS, PRESETS, isHex, textOn, type FestivalTheme, type PatternKey } from '../../data/themes'
import { ArtIcon, ART_LABELS, ThemeBand } from '../../components/FestivalArt'
import { FestivalHeader, FestivalTicket } from '../../components/FestivalTicket'
import { cn } from '../../lib/utils'
import { Field } from '../ui'

const PATTERN_LABELS: Record<PatternKey, string> = { dots: 'Dots', grid: 'Grid', stripes: 'Stripes', none: 'Plain' }

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <div className="flex h-9 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-1.5 shadow-[0_1px_2px_rgba(16,24,40,.04)] focus-within:border-violet-500 focus-within:ring-3 focus-within:ring-violet-500/15">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={`${label} picker`} className="size-6 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0" />
        <input
          value={value}
          onChange={(e) => {
            const v = e.target.value.trim()
            if (/^#?[0-9a-f]{0,6}$/i.test(v)) onChange(v.startsWith('#') ? v : `#${v}`)
          }}
          spellCheck={false}
          className="w-full min-w-0 bg-transparent font-mono text-sm uppercase outline-none"
          aria-label={`${label} hex`}
        />
      </div>
    </Field>
  )
}

export interface ThemePreviewText {
  title: string
  tagline: string
  place: string
  hours: string
  start: string
  end: string
}

/** Pick a preset, then tune colours, gradient, pattern and artwork, with a live preview. */
export function ThemeDesigner({ value, onChange, preview }: { value: FestivalTheme; onChange: (t: FestivalTheme) => void; preview: ThemePreviewText }) {
  const set = (patch: Partial<FestivalTheme>) => onChange({ ...value, ...patch, preset: patch.preset ?? 'custom' })
  const valid = isHex(value.from) && isHex(value.to) && isHex(value.accent)
  const safe: FestivalTheme = valid ? value : { ...value, from: '#7c4dff', to: '#ff8fc2', accent: '#ffc83d' }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
      <div className="min-w-0 space-y-5">
        <Field label="Start from a preset" group>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {PRESETS.map((p) => {
              const on = value.preset === p.id
              return (
                <button
                  type="button"
                  key={p.id}
                  aria-pressed={on}
                  onClick={() => onChange({ preset: p.id, from: p.from, to: p.to, accent: p.accent, angle: p.angle, pattern: p.pattern, art: p.art })}
                  className={cn('overflow-hidden rounded-lg border bg-white text-start transition hover:-translate-y-0.5 hover:shadow', on ? 'border-violet-600 ring-2 ring-violet-500/30' : 'border-zinc-200')}
                >
                  <ThemeBand theme={p} className="grid h-12 place-items-center">
                    <ArtIcon art={p.art} className="relative size-7" />
                  </ThemeBand>
                  <span className="block px-2 py-1.5 text-[11.5px] leading-tight font-medium text-zinc-700">{p.name.en}</span>
                </button>
              )
            })}
          </div>
        </Field>

        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <ColorField label="Gradient start" value={value.from} onChange={(from) => set({ from })} />
          <button type="button" onClick={() => set({ from: value.to, to: value.from })} className="mb-0.5 grid size-8 place-items-center rounded-md text-zinc-500 hover:bg-zinc-100" aria-label="Swap colours" title="Swap colours">
            <ArrowLeftRight className="size-4" />
          </button>
          <ColorField label="Gradient end" value={value.to} onChange={(to) => set({ to })} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <ColorField label="Accent (buttons, sparkles)" value={value.accent} onChange={(accent) => set({ accent })} />
          <Field label="Gradient direction" hint={`${value.angle}°`}>
            <input type="range" min={0} max={360} step={5} value={value.angle} onChange={(e) => set({ angle: Number(e.target.value) })} className="h-9 w-full accent-violet-600" />
          </Field>
        </div>

        <Field label="Pattern" group>
          <div className="inline-flex flex-wrap rounded-lg border border-zinc-200 bg-white p-0.5 text-sm">
            {PATTERNS.map((p) => (
              <button type="button" key={p} aria-pressed={value.pattern === p} onClick={() => set({ pattern: p })} className={cn('rounded-md px-3 py-1.5 font-medium', value.pattern === p ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900')}>
                {PATTERN_LABELS[p]}
              </button>
            ))}
          </div>
        </Field>

        <Field label="Artwork" hint={ART_LABELS[value.art]} group>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
            {ARTS.map((a) => {
              const on = value.art === a
              return (
                <button
                  type="button"
                  key={a}
                  aria-pressed={on}
                  aria-label={ART_LABELS[a]}
                  title={ART_LABELS[a]}
                  onClick={() => set({ art: a })}
                  className={cn('grid aspect-square place-items-center rounded-lg border p-1.5 transition', on ? 'border-violet-600 bg-violet-50 ring-2 ring-violet-500/30' : 'border-zinc-200 bg-white hover:bg-zinc-50')}
                >
                  <ArtIcon art={a} className="size-full" />
                </button>
              )
            })}
          </div>
        </Field>
        {!valid && <p className="text-xs text-red-600">Colours must look like #e8344e.</p>}
      </div>

      {/* live preview, same components as the website */}
      <div className="space-y-3 xl:sticky xl:top-4 xl:self-start">
        <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
          <span>Preview</span>
          <span className="inline-flex items-center gap-1.5">
            Text colour <span className="size-3 rounded-full ring-1 ring-zinc-300" style={{ background: textOn(safe) }} />
          </span>
        </div>
        <div className="rounded-xl bg-cream p-3">
          <FestivalTicket as="div" theme={safe} lang="en" title={preview.title || 'Festival name'} place={preview.place} hours={preview.hours} start={preview.start} end={preview.end} />
        </div>
        <div className="overflow-hidden rounded-xl border-[2.5px] border-ink">
          <FestivalHeader theme={safe} title={preview.title || 'Festival name'} tagline={preview.tagline} />
        </div>
      </div>
    </div>
  )
}
