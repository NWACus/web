import { TZDate, tz } from '@date-fns/tz'
import { addDays, format, isValid, parse } from 'date-fns'
import type { Where } from 'payload'

const DAY_FORMAT = 'MM-dd-yyyy'

const isDay = (day: string | null | undefined) =>
  !!day && isValid(parse(day, DAY_FORMAT, new Date()))

/** The start day to filter from: with no readable dates, today in `timeZone` (upcoming only). */
export const startDayOrToday = (
  startDate: string | null | undefined,
  endDate: string | null | undefined,
  timeZone: string,
) => (isDay(startDate) || isDay(endDate) ? startDate : format(TZDate.tz(timeZone), DAY_FORMAT))

/** Midnight at the start of a `MM-dd-yyyy` day in `timeZone`, `days` later, as stored UTC text. */
function midnight(day: string | null | undefined, timeZone: string, days = 0) {
  if (!day) return undefined
  const date = parse(day, DAY_FORMAT, new Date(), { in: tz(timeZone) })
  // TZDate's own toISOString keeps its offset, but stored dates compare as UTC text
  return isValid(date) ? new Date(+addDays(date, days)).toISOString() : undefined
}

/**
 * Matches `field` from the start of `startDate` through the end of `endDate`, both `MM-dd-yyyy`
 * days in `timeZone`. Comparing the bare strings would read them as UTC midnight.
 */
export function dayRangeWhere(
  field: string,
  startDate: string | null | undefined,
  endDate: string | null | undefined,
  timeZone: string,
): Where | null {
  const from = midnight(startDate, timeZone)
  const until = midnight(endDate, timeZone, 1)
  if (!from && !until) return null
  return {
    [field]: {
      ...(from && { greater_than_equal: from }),
      ...(until && { less_than: until }),
    },
  }
}

/**
 * `dayRangeWhere` for documents in different timezones, like courses: each is matched by the days
 * in its own `${field}_tz`, or UTC when that's unset.
 */
export function dayRangeInEachZoneWhere(
  field: string,
  startDate: string | null | undefined,
  endDate: string | null | undefined,
  timeZones: string[],
): Where | null {
  const branches = [...timeZones, null].flatMap((timeZone) => {
    const range = dayRangeWhere(field, startDate, endDate, timeZone ?? 'UTC')
    const zone = timeZone ? { equals: timeZone } : { exists: false }
    return range ? [{ and: [{ [`${field}_tz`]: zone }, range] }] : []
  })
  return branches.length ? { or: branches } : null
}
