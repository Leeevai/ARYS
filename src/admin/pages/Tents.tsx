import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Download, Phone, Search, Store, Trash2 } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import { cn } from '../../lib/utils'
import { formatPhone } from '../../lib/phone'
import { useApi } from '../useApi'
import { Badge, Button, Empty, Input, PageHeader, Select, Skeleton, lbl, money, relative, useConfirm } from '../ui'
import { MessageSquareText, Sparkles } from 'lucide-react'

interface Req {
  id: number
  name: string
  phone: string
  brand: string | null
  category: string
  eventSlug: string
  eventTitle: string
  tentType: string
  tentName: string
  lang: string
  status: string
  note: string | null
  services: Array<{ key: string; name: { en: string; ar: string }; qty: number; price: number | null; unit: string }>
  vendorNote: string | null
  quote: { total: number; partial: boolean; currency: string | null; days: number | null } | null
  createdAt: string
}

const STATUSES = ['new', 'contacted', 'confirmed', 'declined'] as const
const TONE: Record<string, 'amber' | 'blue' | 'green' | 'zinc'> = { new: 'amber', contacted: 'blue', confirmed: 'green', declined: 'zinc' }
const wa = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '')}`

function Row({ r, onChange, onDelete }: { r: Req; onChange: (r: Req) => void; onDelete: (r: Req) => void }) {
  const [note, setNote] = useState(r.note ?? '')
  const [saving, setSaving] = useState(false)
  const dirty = note !== (r.note ?? '')

  const update = async (status: string, nextNote: string) => {
    setSaving(true)
    try {
      const d = await api<{ request: Req }>(`/api/admin/tent-requests/${r.id}`, { method: 'PATCH', body: { status, note: nextNote || null } })
      onChange(d.request)
      setNote(d.request.note ?? '')
      toast.success('Updated')
    } catch (err) {
      toast.error((err as ApiError).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <li className="grid gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,.04)] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.6fr)] lg:items-center lg:gap-5">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate font-semibold text-zinc-900">{r.name}</span>
          <Badge tone={TONE[r.status]}>{lbl(r.status)}</Badge>
        </div>
        <div className="truncate text-sm text-zinc-500">
          {r.brand ? `${r.brand} · ` : ''}
          {lbl(r.category)}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <a href={`tel:${r.phone}`} className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 px-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
            <Phone className="size-3" /> {formatPhone(r.phone)}
          </a>
          <a href={wa(r.phone)} target="_blank" rel="noreferrer" className="inline-flex h-7 items-center rounded-md bg-emerald-500 px-2 text-xs font-semibold text-white hover:bg-emerald-600">
            WhatsApp
          </a>
        </div>
      </div>
      <div className="min-w-0 space-y-1 text-sm">
        <div className="truncate font-medium text-zinc-800">{r.eventTitle}</div>
        <div className="text-zinc-500">
          {r.tentName} · {r.lang.toUpperCase()} · {relative(r.createdAt)}
        </div>
        {r.services.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {r.services.map((s) => (
              <span key={s.key} className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-1.5 py-0.5 text-xs font-medium text-violet-700">
                <Sparkles className="size-3" /> {s.name.en}
                {s.qty > 1 ? ` ×${s.qty}` : ''}
              </span>
            ))}
          </div>
        )}
        {r.quote && (
          <div className="text-xs text-zinc-600">
            Estimate <span className="font-semibold text-zinc-900 tabular-nums">{money(r.quote.total, r.quote.currency ?? 'USD')}</span>
            {r.quote.partial ? ' + items on request' : ''}
            {r.quote.days ? ` · ${r.quote.days} day${r.quote.days === 1 ? '' : 's'}` : ''}
          </div>
        )}
        {r.vendorNote && (
          <p className="flex gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-xs whitespace-pre-line text-amber-900">
            <MessageSquareText className="mt-0.5 size-3.5 shrink-0" /> {r.vendorNote}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Select value={r.status} onChange={(e) => update(e.target.value, note)} disabled={saving} className="sm:w-36" aria-label="Status">
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {lbl(s)}
            </option>
          ))}
        </Select>
        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Private note (spot #, deposit…)" maxLength={500} aria-label="Note" />
        <div className="flex gap-1.5">
          {dirty && (
            <Button size="sm" variant="primary" loading={saving} onClick={() => update(r.status, note)}>
              Save
            </Button>
          )}
          <Button size="sm" variant="ghost" className="text-zinc-400 hover:bg-red-50 hover:text-red-600" onClick={() => onDelete(r)} aria-label={`Delete request from ${r.name}`}>
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>
    </li>
  )
}

export default function Tents() {
  const { data, error, setData } = useApi<{ requests: Req[] }>('/api/admin/tent-requests')
  const [q, setQ] = useState('')
  const [festival, setFestival] = useState('')
  const [status, setStatus] = useState<string>('all')
  const confirm = useConfirm()

  const festivals = useMemo(() => {
    const m = new Map<string, string>()
    for (const r of data?.requests ?? []) m.set(r.eventSlug, r.eventTitle)
    return [...m.entries()]
  }, [data])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: data?.requests.length ?? 0 }
    for (const r of data?.requests ?? []) c[r.status] = (c[r.status] ?? 0) + 1
    return c
  }, [data])

  const list = (data?.requests ?? []).filter((r) => {
    if (festival && r.eventSlug !== festival) return false
    if (status !== 'all' && r.status !== status) return false
    const hay = `${r.name} ${r.brand ?? ''} ${r.phone} ${r.note ?? ''} ${r.vendorNote ?? ''} ${r.tentName}`.toLowerCase()
    return !q || hay.includes(q.toLowerCase())
  })

  const replace = (next: Req) => setData((d) => (d ? { requests: d.requests.map((x) => (x.id === next.id ? next : x)) } : d))
  const remove = async (r: Req) => {
    if (!(await confirm({ title: `Delete the request from ${r.name}?`, body: 'This can’t be undone.', confirmLabel: 'Delete', danger: true }))) return
    try {
      await api(`/api/admin/tent-requests/${r.id}`, { method: 'DELETE' })
      setData((d) => (d ? { requests: d.requests.filter((x) => x.id !== r.id) } : d))
      toast.success('Request deleted')
    } catch (err) {
      toast.error((err as ApiError).message)
    }
  }

  return (
    <>
      <PageHeader
        title="Tent requests"
        sub="Vendors who asked for a tent. Call or WhatsApp them, then track each request’s status."
        actions={
          <a href="/api/admin/export/tent-requests.csv" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 text-sm font-medium hover:bg-zinc-50">
            <Download className="size-4" /> Export CSV
          </a>
        }
      />
      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <Input placeholder="Search name, brand, phone, note…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        <Select value={festival} onChange={(e) => setFestival(e.target.value)} className="xl:w-60" aria-label="Festival">
          <option value="">All festivals</option>
          {festivals.map(([slug, title]) => (
            <option key={slug} value={slug}>
              {title}
            </option>
          ))}
        </Select>
        <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-lg border border-zinc-200 bg-white p-0.5 text-sm">
          {['all', ...STATUSES].map((s) => (
            <button key={s} onClick={() => setStatus(s)} className={cn('flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 font-medium', status === s ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900')}>
              {s === 'all' ? 'All' : lbl(s)}
              <span className={cn('rounded px-1 text-xs tabular-nums', status === s ? 'bg-white/20' : 'bg-zinc-100 text-zinc-500')}>{counts[s] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>
      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!data ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Empty icon={<Store className="size-5" />} title={data.requests.length ? 'No requests match these filters' : 'No tent requests yet'} sub="Requests from the website’s tent form appear here." />
      ) : (
        <ul className="space-y-3">
          {list.map((r) => (
            <Row key={r.id} r={r} onChange={replace} onDelete={remove} />
          ))}
        </ul>
      )}
    </>
  )
}
