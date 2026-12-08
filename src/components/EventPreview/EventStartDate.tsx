'use client'

import { Badge } from '@/components/ui/badge'
import type { Event } from '@/payload-types'
import { formatDateTime } from '@/utilities/formatDateTime'
import { cn } from '@/utilities/ui'
import { useEventTiming } from '@/utilities/useEventTiming'

type Props = Pick<Event, 'startDate_tz'> & { startDate: string }

export function EventStartDate({ startDate, startDate_tz }: Props) {
  const { isPastEvent } = useEventTiming({ startDate })

  return (
    <div
      className={cn('flex flex-col pt-4', {
        'text-muted-foreground italic': isPastEvent,
      })}
    >
      <div className="text-2xl font-bold">{formatDateTime(startDate, startDate_tz, 'MMM')}</div>
      <div className="text-2xl font-bold leading-none pb-1">
        {formatDateTime(startDate, startDate_tz, 'd')}
      </div>
      <div className="text-sm pb-2">{formatDateTime(startDate, startDate_tz, 'yyyy')}</div>
      {isPastEvent && (
        <Badge variant="secondary" className="text-xs whitespace-nowrap not-italic">
          Past Event
        </Badge>
      )}
    </div>
  )
}
