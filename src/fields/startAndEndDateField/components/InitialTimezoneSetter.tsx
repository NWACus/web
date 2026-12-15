'use client'

import { useTenantSelection } from '@/providers/TenantSelectionProvider/index.client'
import { getBrowserTimezone } from '@/utilities/getBrowserTimezone'
import { AVALANCHE_CENTERS, isValidTenantSlug } from '@/utilities/tenancy/avalancheCenters'
import { COURSE_TIMEZONE_OPTIONS, TIMEZONE_OPTIONS, timezonesAgreeAt } from '@/utilities/timezones'
import { useField } from '@payloadcms/ui'
import { UIFieldClientProps } from 'payload'
import { useEffect, useState } from 'react'

const timezoneLabel = (timezone: string) =>
  COURSE_TIMEZONE_OPTIONS.find((option) => option.value === timezone)?.label ?? timezone

/**
 * Picks the timezone a new document should default to: the selected center's timezone when
 * editing under a tenant, otherwise the browser's timezone when it is one we support.
 */
export function defaultTimezoneFor(
  tenantSlug: string | undefined,
  browserTimezone: string,
): string | undefined {
  if (tenantSlug && isValidTenantSlug(tenantSlug)) {
    return AVALANCHE_CENTERS[tenantSlug].timezone
  }
  return TIMEZONE_OPTIONS.find((option) => option.value === browserTimezone)?.value
}

/** The instant the editor is scheduling, which is when the two timezones have to be compared. */
function comparisonInstant(startDate: string | undefined): Date {
  const startsAt = startDate ? new Date(startDate) : null
  return startsAt && !Number.isNaN(startsAt.getTime()) ? startsAt : new Date()
}

const EVENT_FOLLOWER_TIMEZONE_PATHS = ['endDate_tz', 'registrationDeadline_tz']

type InitialTimezoneSetterProps = UIFieldClientProps & {
  /** Set by `startAndEndDateField({ defaultToCenterTimezone })` for tenant-scoped collections. */
  defaultToCenterTimezone?: boolean
  /** The date field whose `_tz` sibling gets the default and drives the followers. */
  datePath?: string
  /** `_tz` fields that always match the driving date's timezone. */
  followerTimezonePaths?: string[]
}

const TimezoneFollower = ({ path, timezone }: { path: string; timezone: string | undefined }) => {
  const { value, setValue } = useField<string>({ path })

  useEffect(
    function followTimezone() {
      if (!timezone) return
      setTimeout(() => {
        if (timezone !== value) setValue(timezone, true)
      })
    },
    [setValue, timezone, value],
  )

  return null
}

export const InitialTimezoneSetter = ({
  defaultToCenterTimezone = false,
  datePath = 'startDate',
  followerTimezonePaths = EVENT_FOLLOWER_TIMEZONE_PATHS,
}: InitialTimezoneSetterProps) => {
  const { selectedTenantSlug } = useTenantSelection()
  const { value: startDate } = useField<string>({ path: datePath })
  const { value: startDateTz, setValue: setStartDateTz } = useField<string>({
    path: `${datePath}_tz`,
  })
  // Read in an effect so the server render never depends on the viewer's timezone.
  const [browserTimezone, setBrowserTimezone] = useState<string>()

  useEffect(function readBrowserTimezone() {
    setBrowserTimezone(getBrowserTimezone())
  }, [])

  useEffect(
    function setInitialStartDateTimezone() {
      if (startDateTz || !setStartDateTz || !browserTimezone) return
      const centerSlug = defaultToCenterTimezone ? selectedTenantSlug : undefined
      const initial = defaultTimezoneFor(centerSlug, browserTimezone)
      if (initial) {
        // Use setTimeout to let Payload's date field initialize first
        setTimeout(() => {
          setStartDateTz(initial, true)
        }, 0)
      }
    },
    [browserTimezone, defaultToCenterTimezone, selectedTenantSlug, setStartDateTz, startDateTz],
  )

  const followers = followerTimezonePaths.map((path) => (
    <TimezoneFollower key={path} path={path} timezone={startDateTz} />
  ))

  if (
    !startDateTz ||
    !browserTimezone ||
    timezonesAgreeAt(startDateTz, browserTimezone, comparisonInstant(startDate))
  ) {
    return followers
  }

  return (
    <>
      {followers}
      <p className="field-description" role="status">
        Times are in {timezoneLabel(startDateTz)}. Your browser is in{' '}
        {timezoneLabel(browserTimezone)}.
      </p>
    </>
  )
}
