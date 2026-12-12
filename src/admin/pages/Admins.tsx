import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Check, Copy, KeyRound, Lock, Plus, ShieldCheck, ShieldOff, Trash2, UserX } from 'lucide-react'
import type { Perms, User } from '../../lib/auth'
import { api, ApiError } from '../../lib/api'
import { useApi } from '../useApi'
import { AdminModal, Badge, Button, Card, Empty, Field, Input, PageHeader, Skeleton, Switch, relative, useConfirm } from '../ui'

const PERMS: { key: keyof Perms; label: string; description: string }[] = [
  { key: 'events', label: 'Festivals', description: 'Create, edit and delete festivals and their photos' },
  { key: 'tents', label: 'Tent requests', description: 'See vendor requests and update their status' },
  { key: 'members', label: 'Members', description: 'See and export members, remove members' },
  { key: 'admins', label: 'Admins & access', description: 'Add admins, change permissions, see the activity log' },
]

function PasswordReveal({ name, password, onDone }: { name: string; password: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        Here is <b>{name}</b>’s password. Share it privately (for example on WhatsApp). It won’t be shown again, but they can change it from <i>My account</i>.
      </p>
      <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
        <code className="flex-1 font-mono text-[15px] font-semibold tracking-wide break-all text-zinc-900">{password}</code>
        <Button
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(password)
            setCopied(true)
          }}
        >
          {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <div className="flex justify-end">
        <Button variant="primary" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  )
}

/** Give a member admin rights (promote) or edit an admin's permissions. */
export function PermissionsDialog({ target, promote, onClose, onSaved }: { target: User; promote?: boolean; onClose: () => void; onSaved: (u: User) => void }) {
  const [perms, setPerms] = useState<Perms>(promote ? { events: true, tents: true, members: false, admins: false } : target.perms)
  const [busy, setBusy] = useState(false)
  const [password, setPassword] = useState<string | null>(null)
  const [saved, setSaved] = useState<User | null>(null)

  const save = async () => {
    setBusy(true)
    try {
      const d = await api<{ user: User }>(`/api/admin/users/${target.id}`, { method: 'PATCH', body: { isAdmin: true, perms } })
      // a fresh password when they had none, or the server dropped an unconfirmed one
      if (promote && !d.user.hasPassword) {
        const p = await api<{ password: string }>(`/api/admin/users/${target.id}/password`, { method: 'POST' })
        setSaved(d.user)
        setPassword(p.password)
      } else {
        onSaved(d.user)
      }
    } catch (err) {
      toast.error((err as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AdminModal open onClose={onClose} title={password ? 'Admin password' : promote ? `Make ${target.name} an admin` : `Permissions for ${target.name}`}>
      {password && saved ? (
        <PasswordReveal name={target.name} password={password} onDone={() => onSaved(saved)} />
      ) : (
        <div className="space-y-4">
          {PERMS.map((p) => (
            <Switch key={p.key} checked={perms[p.key]} onChange={(v) => setPerms({ ...perms, [p.key]: v })} label={p.label} description={p.description} />
          ))}
          {promote && (!target.hasPassword || !target.emailVerified) && (
            <p className="rounded-lg bg-violet-50 p-3 text-xs text-violet-800">
              {target.hasPassword ? 'Their email isn’t confirmed yet, so for safety we’ll replace their password with a new one on the next step.' : 'They don’t have a password yet. We’ll create one for them on the next step.'}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" loading={busy} onClick={save}>
              {promote ? 'Make admin' : 'Save'}
            </Button>
          </div>
        </div>
      )}
    </AdminModal>
  )
}

function AddAdmin({ onClose, onCreated }: { onClose: () => void; onCreated: (u: User) => void }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '' })
  const [perms, setPerms] = useState<Perms>({ events: true, tents: true, members: false, admins: false })
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState<{ user: User; password: string } | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const d = await api<{ user: User; password: string }>('/api/admin/users', { method: 'POST', body: { ...form, phone: form.phone || null, isAdmin: true, perms } })
      setCreated(d)
    } catch (err) {
      toast.error((err as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AdminModal open onClose={created ? () => onCreated(created.user) : onClose} title={created ? 'Admin created' : 'Add an admin'}>
      {created ? (
        <PasswordReveal name={created.user.name} password={created.password} onDone={() => onCreated(created.user)} />
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Full name">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus />
          </Field>
          <Field label="Email" hint="they sign in with this">
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </Field>
          <Field label="Phone" hint="optional">
            <Input type="tel" inputMode="tel" dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="03 123 456 or +971…" />
          </Field>
          <div className="space-y-3 rounded-lg border border-zinc-200 p-3">
            <div className="text-xs font-medium tracking-wide text-zinc-500 uppercase">Permissions</div>
            {PERMS.map((p) => (
              <Switch key={p.key} checked={perms[p.key]} onChange={(v) => setPerms({ ...perms, [p.key]: v })} label={p.label} description={p.description} />
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busy}>
              Create admin
            </Button>
          </div>
        </form>
      )}
    </AdminModal>
  )
}

export default function Admins({ user }: { user: User }) {
  const { data, error, setData, reload } = useApi<{ users: User[] }>('/api/admin/users?kind=admins')
  const [adding, setAdding] = useState(false)
  const [reveal, setReveal] = useState<{ name: string; password: string } | null>(null)
  const confirm = useConfirm()

  const replace = (u: User) => setData((d) => (d ? { users: d.users.map((x) => (x.id === u.id ? u : x)) } : d))

  const patch = async (u: User, body: Record<string, unknown>, ok: string) => {
    try {
      const d = await api<{ user: User }>(`/api/admin/users/${u.id}`, { method: 'PATCH', body })
      if (d.user.isAdmin) replace(d.user)
      else setData((x) => (x ? { users: x.users.filter((y) => y.id !== u.id) } : x))
      toast.success(ok)
    } catch (err) {
      toast.error((err as ApiError).message)
    }
  }

  const togglePerm = (u: User, key: keyof Perms, value: boolean) => {
    replace({ ...u, perms: { ...u.perms, [key]: value } })
    patch(u, { perms: { ...u.perms, [key]: value } }, 'Permissions updated')
  }

  const resetPassword = async (u: User) => {
    if (!(await confirm({ title: `Reset ${u.name}’s password?`, body: 'They’ll be signed out everywhere and get a new password.', confirmLabel: 'Reset password' }))) return
    try {
      const d = await api<{ password: string }>(`/api/admin/users/${u.id}/password`, { method: 'POST' })
      setReveal({ name: u.name, password: d.password })
    } catch (err) {
      toast.error((err as ApiError).message)
    }
  }

  const remove = async (u: User) => {
    if (!(await confirm({ title: `Delete ${u.name}’s account?`, body: 'This removes the account completely. To keep them as a member, use “Remove admin access” instead.', confirmLabel: 'Delete account', danger: true }))) return
    try {
      await api(`/api/admin/users/${u.id}`, { method: 'DELETE' })
      setData((d) => (d ? { users: d.users.filter((x) => x.id !== u.id) } : d))
      toast.success('Account deleted')
    } catch (err) {
      toast.error((err as ApiError).message)
    }
  }

  const admins = [...(data?.users ?? [])].sort((a, b) => Number(b.isSuper) - Number(a.isSuper) || a.name.localeCompare(b.name))

  return (
    <>
      <PageHeader
        title="Admins & access"
        sub="Who can open this dashboard and what each person can do. Super admins always have every permission."
        actions={
          <Button variant="primary" onClick={() => setAdding(true)}>
            <Plus className="size-4" /> Add admin
          </Button>
        }
      />
      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!data ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      ) : admins.length === 0 ? (
        <Empty icon={<ShieldCheck className="size-5" />} title="No admins yet" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {admins.map((a) => {
            const self = a.id === user.id
            const locked = a.isSuper || self
            return (
              <Card key={a.id} className={a.disabled ? 'opacity-70' : ''}>
                <div className="mb-4 flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-violet-600 font-semibold text-white">{a.name.charAt(0).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-zinc-900">{a.name}</span>
                      {a.isSuper && (
                        <Badge tone="violet">
                          <ShieldCheck className="size-3" /> Super admin
                        </Badge>
                      )}
                      {self && <Badge tone="blue">You</Badge>}
                      {a.disabled && <Badge tone="red">Disabled</Badge>}
                    </div>
                    <div className="truncate text-sm text-zinc-500">{a.email}</div>
                    <div className="text-xs text-zinc-400">Last sign-in {relative(a.lastLoginAt)}</div>
                  </div>
                </div>
                <div className="space-y-3 border-t border-zinc-100 pt-4">
                  {PERMS.map((p) => (
                    <Switch key={p.key} checked={a.perms[p.key]} onChange={(v) => togglePerm(a, p.key, v)} label={p.label} description={p.description} disabled={locked} />
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-zinc-100 pt-3">
                  {locked ? (
                    <span className="flex items-center gap-1.5 text-xs text-zinc-500">
                      <Lock className="size-3.5" /> {a.isSuper ? 'Super admins can’t be changed.' : 'Ask another admin to change your access.'}
                    </span>
                  ) : (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => resetPassword(a)}>
                        <KeyRound className="size-3.5" /> Reset password
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => patch(a, { disabled: !a.disabled }, a.disabled ? 'Account enabled' : 'Account disabled')}>
                        <UserX className="size-3.5" /> {a.disabled ? 'Enable' : 'Disable'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => patch(a, { isAdmin: false }, `${a.name} is now a regular member`)}>
                        <ShieldOff className="size-3.5" /> Remove admin access
                      </Button>
                      <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => remove(a)}>
                        <Trash2 className="size-3.5" /> Delete
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      )}
      {adding && (
        <AddAdmin
          onClose={() => setAdding(false)}
          onCreated={() => {
            setAdding(false)
            reload()
          }}
        />
      )}
      {reveal && (
        <AdminModal open onClose={() => setReveal(null)} title="New password">
          <PasswordReveal name={reveal.name} password={reveal.password} onDone={() => setReveal(null)} />
        </AdminModal>
      )}
    </>
  )
}
