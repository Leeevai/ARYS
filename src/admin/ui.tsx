/**
 * Admin UI kit: calm, dense, Cloudflare-dashboard-like surfaces with ARYS accents.
 * Accessible primitives come from React Aria (Switch, Modal/Dialog).
 */
import { createContext, useCallback, useContext, useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Dialog, Heading, Modal, ModalOverlay, Switch as AriaSwitch } from 'react-aria-components'
import { Loader2 } from 'lucide-react'
import { cn } from '../lib/utils'

/* ---------- layout ---------- */

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold tracking-tight text-zinc-900 sm:text-2xl">{title}</h1>
        {sub && <p className="mt-1 text-sm text-zinc-500">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ title, actions, children, className, pad = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cn('rounded-xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,.04)]', className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3 sm:px-5">
          <h2 className="text-[15px] font-semibold text-zinc-900">{title}</h2>
          {actions}
        </header>
      )}
      <div className={cn(pad && 'p-4 sm:p-5')}>{children}</div>
    </section>
  )
}

export function Empty({ icon, title, sub, action }: { icon?: ReactNode; title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center">
      {icon && <div className="mb-1 grid size-11 place-items-center rounded-full bg-zinc-100 text-zinc-500">{icon}</div>}
      <p className="font-semibold text-zinc-900">{title}</p>
      {sub && <p className="max-w-sm text-sm text-zinc-500">{sub}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-zinc-200/70', className)} />
}

/* ---------- controls ---------- */

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
const BTN: Record<BtnVariant, string> = {
  primary: 'bg-violet-600 text-white shadow-sm hover:bg-violet-700 border border-violet-700/20',
  secondary: 'bg-white text-zinc-800 border border-zinc-300 shadow-[0_1px_2px_rgba(16,24,40,.05)] hover:bg-zinc-50',
  ghost: 'text-zinc-700 hover:bg-zinc-100',
  danger: 'bg-white text-red-600 border border-red-200 hover:bg-red-50',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md'; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-violet-500/50 disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'h-8 px-2.5 text-[13px]' : 'h-9 px-3.5 text-sm',
        BTN[variant],
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

export const controlCls =
  'h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 shadow-[0_1px_2px_rgba(16,24,40,.04)] outline-none transition placeholder:text-zinc-400 focus:border-violet-500 focus:ring-3 focus:ring-violet-500/15 disabled:bg-zinc-50'

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(controlCls, props.className)} />
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(controlCls, 'h-auto min-h-20 py-2 leading-relaxed', props.className)} />
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn(controlCls, 'pe-8', props.className)} />
}

/** Labelled control. Use `group` for a set of buttons (a <label> may only wrap one control). */
export function Field({ label, hint, children, className, group }: { label: string; hint?: ReactNode; children: ReactNode; className?: string; group?: boolean }) {
  const head = (
    <span className="flex items-baseline justify-between gap-2 text-[13px] font-medium text-zinc-700">
      {label}
      {hint && <span className="text-xs font-normal text-zinc-400">{hint}</span>}
    </span>
  )
  if (group) {
    return (
      <div role="group" aria-label={label} className={cn('flex flex-col gap-1.5', className)}>
        {head}
        {children}
      </div>
    )
  }
  return (
    <label className={cn('flex flex-col gap-1.5', className)}>
      {head}
      {children}
    </label>
  )
}

export function Badge({ children, tone = 'zinc', className }: { children: ReactNode; tone?: 'zinc' | 'green' | 'amber' | 'blue' | 'violet' | 'red' | 'pink'; className?: string }) {
  const tones = {
    zinc: 'bg-zinc-100 text-zinc-700 ring-zinc-200',
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    amber: 'bg-amber-50 text-amber-800 ring-amber-200',
    blue: 'bg-sky-50 text-sky-700 ring-sky-200',
    violet: 'bg-violet-50 text-violet-700 ring-violet-200',
    red: 'bg-red-50 text-red-700 ring-red-200',
    pink: 'bg-pink-50 text-pink-700 ring-pink-200',
  }
  return <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset', tones[tone], className)}>{children}</span>
}

export function Switch({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  return (
    <AriaSwitch isSelected={checked} onChange={onChange} isDisabled={disabled} className="group flex cursor-pointer items-start justify-between gap-4 data-[disabled]:cursor-not-allowed">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-zinc-900 group-data-[disabled]:text-zinc-500">{label}</span>
        {description && <span className="block text-xs text-zinc-500">{description}</span>}
      </span>
      <span className="mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full bg-zinc-300 p-0.5 transition-colors group-data-[disabled]:opacity-50 group-data-[focus-visible]:ring-2 group-data-[focus-visible]:ring-violet-500/50 group-data-[selected]:bg-violet-600">
        <span className="size-4 rounded-full bg-white shadow transition-transform group-data-[selected]:translate-x-4" />
      </span>
    </AriaSwitch>
  )
}

/* ---------- modal & confirm ---------- */

export function AdminModal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <ModalOverlay
      isOpen={open}
      onOpenChange={(o) => !o && onClose()}
      isDismissable
      className="fixed inset-0 z-[80] flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-[2px] data-[entering]:animate-[fade-in_.15s_ease] sm:items-center sm:p-4"
    >
      <Modal className={cn('max-h-[92svh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-2xl outline-none data-[entering]:animate-[pop-in_.2s_ease] sm:rounded-2xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
        <Dialog className="outline-none">
          <div className="border-b border-zinc-100 px-5 py-4">
            <Heading slot="title" className="text-base font-semibold text-zinc-900">
              {title}
            </Heading>
          </div>
          <div className="p-5">{children}</div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}

type ConfirmOpts = { title: string; body?: string; confirmLabel?: string; danger?: boolean }
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null)
  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), [])
  const close = (v: boolean) => {
    state?.resolve(v)
    setState(null)
  }
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <AdminModal open={!!state} onClose={() => close(false)} title={state?.title ?? ''}>
        {state?.body && <p className="mb-5 text-sm text-zinc-600">{state.body}</p>}
        <div className="flex justify-end gap-2">
          <Button onClick={() => close(false)}>Cancel</Button>
          <Button variant={state?.danger ? 'danger' : 'primary'} className={state?.danger ? 'border-red-600 bg-red-600 text-white hover:bg-red-700' : ''} onClick={() => close(true)} autoFocus>
            {state?.confirmLabel ?? 'Confirm'}
          </Button>
        </div>
      </AdminModal>
    </ConfirmCtx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useConfirm = () => useContext(ConfirmCtx)

/* ---------- formatting ---------- */

/** D1 UTC "YYYY-MM-DD HH:MM:SS" or ISO → "12 Dec, 14:05" in Beirut time */
// eslint-disable-next-line react-refresh/only-export-components
export function beirutTime(v: string | null | undefined, withYear = false) {
  if (!v) return '—'
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v) ? v.replace(' ', 'T') + 'Z' : v
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Beirut',
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

// eslint-disable-next-line react-refresh/only-export-components
export function relative(v: string | null | undefined) {
  if (!v) return 'never'
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v) ? v.replace(' ', 'T') + 'Z' : v
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  if (diff < 60) return 'just now'
  if (diff < 3600) return rtf.format(-Math.round(diff / 60), 'minute')
  if (diff < 86400) return rtf.format(-Math.round(diff / 3600), 'hour')
  if (diff < 86400 * 30) return rtf.format(-Math.round(diff / 86400), 'day')
  return beirutTime(v, true)
}

export const LABELS: Record<string, string> = {
  christmas: 'Christmas', ramadan: 'Ramadan', spring: 'Spring', summer: 'Summer',
  kids: 'Kids', food: 'Food', music: 'Music', selling: 'Selling', sweets: 'Sweets', crafts: 'Crafts & gifts', fashion: 'Fashion', other: 'Other',
  mini: 'Mini stall', classic: 'Classic tent', corner: 'Corner tent',
  new: 'New', contacted: 'Contacted', confirmed: 'Confirmed', declined: 'Declined',
  free: 'Free entry', night: 'Night market', family: 'Family',
  open: 'Tents open', soon: 'Tents soon', closed: 'Tents full',
}
// eslint-disable-next-line react-refresh/only-export-components
export const lbl = (k: string) => LABELS[k] ?? k

/* ---------- money ---------- */

/** Amount in the currency's minor unit (cents). Empty = `null` ("on request"). */
export function MoneyInput({
  value,
  onChange,
  currency,
  placeholder = 'On request',
  id,
  ariaLabel,
}: {
  value: number | null
  onChange: (v: number | null) => void
  currency: string
  placeholder?: string
  id?: string
  ariaLabel?: string
}) {
  const show = (v: number | null) => (v === null ? '' : String(v / 100))
  const [text, setText] = useState(show(value))
  useEffect(() => setText(show(value)), [value])
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-medium text-zinc-400">{currency}</span>
      <input
        id={id}
        aria-label={ariaLabel}
        inputMode="decimal"
        className={cn(controlCls, 'pl-12 tabular-nums')}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          const t = e.target.value.replace(',', '.')
          if (!/^\d*\.?\d{0,2}$/.test(t)) return
          setText(t)
          onChange(t === '' || t === '.' ? null : Math.round(parseFloat(t) * 100))
        }}
      />
    </div>
  )
}

export function money(minor: number | null | undefined, currency: string) {
  if (minor === null || minor === undefined) return 'On request'
  const v = minor / 100
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }).format(v)
  } catch {
    return `${v} ${currency}`
  }
}
