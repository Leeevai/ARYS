import { CalendarRange, Plus, ShieldCheck, Store, UserPlus, Users } from 'lucide-react'
import type { ComponentType } from 'react'
import type { User } from '../../lib/auth'
import { Link } from '../../lib/router'
import { cn } from '../../lib/utils'
import { useApi } from '../useApi'
import { Badge, Card, PageHeader, Skeleton, lbl } from '../ui'

type Counts = { new: number; contacted: number; confirmed: number; declined: number }
interface OverviewData {
  kpis: { newTents: number; confirmedTents: number; totalTents: number; members: number; joinedWeek: number; upcomingEvents: number; admins: number }
  daily: { day: string; members: number; tents: number }[]
  festivals: { slug: string; title: string; start: string; end: string; season: string; published: boolean; ended: boolean; counts: Counts; total: number }[]
  interests: { id: string; n: number }[]
  tentTypes: { id: string; n: number }[]
  langs: { en: number; ar: number }
}

const STATUS_COLOR: Record<keyof Counts, string> = { new: '#f59e0b', contacted: '#38bdf8', confirmed: '#10b981', declined: '#d4d4d8' }
const PALETTE = ['#ff3c8e', '#ff7a1a', '#ffc83d', '#1fd1a1', '#47b8ff', '#7c4dff']

function Stat({ icon: Icon, label, value, tone, to, hint }: { icon: ComponentType<{ className?: string }>; label: string; value: number; tone: string; to?: string; hint?: string }) {
  const body = (
    <div className="group flex h-full flex-col justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,.04)] transition hover:border-zinc-300 hover:shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-zinc-500">{label}</span>
        <span className={cn('grid size-8 place-items-center rounded-lg', tone)}>
          <Icon className="size-4" />
        </span>
      </div>
      <div>
        <div className="text-[28px] leading-none font-semibold tracking-tight text-zinc-900 tabular-nums">{value}</div>
        {hint && <div className="mt-1.5 text-xs text-zinc-500">{hint}</div>}
      </div>
    </div>
  )
  return to ? <Link to={to}>{body}</Link> : body
}

function ActivityChart({ daily }: { daily: OverviewData['daily'] }) {
  const max = Math.max(1, ...daily.map((d) => d.members + d.tents))
  const H = 140
  return (
    <div>
      <div className="flex h-[160px] items-end gap-[3px] sm:gap-1.5">
        {daily.map((d) => {
          const label = new Date(d.day + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
          return (
            <div key={d.day} className="group relative flex h-full flex-1 flex-col justify-end" title={`${label}: ${d.members} new members, ${d.tents} tent requests`}>
              {d.tents > 0 && <div className="rounded-t-[3px] bg-violet-500" style={{ height: (d.tents / max) * H }} />}
              {d.members > 0 && <div className={cn('bg-pink-500', d.tents ? '' : 'rounded-t-[3px]')} style={{ height: (d.members / max) * H }} />}
              {!d.members && !d.tents && <div className="h-[3px] rounded-full bg-zinc-200" />}
              <span className="pointer-events-none absolute -top-8 left-1/2 z-10 hidden -translate-x-1/2 rounded-md bg-zinc-900 px-2 py-1 text-[11px] whitespace-nowrap text-white group-hover:block">
                {label}: {d.members} · {d.tents}
              </span>
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-zinc-400">
        <span>{new Date(daily[0].day + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</span>
        <span>Today</span>
      </div>
      <div className="mt-3 flex gap-4 text-xs text-zinc-600">
        <span className="flex items-center gap-1.5">
          <i className="size-2.5 rounded-sm bg-pink-500" /> New members ({daily.reduce((a, d) => a + d.members, 0)})
        </span>
        <span className="flex items-center gap-1.5">
          <i className="size-2.5 rounded-sm bg-violet-500" /> Tent requests ({daily.reduce((a, d) => a + d.tents, 0)})
        </span>
      </div>
    </div>
  )
}

function Bars({ rows }: { rows: { label: string; n: number; color: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n))
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[96px_1fr_28px] items-center gap-3 text-sm">
          <span className="truncate text-zinc-600">{r.label}</span>
          <span className="h-2 overflow-hidden rounded-full bg-zinc-100">
            <span className="block h-full rounded-full" style={{ width: `${(r.n / max) * 100}%`, background: r.color }} />
          </span>
          <span className="text-right font-medium tabular-nums">{r.n}</span>
        </li>
      ))}
    </ul>
  )
}

export default function Overview({ user }: { user: User }) {
  const { data, error } = useApi<OverviewData>('/api/admin/overview')
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Beirut' }).format(new Date()))
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <>
      <PageHeader
        title={`${greet}, ${user.name.split(' ')[0]}`}
        sub="Here’s what’s happening across ARYS festivals."
        actions={
          <>
            {user.perms.tents && (
              <Link to="/admin/tents" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 text-sm font-medium shadow-[0_1px_2px_rgba(16,24,40,.05)] hover:bg-zinc-50">
                <Store className="size-4" /> Tent requests
              </Link>
            )}
            {user.perms.events && (
              <Link to="/admin/festivals/new" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-sm font-medium text-white shadow-sm hover:bg-violet-700">
                <Plus className="size-4" /> New festival
              </Link>
            )}
          </>
        }
      />
      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
          <Skeleton className="h-64 sm:col-span-2 lg:col-span-3" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Stat
              icon={Store}
              label="New tent requests"
              value={data.kpis.newTents}
              tone={data.kpis.newTents ? 'bg-amber-100 text-amber-700' : 'bg-zinc-100 text-zinc-500'}
              to={user.perms.tents ? '/admin/tents' : undefined}
              hint={`${data.kpis.confirmedTents} confirmed · ${data.kpis.totalTents} total`}
            />
            <Stat icon={Users} label="Members" value={data.kpis.members} tone="bg-pink-100 text-pink-600" to={user.perms.members ? '/admin/members' : undefined} hint={`+${data.kpis.joinedWeek} this week`} />
            <Stat icon={CalendarRange} label="Upcoming festivals" value={data.kpis.upcomingEvents} tone="bg-violet-100 text-violet-600" to={user.perms.events ? '/admin/festivals' : undefined} hint="Published and not over yet" />
            <Stat icon={ShieldCheck} label="Admins" value={data.kpis.admins} tone="bg-emerald-100 text-emerald-700" to={user.perms.admins ? '/admin/admins' : undefined} hint="Plus the super admins" />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Last 30 days" className="lg:col-span-2">
              <ActivityChart daily={data.daily} />
            </Card>
            <Card title="What members love">
              <Bars rows={data.interests.map((r, i) => ({ label: lbl(r.id), n: r.n, color: PALETTE[i % PALETTE.length] }))} />
              {data.interests.length === 0 && <p className="text-sm text-zinc-500">No interests yet.</p>}
              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-zinc-100 pt-4 text-center">
                <div className="rounded-lg bg-zinc-50 py-2">
                  <div className="text-lg font-semibold">{data.langs.en}</div>
                  <div className="text-xs text-zinc-500">English</div>
                </div>
                <div className="rounded-lg bg-zinc-50 py-2">
                  <div className="text-lg font-semibold">{data.langs.ar}</div>
                  <div className="text-xs text-zinc-500">Arabic</div>
                </div>
              </div>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Tent demand per festival" className="lg:col-span-2" pad={false}>
              <ul className="divide-y divide-zinc-100">
                {data.festivals.map((f) => (
                  <li key={f.slug} className={cn('grid gap-2 px-4 py-3 sm:grid-cols-[1fr_220px] sm:items-center sm:px-5', f.ended && 'opacity-55')}>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{f.title}</span>
                        {!f.published && <Badge>Draft</Badge>}
                        {f.ended && <Badge>Ended</Badge>}
                      </div>
                      <div className="text-xs text-zinc-500">
                        {new Date(f.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Beirut' })} –{' '}
                        {new Date(f.end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Beirut' })}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="flex h-2 flex-1 overflow-hidden rounded-full bg-zinc-100">
                        {(Object.keys(STATUS_COLOR) as (keyof Counts)[]).map((s) =>
                          f.counts[s] ? <span key={s} style={{ flex: f.counts[s], background: STATUS_COLOR[s] }} title={`${lbl(s)}: ${f.counts[s]}`} /> : null,
                        )}
                      </span>
                      <span className="w-20 text-right text-xs text-zinc-600 tabular-nums">
                        {f.total} {f.total === 1 ? 'request' : 'requests'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-3 border-t border-zinc-100 px-5 py-3 text-xs text-zinc-500">
                {(Object.keys(STATUS_COLOR) as (keyof Counts)[]).map((s) => (
                  <span key={s} className="flex items-center gap-1.5">
                    <i className="size-2.5 rounded-sm" style={{ background: STATUS_COLOR[s] }} /> {lbl(s)}
                  </span>
                ))}
              </div>
            </Card>
            <Card title="Tent types requested">
              <Bars rows={['mini', 'classic', 'corner', 'food'].map((id, i) => ({ label: id === 'food' ? 'Food spot' : lbl(id), n: data.tentTypes.find((t) => t.id === id)?.n ?? 0, color: PALETTE[(i + 2) % 6] }))} />
              {user.perms.admins && (
                <Link to="/admin/admins" className="mt-5 flex items-center gap-2 rounded-lg border border-dashed border-zinc-300 p-3 text-sm text-zinc-600 hover:border-violet-400 hover:text-violet-700">
                  <UserPlus className="size-4" /> Invite another admin
                </Link>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  )
}
