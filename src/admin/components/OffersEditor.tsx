import { Settings2, Sparkles } from 'lucide-react'
import { Tent } from '../../art/Stickers'
import { Link } from '../../lib/router'
import { cn } from '../../lib/utils'
import { sizeLabel, unitLabel, type CatalogData } from '../catalog'
import { Input, MoneyInput, money } from '../ui'

export type TentOfferState = Record<number, { on: boolean; capacity: string; price: number | null }>
export type ServiceOfferState = Record<number, { on: boolean; price: number | null }>

function Check({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} aria-label={label} className="size-4 shrink-0 cursor-pointer rounded border-zinc-300 accent-violet-600" />
}

/** Which tent types and services this festival offers, how many tents, and price overrides. */
export function OffersEditor({
  catalog,
  tents,
  services,
  taken,
  onTents,
  onServices,
  pricingOff,
}: {
  catalog: CatalogData
  tents: TentOfferState
  services: ServiceOfferState
  taken: Record<number, number>
  onTents: (s: TentOfferState) => void
  onServices: (s: ServiceOfferState) => void
  pricingOff: boolean
}) {
  const cur = catalog.settings.currency
  const tentRows = catalog.tentTypes.filter((t) => t.active || tents[t.id]?.on)
  const serviceRows = catalog.services.filter((s) => s.active || services[s.id]?.on)
  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-zinc-700">Tent types</h3>
          <Link to="/admin/pricing" className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 hover:underline">
            <Settings2 className="size-3.5" /> Manage tent types & services
          </Link>
        </div>
        <div className="overflow-hidden rounded-lg border border-zinc-200">
          {tentRows.map((t) => {
            const st = tents[t.id] ?? { on: false, capacity: '', price: null }
            const used = taken[t.id] ?? 0
            const cap = st.capacity === '' ? null : Number(st.capacity)
            const pct = cap ? Math.min(100, Math.round((used / cap) * 100)) : 0
            const update = (p: Partial<typeof st>) => onTents({ ...tents, [t.id]: { ...st, ...p } })
            return (
              <div key={t.id} className={cn('grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 border-b border-zinc-100 p-3 last:border-b-0 sm:grid-cols-[auto_minmax(0,1fr)_120px_150px] sm:items-center', !st.on && 'bg-zinc-50/70')}>
                <Check on={st.on} onChange={(on) => update({ on })} label={`Offer ${t.name.en}`} />
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="w-8 shrink-0">
                    <Tent c={t.color} className="block h-auto w-full" />
                  </span>
                  <div className="min-w-0">
                    <div className={cn('truncate text-sm font-medium', st.on ? 'text-zinc-900' : 'text-zinc-500')}>
                      {t.name.en} {!t.active && <span className="text-xs text-amber-700">(switched off)</span>}
                    </div>
                    <div className="truncate text-xs text-zinc-500">
                      {[sizeLabel(t), `${money(t.price, cur)}${t.price !== null ? ` ${unitLabel(t.unit)}` : ''}`].filter(Boolean).join(' · ')}
                    </div>
                    {st.on && (
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-500">
                        <span className="h-1.5 w-20 overflow-hidden rounded-full bg-zinc-200">
                          <span className={cn('block h-full rounded-full', pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: cap ? `${pct}%` : used ? '100%' : '0%' }} />
                        </span>
                        {used} booked{cap !== null ? ` of ${cap}` : ''}
                      </div>
                    )}
                  </div>
                </div>
                {st.on && (
                  <>
                    <label className="col-start-2 flex flex-col gap-1 text-xs text-zinc-500 sm:col-start-auto">
                      How many tents
                      <Input inputMode="numeric" value={st.capacity} placeholder="No limit" onChange={(e) => /^\d{0,5}$/.test(e.target.value) && update({ capacity: e.target.value })} />
                    </label>
                    <label className="col-start-2 flex flex-col gap-1 text-xs text-zinc-500 sm:col-start-auto">
                      Price here {pricingOff && '(hidden)'}
                      <MoneyInput value={st.price} onChange={(price) => update({ price })} currency={cur} placeholder={t.price !== null ? `${t.price / 100} (default)` : 'Default'} ariaLabel={`Price of ${t.name.en} at this festival`} />
                    </label>
                  </>
                )}
              </div>
            )
          })}
          {tentRows.length === 0 && <p className="p-4 text-sm text-zinc-500">No tent types yet. Add some under Tents & pricing.</p>}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-medium text-zinc-700">Extra services</h3>
        <div className="overflow-hidden rounded-lg border border-zinc-200">
          {serviceRows.map((s) => {
            const st = services[s.id] ?? { on: false, price: null }
            const update = (p: Partial<typeof st>) => onServices({ ...services, [s.id]: { ...st, ...p } })
            return (
              <div key={s.id} className={cn('grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 border-b border-zinc-100 p-3 last:border-b-0 sm:grid-cols-[auto_minmax(0,1fr)_150px]', !st.on && 'bg-zinc-50/70')}>
                <Check on={st.on} onChange={(on) => update({ on })} label={`Offer ${s.name.en}`} />
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-md bg-violet-50 text-violet-600">
                    <Sparkles className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <div className={cn('truncate text-sm font-medium', st.on ? 'text-zinc-900' : 'text-zinc-500')}>{s.name.en}</div>
                    <div className="truncate text-xs text-zinc-500">
                      {[`${money(s.price, cur)}${s.price !== null ? ` ${unitLabel(s.unit)}` : ''}`, s.tentTypes.length ? `only ${s.tentTypes.map((k) => catalog.tentTypes.find((t) => t.key === k)?.name.en ?? k).join(', ')}` : 'every tent'].join(' · ')}
                    </div>
                  </div>
                </div>
                {st.on && (
                  <label className="col-start-2 flex flex-col gap-1 text-xs text-zinc-500 sm:col-start-auto">
                    Price here {pricingOff && '(hidden)'}
                    <MoneyInput value={st.price} onChange={(price) => update({ price })} currency={cur} placeholder={s.price !== null ? `${s.price / 100} (default)` : 'Default'} ariaLabel={`Price of ${s.name.en} at this festival`} />
                  </label>
                )}
              </div>
            )
          })}
          {serviceRows.length === 0 && <p className="p-4 text-sm text-zinc-500">No services yet. Add some under Tents & pricing.</p>}
        </div>
      </div>
    </div>
  )
}
