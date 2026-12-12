import { ChevronDown, ChevronUp, Plus, X } from 'lucide-react'
import type { ProgramItem } from '../../data/events'
import { Button, Input } from '../ui'

const blank: ProgramItem = { when: { en: '', ar: '' }, title: { en: '', ar: '' } }

/** The festival's program: one row per moment ("Fri 6 pm — Live band"), in both languages. */
export function ProgramEditor({ value, onChange }: { value: ProgramItem[]; onChange: (v: ProgramItem[]) => void }) {
  const set = (i: number, item: ProgramItem) => onChange(value.map((x, j) => (j === i ? item : x)))
  const move = (i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= value.length) return
    const next = [...value]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }
  return (
    <div className="space-y-2">
      {value.map((it, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-lg border border-zinc-200 bg-zinc-50/50 p-2.5">
          <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
            <Input aria-label={`Item ${i + 1} time, English`} placeholder="Fri 6 pm" value={it.when.en} onChange={(e) => set(i, { ...it, when: { ...it.when, en: e.target.value } })} />
            <Input aria-label={`Item ${i + 1} title, English`} placeholder="Live band on the main stage" value={it.title.en} onChange={(e) => set(i, { ...it, title: { ...it.title, en: e.target.value } })} />
            <Input dir="rtl" aria-label={`Item ${i + 1} time, Arabic`} placeholder="الجمعة 6 مساءً" value={it.when.ar} onChange={(e) => set(i, { ...it, when: { ...it.when, ar: e.target.value } })} />
            <Input dir="rtl" aria-label={`Item ${i + 1} title, Arabic`} placeholder="فرقة حيّة على المسرح" value={it.title.ar} onChange={(e) => set(i, { ...it, title: { ...it.title, ar: e.target.value } })} />
          </div>
          <div className="flex flex-col gap-1">
            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="grid size-7 place-items-center rounded-md text-zinc-500 hover:bg-zinc-200 disabled:opacity-30" aria-label="Move up">
              <ChevronUp className="size-4" />
            </button>
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="grid size-7 place-items-center rounded-md text-zinc-500 hover:bg-red-50 hover:text-red-600" aria-label="Remove">
              <X className="size-4" />
            </button>
            <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} className="grid size-7 place-items-center rounded-md text-zinc-500 hover:bg-zinc-200 disabled:opacity-30" aria-label="Move down">
              <ChevronDown className="size-4" />
            </button>
          </div>
        </div>
      ))}
      <Button type="button" size="sm" onClick={() => onChange([...value, blank])} disabled={value.length >= 40}>
        <Plus className="size-4" /> Add to program
      </Button>
    </div>
  )
}
