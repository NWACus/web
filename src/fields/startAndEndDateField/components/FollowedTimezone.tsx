'use client'

import { timezoneLabel } from '@/utilities/timezones'
import { useField } from '@payloadcms/ui'

/** Replaces the timezone picker on a date whose zone `InitialTimezoneSetter` keeps in step with the start date. */
export const FollowedTimezone = ({ path }: { path: string }) => {
  const { value } = useField<string>({ path: `${path}_tz` })

  if (!value) return null

  return (
    <div className="timezone-picker-wrapper followed-timezone">
      <span className="field-label">Timezone</span>
      <span>{timezoneLabel(value)}</span>
    </div>
  )
}
