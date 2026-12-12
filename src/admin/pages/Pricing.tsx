import { useState } from 'react'
import { toast } from 'sonner'
import { Pencil, Plus, Sparkles, Store, Trash2 } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import { Tent } from '../../art/Stickers'
import { cn } from '../../lib/utils'
import { useApi } from '../useApi'
import { AdminModal, Badge, Button, Card, Empty, Field, Input, MoneyInput, PageHeader, Select, Skeleton, Switch, Textarea, money, useConfirm } from '../ui'
import { sizeLabel, unitLabel, type CatalogData, type Service, type TentType } from '../catalog'

const SWATCHES = ['#ff3c8e', '#ffc83d', '#1fd1a1', '#7c4dff', '#ff7a1a', '#22a7ff', '#e8344e', '#127a55', '#1e1030']

type TentForm = Omit<TentType, 'id' | 'key' | 'requests' | 'festivals'>
type ServiceForm = Omit<Service, 'id' | 'key' | 'festivals'>

const blankTent: TentForm = { name: { en: '', ar: '' }, description: { en: '', ar: '' }, width: null, depth: null, price: null, unit: 'event', color: '#ffc83d', active: true, sort: 0 }
const blankService: ServiceForm = { name: { en: '', ar: '' }, description: { en: '', ar: '' }, price: null, unit: 'event', maxQty: 1, tentTypes: [], active: true, sort: 0 }

function LocInputs({ label, value, onChange, required, multiline }: { label: string; value: { en: string; ar: string }; onChange: (v: { en: string; ar: string }) => void; required?: boolean; multiline?: boolean }) {
  const C = multiline ? Textarea : Input
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={`${label} · English`}>
        <C value={value.en} onChange={(e) => onChange({ ...value, en: e.target.value })} required={required} rows={2} />
      </Field>
      <Field label={`${label} · Arabic`}>
        <C dir="rtl" value={value.ar} onChange={(e) => onChange({ ...value, ar: e.target.value })} required={required} rows={2} />
      </Field>
    </div>
  )
}

function PriceFields({ price, unit, currency, onPrice, onUnit, pricingOff }: { price: number | null; unit: 'event' | 'day'; currency: string; onPrice: (v: number | null) => void; onUnit: (u: 'event' | 'day') => void; pricingOff: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Price" hint={pricingOff ? 'prices are hidden on the website' : 'empty = on request'}>
        <MoneyInput value={price} onChange={onPrice} currency={currency} />
      </Field>
      <Field label="Charged">
        <Select value={unit} onChange={(e) => onUnit(e.target.value as 'event' | 'day')}>
          <option value="event">Once, for the whole festival</option>
          <option value="day">Per festival day</option>
        </Select>
      </Field>
    </div>
  )
}

function TentDialog({ initial, id, currency, pricingOff, onClose, onSaved }: { initial: TentForm; id: number | null; currency: string; pricingOff: boolean; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<TentForm>(initial)
  const [busy, setBusy] = useState(false)
  const confirm = useConfirm()
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await api(id ? `/api/admin/tent-types/${id}` : '/api/admin/tent-types', { method: id ? 'PUT' : 'POST', body: f })
      toast.success(id ? 'Tent type saved' : 'Tent type added')
      onSaved()
    } catch (err) {
      toast.error((err as ApiError).message)
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    if (!id || !(await confirm({ title: `Delete “${f.name.en}”?`, body: 'It is removed from every festival. If vendors already asked for it, switch it off instead.', confirmLabel: 'Delete', danger: true }))) return
    try {
      await api(`/api/admin/tent-types/${id}`, { method: 'DELETE' })
      toast.success('Tent type deleted')
      onSaved()
    } catch (err) {
      toast.error((err as ApiError).message)
    }
  }
  return (
    <AdminModal open onClose={onClose} title={id ? `Edit ${initial.name.en}` : 'New tent type'} wide>
      <form onSubmit={save} className="space-y-4">
        <LocInputs label="Name" value={f.name} onChange={(name) => setF({ ...f, name })} required />
        <LocInputs label="Short description" value={f.description} onChange={(description) => setF({ ...f, description })} multiline />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Width" hint="metres">
            <Input inputMode="decimal" value={f.width ?? ''} onChange={(e) => setF({ ...f, width: e.target.value ? Number(e.target.value.replace(',', '.')) || null : null })} placeholder="3" />
          </Field>
          <Field label="Depth" hint="metres">
            <Input inputMode="decimal" value={f.depth ?? ''} onChange={(e) => setF({ ...f, depth: e.target.value ? Number(e.target.value.replace(',', '.')) || null : null })} placeholder="3" />
          </Field>
        </div>
        <PriceFields price={f.price} unit={f.unit} currency={currency} pricingOff={pricingOff} onPrice={(price) => setF({ ...f, price })} onUnit={(unit) => setF({ ...f, unit })} />
        <Field label="Colour on the website" group>
          <div className="flex flex-wrap items-center gap-2">
            {SWATCHES.map((c) => (
              <button type="button" key={c} onClick={() => setF({ ...f, color: c })} aria-label={c} aria-pressed={f.color === c} className={cn('size-8 rounded-full border-2 border-white ring-1 ring-zinc-300', f.color === c && 'ring-2 ring-violet-600')} style={{ background: c }} />
            ))}
            <input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} aria-label="Custom colour" className="size-8 cursor-pointer rounded-full border border-zinc-300 bg-white p-0.5" />
            <span className="ms-2 w-10">
              <Tent c={f.color} className="block h-auto w-full" />
            </span>
          </div>
        </Field>
        <Switch checked={f.active} onChange={(active) => setF({ ...f, active })} label="Available" description="Switched off: hidden from every festival, past requests keep it" />
        <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-4">
          {id ? (
            <Button type="button" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={remove}>
              <Trash2 className="size-4" /> Delete
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busy}>
              {id ? 'Save' : 'Add tent type'}
            </Button>
          </div>
        </div>
      </form>
    </AdminModal>
  )
}

function ServiceDialog({ initial, id, currency, pricingOff, tentTypes, onClose, onSaved }: { initial: ServiceForm; id: number | null; currency: string; pricingOff: boolean; tentTypes: TentType[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<ServiceForm>(initial)
  const [busy, setBusy] = useState(false)
  const confirm = useConfirm()
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await api(id ? `/api/admin/services/${id}` : '/api/admin/services', { method: id ? 'PUT' : 'POST', body: f })
      toast.success(id ? 'Service saved' : 'Service added')
      onSaved()
    } catch (err) {
      toast.error((err as ApiError).message)
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    if (!id || !(await confirm({ title: `Delete “${f.name.en}”?`, body: 'It is removed from every festival. Past requests keep their copy.', confirmLabel: 'Delete', danger: true }))) return
    try {
      await api(`/api/admin/services/${id}`, { method: 'DELETE' })
      toast.success('Service deleted')
      onSaved()
    } catch (err) {
      toast.error((err as ApiError).message)
    }
  }
  const all = f.tentTypes.length === 0
  return (
    <AdminModal open onClose={onClose} title={id ? `Edit ${initial.name.en}` : 'New service'} wide>
      <form onSubmit={save} className="space-y-4">
        <LocInputs label="Name" value={f.name} onChange={(name) => setF({ ...f, name })} required />
        <LocInputs label="Short description" value={f.description} onChange={(description) => setF({ ...f, description })} multiline />
        <PriceFields price={f.price} unit={f.unit} currency={currency} pricingOff={pricingOff} onPrice={(price) => setF({ ...f, price })} onUnit={(unit) => setF({ ...f, unit })} />
        <Field label="Most a vendor can ask for" hint="1 = a simple tick box">
          <Input type="number" min={1} max={20} value={f.maxQty} onChange={(e) => setF({ ...f, maxQty: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })} />
        </Field>
        <Field label="Offered with" group>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setF({ ...f, tentTypes: [] })} aria-pressed={all} className={cn('rounded-full border px-3 py-1 text-sm font-medium', all ? 'border-violet-600 bg-violet-600 text-white' : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50')}>
              Every tent
            </button>
            {tentTypes.map((t) => {
              const on = f.tentTypes.includes(t.key)
              return (
                <button
                  type="button"
                  key={t.key}
                  aria-pressed={on}
                  onClick={() => setF({ ...f, tentTypes: on ? f.tentTypes.filter((k) => k !== t.key) : [...f.tentTypes, t.key] })}
                  className={cn('rounded-full border px-3 py-1 text-sm font-medium', on ? 'border-violet-600 bg-violet-50 text-violet-700' : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50')}
                >
                  {t.name.en}
                </button>
              )
            })}
          </div>
        </Field>
        <Switch checked={f.active} onChange={(active) => setF({ ...f, active })} label="Available" description="Switched off: hidden from every festival" />
        <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-4">
          {id ? (
            <Button type="button" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={remove}>
              <Trash2 className="size-4" /> Delete
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busy}>
              {id ? 'Save' : 'Add service'}
            </Button>
          </div>
        </div>
      </form>
    </AdminModal>
  )
}

export default function Pricing() {
  const { data, error, reload, setData } = useApi<CatalogData>('/api/admin/catalog')
  const [tentDialog, setTentDialog] = useState<{ id: number | null; initial: TentForm } | null>(null)
  const [serviceDialog, setServiceDialog] = useState<{ id: number | null; initial: ServiceForm } | null>(null)

  const saveSettings = async (patch: Partial<CatalogData['settings']>) => {
    if (!data) return
    const prev = data.settings
    setData({ ...data, settings: { ...prev, ...patch } })
    try {
      await api('/api/admin/settings', { method: 'PUT', body: patch })
      toast.success('Saved')
    } catch (err) {
      setData({ ...data, settings: prev })
      toast.error((err as ApiError).message)
    }
  }

  if (error) return <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-28" />
        <Skeleton className="h-64" />
      </div>
    )
  }
  const { settings, tentTypes, services } = data
  const cur = settings.currency
  const off = !settings.pricingEnabled
  const done = () => {
    setTentDialog(null)
    setServiceDialog(null)
    reload()
  }

  return (
    <>
      <PageHeader title="Tents & pricing" sub="The tent types and extra services vendors can ask for, and what they cost. Each festival picks which ones it offers, how many tents, and can change prices." />

      <div className="space-y-4">
        <Card title="Pricing">
          <div className="grid gap-4 sm:grid-cols-[1fr_200px] sm:items-center">
            <Switch checked={settings.pricingEnabled} onChange={(v) => saveSettings({ pricingEnabled: v })} label="Show prices on the website" description="Switched off: vendors see no prices or estimates anywhere (each festival can also hide its own)" />
            <Field label="Currency">
              <Select value={cur} onChange={(e) => saveSettings({ currency: e.target.value })}>
                {data.currencies.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </Card>

        <Card
          title="Tent types"
          pad={false}
          actions={
            <Button size="sm" variant="primary" onClick={() => setTentDialog({ id: null, initial: { ...blankTent, sort: tentTypes.length + 1 } })}>
              <Plus className="size-4" /> Add tent type
            </Button>
          }
        >
          {tentTypes.length === 0 ? (
            <Empty icon={<Store className="size-5" />} title="No tent types yet" sub="Add the tents vendors can book." />
          ) : (
            <ul className="divide-y divide-zinc-100">
              {tentTypes.map((t) => (
                <li key={t.id} className={cn('flex items-center gap-3 px-4 py-3 sm:px-5', !t.active && 'opacity-60')}>
                  <span className="w-10 shrink-0">
                    <Tent c={t.color} className="block h-auto w-full" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-zinc-900">{t.name.en}</span>
                      <span className="text-sm text-zinc-400" dir="rtl">
                        {t.name.ar}
                      </span>
                      {!t.active && <Badge>Off</Badge>}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {[sizeLabel(t), `${money(t.price, cur)}${t.price !== null ? ` ${unitLabel(t.unit)}` : ''}`, `${t.festivals ?? 0} festival${t.festivals === 1 ? '' : 's'}`, `${t.requests ?? 0} request${t.requests === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" aria-label={`Edit ${t.name.en}`} onClick={() => setTentDialog({ id: t.id, initial: { name: t.name, description: t.description, width: t.width, depth: t.depth, price: t.price, unit: t.unit, color: t.color, active: t.active, sort: t.sort } })}>
                    <Pencil className="size-4" /> <span className="hidden sm:inline">Edit</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Extra services"
          pad={false}
          actions={
            <Button size="sm" variant="primary" onClick={() => setServiceDialog({ id: null, initial: { ...blankService, sort: services.length + 1 } })}>
              <Plus className="size-4" /> Add service
            </Button>
          }
        >
          {services.length === 0 ? (
            <Empty icon={<Sparkles className="size-5" />} title="No services yet" sub="Electricity, water, extra tables… anything vendors can add to their tent." />
          ) : (
            <ul className="divide-y divide-zinc-100">
              {services.map((s) => (
                <li key={s.id} className={cn('flex items-center gap-3 px-4 py-3 sm:px-5', !s.active && 'opacity-60')}>
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-violet-50 text-violet-600">
                    <Sparkles className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-zinc-900">{s.name.en}</span>
                      <span className="text-sm text-zinc-400" dir="rtl">
                        {s.name.ar}
                      </span>
                      {!s.active && <Badge>Off</Badge>}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {[
                        `${money(s.price, cur)}${s.price !== null ? ` ${unitLabel(s.unit)}` : ''}`,
                        s.maxQty > 1 ? `up to ${s.maxQty}` : null,
                        s.tentTypes.length ? `only ${s.tentTypes.map((k) => tentTypes.find((t) => t.key === k)?.name.en ?? k).join(', ')}` : 'every tent',
                        `${s.festivals ?? 0} festival${s.festivals === 1 ? '' : 's'}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" aria-label={`Edit ${s.name.en}`} onClick={() => setServiceDialog({ id: s.id, initial: { name: s.name, description: s.description, price: s.price, unit: s.unit, maxQty: s.maxQty, tentTypes: s.tentTypes, active: s.active, sort: s.sort } })}>
                    <Pencil className="size-4" /> <span className="hidden sm:inline">Edit</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {tentDialog && <TentDialog {...tentDialog} currency={cur} pricingOff={off} onClose={() => setTentDialog(null)} onSaved={done} />}
      {serviceDialog && <ServiceDialog {...serviceDialog} currency={cur} pricingOff={off} tentTypes={tentTypes} onClose={() => setServiceDialog(null)} onSaved={done} />}
    </>
  )
}
