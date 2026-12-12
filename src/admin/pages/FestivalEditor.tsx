import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ArrowLeft, ExternalLink, ImagePlus, Loader2, Star, Trash2 } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import { Link, navigate } from '../../lib/router'
import { cn } from '../../lib/utils'
import { useApi } from '../useApi'
import { Badge, Button, Card, Field, Input, PageHeader, Select, Skeleton, Switch, Textarea, beirutTime, lbl, useConfirm } from '../ui'
import type { AdminEvent } from './Festivals'

const TZ = 'Asia/Beirut'
const SEASONS = ['christmas', 'ramadan', 'spring', 'summer'] as const
const TAGS = ['free', 'kids', 'food', 'music', 'night', 'family'] as const

type Loc = { en: string; ar: string }
interface Form {
  season: string
  title: Loc
  tagline: Loc
  hours: Loc
  venue: Loc
  city: Loc
  mapsQuery: string
  highlightsEn: string
  highlightsAr: string
  tags: string[]
  vendors: string
  start: string
  end: string
  published: boolean
}

const empty: Form = {
  season: 'christmas',
  title: { en: '', ar: '' },
  tagline: { en: '', ar: '' },
  hours: { en: '', ar: '' },
  venue: { en: '', ar: '' },
  city: { en: '', ar: '' },
  mapsQuery: '',
  highlightsEn: '',
  highlightsAr: '',
  tags: [],
  vendors: 'soon',
  start: '',
  end: '',
  published: false,
}

/* ----- Beirut date-time helpers (the inputs are always Beirut local time) ----- */

function isoToLocal(iso: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso))
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  return `${g('year')}-${g('month')}-${g('day')}T${g('hour')}:${g('minute')}`
}

function beirutOffsetMinutes(ms: number) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'shortOffset' }).formatToParts(new Date(ms)).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT+2'
  const m = name.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/)
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0)) : 120
}

function localToIso(local: string) {
  const [date, time = '00:00'] = local.split('T')
  const [y, mo, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const off = beirutOffsetMinutes(Date.UTC(y, mo - 1, d, h, mi) - 2 * 3600_000)
  const sign = off >= 0 ? '+' : '-'
  const abs = Math.abs(off)
  return `${date}T${time.slice(0, 5)}:00${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`
}

function fromEvent(e: AdminEvent): Form {
  return {
    season: e.season,
    title: e.title,
    tagline: e.tagline,
    hours: e.hours,
    venue: e.venue,
    city: e.city,
    mapsQuery: e.mapsQuery,
    highlightsEn: e.highlights.en.join('\n'),
    highlightsAr: e.highlights.ar.join('\n'),
    tags: e.tags,
    vendors: e.vendors,
    start: isoToLocal(e.start),
    end: isoToLocal(e.end),
    published: e.published,
  }
}

const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

/* ----- photos: resize in the browser before upload ----- */

async function prepareImage(file: File) {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  let blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.82))
  if (!blob || blob.type !== 'image/webp') blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85))
  if (!blob) throw new Error('Could not read that image')
  return { blob, w, h }
}

function LocPair({ label, value, onChange, multiline, required, placeholder }: { label: string; value: Loc; onChange: (v: Loc) => void; multiline?: boolean; required?: boolean; placeholder?: Loc }) {
  const C = multiline ? Textarea : Input
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={`${label} · English`}>
        <C value={value.en} onChange={(e) => onChange({ ...value, en: e.target.value })} required={required} placeholder={placeholder?.en} rows={multiline ? 3 : undefined} />
      </Field>
      <Field label={`${label} · Arabic`}>
        <C dir="rtl" value={value.ar} onChange={(e) => onChange({ ...value, ar: e.target.value })} required={required} placeholder={placeholder?.ar} rows={multiline ? 3 : undefined} />
      </Field>
    </div>
  )
}

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <Card>
      <div className="mb-4">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {sub && <p className="text-sm text-zinc-500">{sub}</p>}
      </div>
      <div className="space-y-4">{children}</div>
    </Card>
  )
}

export default function FestivalEditor({ id }: { id: number | null }) {
  const isNew = id === null
  const { data } = useApi<{ events: AdminEvent[] }>(isNew ? null : '/api/admin/events')
  const [event, setEvent] = useState<AdminEvent | null>(null)
  const [form, setForm] = useState<Form>(empty)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const confirm = useConfirm()

  useEffect(() => {
    const e = data?.events.find((x) => x.id === id)
    if (e) {
      setEvent(e)
      setForm(fromEvent(e))
    }
  }, [data, id])

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.start || !form.end) {
      toast.error('Please set a start and an end date')
      return
    }
    setSaving(true)
    const body = {
      season: form.season,
      title: form.title,
      tagline: form.tagline,
      hours: form.hours,
      venue: form.venue,
      city: form.city,
      mapsQuery: form.mapsQuery || `${form.venue.en}, ${form.city.en}, Lebanon`,
      highlights: { en: lines(form.highlightsEn), ar: lines(form.highlightsAr) },
      tags: form.tags,
      vendors: form.vendors,
      start: localToIso(form.start),
      end: localToIso(form.end),
      published: form.published,
    }
    try {
      if (isNew) {
        const d = await api<{ event: AdminEvent }>('/api/admin/events', { method: 'POST', body })
        toast.success('Festival created. Now add some photos.')
        navigate(`/admin/festivals/${d.event.id}`, { replace: true })
      } else {
        const d = await api<{ event: AdminEvent }>(`/api/admin/events/${id}`, { method: 'PUT', body })
        setEvent(d.event)
        setForm(fromEvent(d.event))
        toast.success('Saved')
      }
    } catch (err) {
      toast.error((err as ApiError).message)
    } finally {
      setSaving(false)
    }
  }

  const upload = async (files: FileList | null) => {
    if (!files?.length || !event) return
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'))
    setUploading({ done: 0, total: list.length })
    for (const [i, file] of list.entries()) {
      try {
        const { blob, w, h } = await prepareImage(file)
        const alt = encodeURIComponent(event.title.en)
        const d = await api<{ event: AdminEvent }>(`/api/admin/events/${event.id}/images?w=${w}&h=${h}&alt=${alt}`, { method: 'POST', raw: blob })
        setEvent(d.event)
      } catch (err) {
        toast.error(`${file.name}: ${(err as Error).message}`)
      }
      setUploading({ done: i + 1, total: list.length })
    }
    setUploading(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const setCover = async (imageId: number) => {
    try {
      const d = await api<{ event: AdminEvent }>(`/api/admin/events/${event!.id}/cover`, { method: 'PUT', body: { imageId } })
      setEvent(d.event)
      toast.success('Cover photo updated')
    } catch (err) {
      toast.error((err as ApiError).message)
    }
  }

  const removeImage = async (imageId: number) => {
    if (!(await confirm({ title: 'Delete this photo?', body: 'It will be removed from the website.', confirmLabel: 'Delete', danger: true }))) return
    try {
      const d = await api<{ event: AdminEvent }>(`/api/admin/images/${imageId}`, { method: 'DELETE' })
      setEvent(d.event)
    } catch (err) {
      toast.error((err as ApiError).message)
    }
  }

  const removeEvent = async () => {
    if (!event) return
    if (!(await confirm({ title: `Delete “${event.title.en}”?`, body: 'The festival and all its photos will be removed. Tent requests for it are kept.', confirmLabel: 'Delete festival', danger: true }))) return
    try {
      await api(`/api/admin/events/${event.id}`, { method: 'DELETE' })
      toast.success('Festival deleted')
      navigate('/admin/festivals')
    } catch (err) {
      toast.error((err as ApiError).message)
    }
  }

  if (!isNew && !event) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-80" />
      </div>
    )
  }

  return (
    <form onSubmit={save} className="pb-24">
      <Link to="/admin/festivals" className="mb-3 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-900">
        <ArrowLeft className="size-4" /> Festivals
      </Link>
      <PageHeader
        title={isNew ? 'New festival' : event!.title.en}
        sub={isNew ? 'Fill in the details, save, then add photos.' : <>Last updated {beirutTime(event!.updatedAt, true)}</>}
        actions={
          !isNew && (
            <a href={`/#event=${event!.slug}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 text-sm font-medium hover:bg-zinc-50">
              <ExternalLink className="size-4" /> View on website
            </a>
          )
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <Section title="Basics">
            <Field label="Season" group>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SEASONS.map((s) => (
                  <button
                    type="button"
                    key={s}
                    onClick={() => set('season', s)}
                    className={cn('h-9 rounded-lg border text-sm font-medium', form.season === s ? 'border-violet-600 bg-violet-50 text-violet-700 ring-2 ring-violet-500/15' : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50')}
                  >
                    {lbl(s)}
                  </button>
                ))}
              </div>
            </Field>
            <LocPair label="Title" value={form.title} onChange={(v) => set('title', v)} required placeholder={{ en: 'ARYS Christmas Village', ar: 'قرية آريس الميلادية' }} />
            <LocPair label="Short description" value={form.tagline} onChange={(v) => set('tagline', v)} multiline />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Starts" hint="Beirut time">
                <Input type="datetime-local" value={form.start} onChange={(e) => set('start', e.target.value)} required />
              </Field>
              <Field label="Ends" hint="Beirut time">
                <Input type="datetime-local" value={form.end} onChange={(e) => set('end', e.target.value)} required />
              </Field>
            </div>
            <LocPair label="Opening hours" value={form.hours} onChange={(v) => set('hours', v)} placeholder={{ en: 'Daily 4pm – 11pm', ar: 'يوميًا 4 – 11 مساءً' }} />
          </Section>

          <Section title="Place">
            <LocPair label="Venue" value={form.venue} onChange={(v) => set('venue', v)} />
            <LocPair label="City" value={form.city} onChange={(v) => set('city', v)} />
            <Field label="Google Maps search" hint="what the Directions button searches for">
              <Input value={form.mapsQuery} onChange={(e) => set('mapsQuery', e.target.value)} placeholder="Beirut Souks, Beirut, Lebanon" />
            </Field>
          </Section>

          <Section title="What to expect" sub="One highlight per line (up to 12).">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Highlights · English">
                <Textarea rows={6} value={form.highlightsEn} onChange={(e) => set('highlightsEn', e.target.value)} placeholder={'80+ makers & food tents\nSanta’s grotto'} />
              </Field>
              <Field label="Highlights · Arabic">
                <Textarea dir="rtl" rows={6} value={form.highlightsAr} onChange={(e) => set('highlightsAr', e.target.value)} />
              </Field>
            </div>
          </Section>

          {!isNew && (
            <Section title="Photos" sub="JPEG, PNG or WebP. Photos are resized to 1600px and compressed before upload. The cover shows on the website.">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  upload(e.dataTransfer.files)
                }}
                className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50/60 px-4 py-8 text-sm text-zinc-600 transition hover:border-violet-400 hover:bg-violet-50/50"
              >
                {uploading ? (
                  <>
                    <Loader2 className="size-6 animate-spin text-violet-600" />
                    Uploading {uploading.done + 1 > uploading.total ? uploading.total : uploading.done + 1} of {uploading.total}…
                  </>
                ) : (
                  <>
                    <ImagePlus className="size-6 text-zinc-400" />
                    <span>
                      <span className="font-medium text-violet-700">Choose photos</span> or drop them here
                    </span>
                  </>
                )}
              </button>
              <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
              {event!.images && event!.images.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {event!.images.map((img) => {
                    const isCover = event!.cover?.id === img.id
                    return (
                      <div key={img.id} className={cn('group relative overflow-hidden rounded-lg border bg-zinc-100', isCover ? 'border-violet-500 ring-2 ring-violet-500/30' : 'border-zinc-200')}>
                        <img src={img.url} alt={img.alt || ''} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                        {isCover && (
                          <span className="absolute top-2 left-2">
                            <Badge tone="violet" className="bg-white">
                              <Star className="size-3 fill-current" /> Cover
                            </Badge>
                          </span>
                        )}
                        <div className="flex items-center justify-between gap-1 border-t border-zinc-200 bg-white p-1.5">
                          <Button type="button" size="sm" variant="ghost" disabled={isCover} onClick={() => setCover(img.id)}>
                            <Star className="size-3.5" /> Cover
                          </Button>
                          <Button type="button" size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => removeImage(img.id)} aria-label="Delete photo">
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </Section>
          )}
        </div>

        <div className="space-y-4">
          <Section title="Visibility">
            <Switch checked={form.published} onChange={(v) => set('published', v)} label="Published" description="Show this festival on the website" />
          </Section>
          <Section title="Vendor tents">
            <Field label="Tent requests">
              <Select value={form.vendors} onChange={(e) => set('vendors', e.target.value)}>
                <option value="open">Open: accepting requests</option>
                <option value="soon">Soon: opening later</option>
                <option value="closed">Closed: all tents taken</option>
              </Select>
            </Field>
          </Section>
          <Section title="Tags">
            <div className="flex flex-wrap gap-2">
              {TAGS.map((t) => {
                const on = form.tags.includes(t)
                return (
                  <button
                    type="button"
                    key={t}
                    onClick={() => set('tags', on ? form.tags.filter((x) => x !== t) : [...form.tags, t])}
                    className={cn('rounded-full border px-3 py-1 text-sm font-medium', on ? 'border-violet-600 bg-violet-600 text-white' : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50')}
                  >
                    {lbl(t)}
                  </button>
                )
              })}
            </div>
          </Section>
          {!isNew && (
            <Section title="Danger zone">
              <Button type="button" variant="danger" onClick={removeEvent} className="w-full">
                <Trash2 className="size-4" /> Delete festival
              </Button>
            </Section>
          )}
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200 bg-white/90 backdrop-blur lg:left-60">
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-2 px-4 py-3 sm:px-6">
          <Link to="/admin/festivals" className="inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100">
            Cancel
          </Link>
          <Button type="submit" variant="primary" loading={saving}>
            {isNew ? 'Create festival' : 'Save changes'}
          </Button>
        </div>
      </div>
    </form>
  )
}
