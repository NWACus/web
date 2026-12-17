'use client'

import { getBrowserTimezone } from '@/utilities/getBrowserTimezone'
import { timezoneLabel, timezonesAgreeAt } from '@/utilities/timezones'
import { useField } from '@payloadcms/ui'
import { useEffect, useState } from 'react'

/** The instant the editor is scheduling, which is when the two timezones have to be compared. */
function comparisonInstant(date: string | undefined): Date {
  const startsAt = date ? new Date(date) : null
  return startsAt && !Number.isNaN(startsAt.getTime()) ? startsAt : new Date()
}

/** Sits under the start date's timezone picker when the editor's browser is in another zone. */
export const BrowserTimezoneNote = ({ path }: { path: string }) => {
  const { value: date } = useField<string>({ path })
  const { value: timezone } = useField<string>({ path: `${path}_tz` })
  // Read in an effect so the server render never depends on the viewer's timezone.
  const [browserTimezone, setBrowserTimezone] = useState<string>()

  useEffect(function readBrowserTimezone() {
    setBrowserTimezone(getBrowserTimezone())
  }, [])

  if (
    !timezone ||
    !browserTimezone ||
    timezonesAgreeAt(timezone, browserTimezone, comparisonInstant(date))
  ) {
    return null
  }

  return (
    <p className="field-description" role="status">
      Your browser is in {timezoneLabel(browserTimezone)}.
    </p>
  )
}
