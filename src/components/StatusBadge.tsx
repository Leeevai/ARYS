import { daysUntil, cn } from '../lib/utils'
import { eventStatus, type FestivalEvent } from '../data/events'
import { useI18n } from '../lib/i18n'

export function StatusBadge({ event, className }: { event: FestivalEvent; className?: string }) {
  const { t } = useI18n()
  const status = eventStatus(event)
  const d = daysUntil(event.start)
  const label =
    status === 'live' ? t.events.status.live : d <= 0 ? t.events.status.today : d === 1 ? t.events.status.tomorrow : t.events.status.inDays(d)
  return (
    <span
      className={cn(
        'pop-border inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold text-ink',
        status === 'live' ? 'bg-lime' : 'bg-paper',
        className,
      )}
    >
      <span className={cn('relative flex size-2', status === 'live' && 'text-pink')}>
        {status === 'live' && <span className="absolute inline-flex size-full animate-ping rounded-full bg-pink opacity-75" />}
        <span className={cn('relative inline-flex size-2 rounded-full', status === 'live' ? 'bg-pink' : 'bg-violet')} />
      </span>
      {label}
    </span>
  )
}
