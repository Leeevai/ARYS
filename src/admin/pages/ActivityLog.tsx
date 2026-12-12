import { Activity } from 'lucide-react'
import { useApi } from '../useApi'
import { Badge, Empty, PageHeader, Skeleton, beirutTime } from '../ui'

interface Entry {
  id: number
  who: string | null
  action: string
  target: string | null
  detail: string | null
  at: string
}

const TONE: Record<string, 'green' | 'blue' | 'red' | 'violet' | 'amber' | 'zinc'> = {
  create: 'green',
  update: 'blue',
  delete: 'red',
  login: 'zinc',
  add: 'green',
  cover: 'violet',
  reset: 'amber',
  change: 'amber',
}

function describe(action: string) {
  const map: Record<string, string> = {
    login: 'Signed in',
    'event.create': 'Created a festival',
    'event.update': 'Edited a festival',
    'event.delete': 'Deleted a festival',
    'event.photo.add': 'Added a photo',
    'event.photo.delete': 'Deleted a photo',
    'event.cover': 'Changed a cover photo',
    'tent.update': 'Updated a tent request',
    'tent.delete': 'Deleted a tent request',
    'user.create': 'Created an account',
    'user.update': 'Changed an account',
    'user.delete': 'Deleted an account',
    'user.password.reset': 'Reset a password',
    'password.change': 'Changed their password',
  }
  return map[action] ?? action
}

export default function ActivityLog() {
  const { data, error } = useApi<{ entries: Entry[] }>('/api/admin/audit')
  return (
    <>
      <PageHeader title="Activity log" sub="Every change made in this dashboard, newest first (last 300). Times are Beirut time." />
      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!data ? (
        <Skeleton className="h-96" />
      ) : data.entries.length === 0 ? (
        <Empty icon={<Activity className="size-5" />} title="Nothing yet" />
      ) : (
        <ol className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,.04)]">
          {data.entries.map((e) => {
            const verb = e.action.split('.').pop() ?? ''
            return (
              <li key={e.id} className="flex flex-col gap-1 border-b border-zinc-100 px-4 py-3 last:border-0 sm:flex-row sm:items-center sm:gap-4">
                <span className="w-32 shrink-0 text-xs text-zinc-500 tabular-nums">{beirutTime(e.at)}</span>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm">
                  <Badge tone={TONE[verb] ?? 'zinc'}>{describe(e.action)}</Badge>
                  <span className="font-medium text-zinc-900">{e.who}</span>
                  {e.target && <span className="truncate text-zinc-500">{e.target.replace(/^(event|user|tent):/, '')}</span>}
                  {e.detail && <span className="truncate text-xs text-zinc-400">{e.detail}</span>}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </>
  )
}
