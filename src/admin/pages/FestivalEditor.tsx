import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ArrowLeft, ExternalLink, ImagePlus, Loader2, Star, Trash2 } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import { Link, navigate } from '../../lib/router'
import { cn } from '../../lib/utils'
import { checkPhone, formatPhone } from '../../lib/phone'
import { AMENITIES, presetFor, themeOf, type FestivalTheme } from '../../data/themes'
import type { L, ProgramItem } from '../../data/events'
import { AMENITY_ICONS, AMENITY_LABELS_EN } from '../../components/amenityIcons'
import { useApi } from '../useApi'
import { Badge, Button, Card, Field, Input, PageHeader, Select, Skeleton, Switch, Textarea, beirutTime, lbl, useConfirm } from '../ui'
import type { CatalogData } from '../catalog'
import { ThemeDesigner } from '../components/ThemeDesigner'
import { OffersEditor, type ServiceOfferState, type TentOfferState } from '../components/OffersEditor'
import { ProgramEditor } from '../components/ProgramEditor'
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
  theme: FestivalTheme
  entry: L
  amenities: string[]
  program: ProgramItem[]
  vendorInfo: L
  link: string
  contactPhone: string
  showPrices: boolean
  requestsCloseAt: string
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
  theme: presetFor('christmas'),
  entry: { en: '', ar: '' },
  amenities: [],
  program: [],
  vendorInfo: { en: '', ar: '' },
  link: '',
  contactPhone: '',
  showPrices: true,
  requestsCloseAt: '',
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
    theme: themeOf(e),
    entry: e.entry ?? { en: '', ar: '' },
    amenities: e.amenities ?? [],
    program: e.program ?? [],
    vendorInfo: e.vendorInfo ?? { en: '', ar: '' },
    link: e.link ?? '',
    contactPhone: e.contactPhone ? formatPhone(e.contactPhone) : '',
    showPrices: e.pricesOn ?? true,
    requestsCloseAt: e.requestsCloseAt ? isoToLocal(e.requestsCloseAt) : '',
  }
}

function offersFrom(e: AdminEvent | null, catalog: CatalogData): { tents: TentOfferState; services: ServiceOfferState } {
  const tents: TentOfferState = {}
  const services: ServiceOfferState = {}
  for (const t of catalog.tentTypes) {
    const o = e?.offers.find((x) => x.tentTypeId === t.id)
    tents[t.id] = e ? { on: !!o, capacity: o?.capacity != null ? String(o.capacity) : '', price: o?.price ?? null } : { on: t.active, capacity: '', price: null }
  }
  for (const s of catalog.services) {
    const o = e?.serviceOffers.find((x) => x.serviceId === s.id)
    services[s.id] = e ? { on: !!o, price: o?.price ?? null } : { on: s.active, price: null }
  }
  return { tents, services }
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

function Section({ title, sub, children, id }: { title: string; sub?: string; children: ReactNode; id?: string }) {
  return (
    <Card className="scroll-mt-20" {...(id ? { id } : {})}>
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
  const { data: catalog } = useApi<CatalogData>('/api/admin/catalog')
  const [event, setEvent] = useState<AdminEvent | null>(null)
  const [form, setForm] = useState<Form>(empty)
  const [tents, setTents] = useState<TentOfferState>({})
  const [services, setServices] = useState<ServiceOfferState>({})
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

  // offers need both the festival (when editing) and the catalog
  useEffect(() => {
    if (!catalog || (!isNew && !event)) return
    const o = offersFrom(isNew ? null : event, catalog)
    setTents(o.tents)
    setServices(o.services)
  }, [catalog, event, isNew])

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.start || !form.end) {
      toast.error('Please set a start and an end date')
      return
    }
    const phone = checkPhone(form.contactPhone)
    if (!phone.ok && !phone.empty) {
      toast.error('The festival WhatsApp number doesn’t look right')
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
      theme: form.theme,
      entry: form.entry,
      amenities: form.amenities,
      program: form.program,
      vendorInfo: form.vendorInfo,
      link: form.link.trim() || null,
      contactPhone: phone.ok ? phone.e164 : null,
      showPrices: form.showPrices,
      requestsCloseAt: form.requestsCloseAt ? localToIso(form.requestsCloseAt) : null,
      ...(catalog
        ? {
            offers: Object.entries(tents)
              .filter(([, v]) => v.on)
              .map(([k, v]) => ({ tentTypeId: Number(k), capacity: v.capacity === '' ? null : Number(v.capacity), price: v.price })),
            serviceOffers: Object.entries(services)
              .filter(([, v]) => v.on)
              .map(([k, v]) => ({ serviceId: Number(k), price: v.price })),
          }
        : {}),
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

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <Section title="Basics">
            <Field label="Season" hint="used for the website’s filters" group>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SEASONS.map((s) => (
                  <button
                    type="button"
                    key={s}
                    aria-pressed={form.season === s}
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        season: s,
                        // still on the old season's look? follow the new season
                        theme: f.theme.preset === f.season ? presetFor(s) : f.theme,
                      }))
                    }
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

          <Section title="Look & feel" sub="Colours, gradient, pattern and artwork. The website’s ticket, details panel and calendar all use them." id="theme">
            <ThemeDesigner
              value={form.theme}
              onChange={(theme) => set('theme', theme)}
              preview={{
                title: form.title.en,
                tagline: form.tagline.en,
                place: [form.venue.en, form.city.en].filter(Boolean).join(', '),
                hours: form.hours.en,
                start: form.start ? localToIso(form.start) : new Date().toISOString(),
                end: form.end ? localToIso(form.end) : new Date(Date.now() + 3 * 86_400_000).toISOString(),
              }}
            />
          </Section>

          <Section title="Place">
            <LocPair label="Venue" value={form.venue} onChange={(v) => set('venue', v)} />
            <LocPair label="City" value={form.city} onChange={(v) => set('city', v)} />
            <Field label="Google Maps search" hint="what the Directions button searches for">
              <Input value={form.mapsQuery} onChange={(e) => set('mapsQuery', e.target.value)} placeholder="Beirut Souks, Beirut, Lebanon" />
            </Field>
          </Section>

          <Section title="Details" sub="Everything is optional. Empty parts are hidden on the website.">
            <LocPair label="Entry" value={form.entry} onChange={(v) => set('entry', v)} placeholder={{ en: 'Free entry', ar: 'الدخول مجاني' }} />
            <Field label="Good to know" hint="shown with icons" group>
              <div className="flex flex-wrap gap-2">
                {AMENITIES.map((a) => {
                  const on = form.amenities.includes(a)
                  const Icon = AMENITY_ICONS[a]
                  return (
                    <button
                      type="button"
                      key={a}
                      aria-pressed={on}
                      onClick={() => set('amenities', on ? form.amenities.filter((x) => x !== a) : [...form.amenities, a])}
                      className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium', on ? 'border-violet-600 bg-violet-600 text-white' : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50')}
                    >
                      {Icon && <Icon className="size-3.5" />} {AMENITY_LABELS_EN[a]}
                    </button>
                  )
                })}
              </div>
            </Field>
            <Field label="Program" hint="up to 40 moments" group>
              <ProgramEditor value={form.program} onChange={(v) => set('program', v)} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="More info link" hint="tickets, Instagram post…">
                <Input type="url" inputMode="url" value={form.link} onChange={(e) => set('link', e.target.value)} placeholder="https://…" />
              </Field>
              <Field label="Festival WhatsApp" hint="empty = the main ARYS number">
                <Input type="tel" inputMode="tel" dir="ltr" value={form.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} placeholder="76 512 763" />
              </Field>
            </div>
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

          <Section title="Tents & extras at this festival" sub="Tick what vendors can book here. Leave “How many tents” empty for no limit. Prices here replace the usual price for this festival only." id="tents">
            {catalog ? (
              <OffersEditor
                catalog={catalog}
                tents={tents}
                services={services}
                taken={Object.fromEntries((event?.offers ?? []).map((o) => [o.tentTypeId, o.taken]))}
                onTents={setTents}
                onServices={setServices}
                pricingOff={!catalog.settings.pricingEnabled || !form.showPrices}
              />
            ) : (
              <Skeleton className="h-40" />
            )}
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
            <Field label="Requests close" hint="optional, Beirut time">
              <Input type="datetime-local" value={form.requestsCloseAt} onChange={(e) => set('requestsCloseAt', e.target.value)} />
            </Field>
            <Switch
              checked={form.showPrices}
              onChange={(v) => set('showPrices', v)}
              label="Show prices"
              description={catalog && !catalog.settings.pricingEnabled ? 'Prices are switched off for the whole site (Tents & pricing)' : 'Prices and estimates for this festival'}
            />
            <Field label="Notes for vendors · English" hint="setup times, rules…">
              <Textarea rows={4} value={form.vendorInfo.en} onChange={(e) => set('vendorInfo', { ...form.vendorInfo, en: e.target.value })} placeholder="Setup on Friday from 9 am. Bring your own table cloth." />
            </Field>
            <Field label="Notes for vendors · Arabic">
              <Textarea dir="rtl" rows={4} value={form.vendorInfo.ar} onChange={(e) => set('vendorInfo', { ...form.vendorInfo, ar: e.target.value })} />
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
