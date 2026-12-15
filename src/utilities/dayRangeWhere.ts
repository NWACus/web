import { tz } from '@date-fns/tz'
import { addDays, isValid, parse, startOfDay } from 'date-fns'
import type { Where } from 'payload'

// TZDate keeps its offset in toISOString, but stored dates are compared as UTC text
const utcIso = (date: Date) => new Date(date.getTime()).toISOString()

/** The instant a `MM-dd-yyyy` day starts in `timeZone`, `days` later, or undefined if malformed. */
function dayStart(value: string, timeZone: string, days = 0): string | undefined {
  const inZone = { in: tz(timeZone) }
  const day = parse(value, 'MM-dd-yyyy', new Date(), inZone)
  return isValid(day) ? utcIso(addDays(day, days, inZone)) : undefined
}

/**
 * Matches `field` from the start of `startDate` through the end of `endDate` (`MM-dd-yyyy`, as the
 * date filters write them) in `timeZone`; with neither, from today there on. Comparing the bare
 * strings would read them as UTC midnight, the afternoon before in US zones.
 */
export function dayRangeWhere(
  field: string,
  startDate: string | null | undefined,
  endDate: string | null | undefined,
  timeZone: string,
): Where | null {
  const from = startDate
    ? dayStart(startDate, timeZone)
    : endDate
      ? undefined
      : utcIso(startOfDay(new Date(), { in: tz(timeZone) }))
  const until = endDate ? dayStart(endDate, timeZone, 1) : undefined
  if (!from && !until) return null
  return {
    [field]: {
      ...(from && { greater_than_equal: from }),
      ...(until && { less_than: until }),
    },
  }
}

/**
 * Like `dayRangeWhere`, for documents that each carry their own timezone in `${field}_tz` (courses
 * span zones, so a day starts at a different instant for each). Unknown or missing zones use UTC.
 */
export function dayRangeInOwnZoneWhere(
  field: string,
  startDate: string | null | undefined,
  endDate: string | null | undefined,
  timeZones: string[],
): Where | null {
  if (!startDate && !endDate) return null
  const zoneField = `${field}_tz`
  const inZone = (timeZone: string, zoneMatch: Where): Where[] => {
    const range = dayRangeWhere(field, startDate, endDate, timeZone)
    return range ? [{ and: [zoneMatch, range] }] : []
  }
  const branches = [
    ...timeZones.flatMap((timeZone) => inZone(timeZone, { [zoneField]: { equals: timeZone } })),
    ...inZone('UTC', {
      or: [{ [zoneField]: { exists: false } }, { [zoneField]: { not_in: timeZones } }],
    }),
  ]
  return branches.length ? { or: branches } : null
}
