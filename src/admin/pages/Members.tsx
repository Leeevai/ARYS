import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { BadgeCheck, Download, Search, ShieldPlus, Trash2, Users } from 'lucide-react'
import { formatPhone } from '../../lib/phone'
import type { User } from '../../lib/auth'
import { api, ApiError } from '../../lib/api'
import { useApi } from '../useApi'
import { Badge, Button, Empty, Input, PageHeader, Select, Skeleton, lbl, relative, useConfirm } from '../ui'
import { PermissionsDialog } from './Admins'

const INTERESTS = ['christmas', 'ramadan', 'kids', 'food', 'music', 'selling']
const PALETTE = ['#ff3c8e', '#ff7a1a', '#f59e0b', '#10b981', '#38bdf8', '#7c4dff']

export default function Members({ user }: { user: User }) {
  const { data, error, setData } = useApi<{ users: User[] }>('/api/admin/users?kind=members')
  const [q, setQ] = useState('')
  const [interest, setInterest] = useState('')
  const [promote, setPromote] = useState<User | null>(null)
  const confirm = useConfirm()

  const list = useMemo(
    () =>
      (data?.users ?? []).filter((u) => {
        if (interest && !u.interests.includes(interest)) return false
        const hay = `${u.name} ${u.email ?? ''} ${u.phone ?? ''}`.toLowerCase()
        return !q || hay.includes(q.toLowerCase())
      }),
    [data, q, interest],
  )

  const remove = async (u: User) => {
    if (!(await confirm({ title: `Remove ${u.name}?`, body: 'Their account and details will be deleted.', confirmLabel: 'Remove', danger: true }))) return
    try {
      await api(`/api/admin/users/${u.id}`, { method: 'DELETE' })
      setData((d) => (d ? { users: d.users.filter((x) => x.id !== u.id) } : d))
      toast.success('Member removed')
    } catch (err) {
      toast.error((err as ApiError).message)
    }
  }

  return (
    <>
      <PageHeader
        title="Members"
        sub={`People in the ARYS family: everyone who joined on the website or created an account.${data ? ` ${data.users.length} in total.` : ''}`}
        actions={
          <a href="/api/admin/export/members.csv" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 text-sm font-medium hover:bg-zinc-50">
            <Download className="size-4" /> Export CSV
          </a>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <Input placeholder="Search name, email or phone…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        <Select value={interest} onChange={(e) => setInterest(e.target.value)} className="sm:w-52" aria-label="Interest">
          <option value="">All interests</option>
          {INTERESTS.map((i) => (
            <option key={i} value={i}>
              {lbl(i)}
            </option>
          ))}
        </Select>
      </div>
      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!data ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Empty icon={<Users className="size-5" />} title={data.users.length ? 'Nobody matches' : 'No members yet'} sub="Sign-ups from the website appear here." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,.04)]">
          <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1fr)_110px_96px] gap-4 border-b border-zinc-100 bg-zinc-50/70 px-4 py-2.5 text-xs font-medium tracking-wide text-zinc-500 uppercase md:grid">
            <span>Member</span>
            <span>Interests</span>
            <span>Account</span>
            <span>Joined</span>
            <span />
          </div>
          <ul className="divide-y divide-zinc-100">
            {list.map((u) => (
              <li key={u.id} className="grid gap-2 px-4 py-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1fr)_110px_96px] md:items-center md:gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold text-white" style={{ background: PALETTE[u.id % PALETTE.length] }}>
                    {u.name.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-zinc-900">{u.name}</div>
                    <div className="truncate text-xs text-zinc-500">
                      {u.email ? (
                        <a href={`mailto:${u.email}`} className="hover:text-violet-700">
                          {u.email}
                        </a>
                      ) : null}
                      {u.email && u.emailVerified ? <BadgeCheck aria-label="Email verified" className="ml-0.5 inline size-3.5 align-[-2px] text-emerald-600" /> : null}
                      {u.email && u.phone ? ' · ' : ''}
                      {u.phone ? (
                        <a href={`https://wa.me/${u.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="hover:text-emerald-700">
                          {formatPhone(u.phone)}
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {u.interests.length ? u.interests.map((i) => <Badge key={i}>{lbl(i)}</Badge>) : <span className="text-xs text-zinc-400">—</span>}
                </div>
                <div className="flex flex-wrap gap-1 text-xs">
                  <Badge tone={u.hasPassword ? 'violet' : 'zinc'}>{u.hasPassword ? 'Can sign in' : 'Contact only'}</Badge>
                  <Badge>{u.lang.toUpperCase()}</Badge>
                </div>
                <span className="text-xs text-zinc-500">{relative(u.createdAt)}</span>
                <div className="flex justify-end gap-1">
                  {user.perms.admins && u.email && (
                    <Button size="sm" variant="ghost" onClick={() => setPromote(u)} title="Make admin" aria-label={`Make ${u.name} an admin`}>
                      <ShieldPlus className="size-4" />
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" className="text-zinc-400 hover:bg-red-50 hover:text-red-600" onClick={() => remove(u)} aria-label={`Remove ${u.name}`}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {promote && (
        <PermissionsDialog
          target={promote}
          promote
          onClose={() => setPromote(null)}
          onSaved={(u) => {
            setData((d) => (d ? { users: d.users.filter((x) => x.id !== u.id) } : d))
            setPromote(null)
            toast.success(`${u.name} is now an admin`)
          }}
        />
      )}
    </>
  )
}
