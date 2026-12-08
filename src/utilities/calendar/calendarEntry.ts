import type { Course, Event, Provider } from '@/payload-types'
import { formatDateTime } from '@/utilities/formatDateTime'

export const DEFAULT_DURATION_MS = 2 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export const endTimeNotListedNote = (source: 'event page' | "provider's course page") =>
  `End time not listed (shown here as 2 hours). Check the ${source} for details.`

/** A calendar date range; `endExclusive` is the day after the last day, as iCalendar and Google expect. */
export type AllDayRange = { start: string; endExclusive: string }

/**
 * Everything an "Add to calendar" target needs. Serializable so a server component can hand it to
 * the client menu. `url` may be site-relative; resolve it against an origin before use.
 */
export type CalendarEntry = {
  uid: string
  title: string
  start: string
  end: string
  allDay: AllDayRange | null
  timeZone: string
  location: string | null
  notes: string[]
  url: string | null
  lastModified: string
}

type EventInput = Pick<
  Event,
  | 'id'
  | 'title'
  | 'subtitle'
  | 'description'
  | 'startDate'
  | 'startDate_tz'
  | 'endDate'
  | 'location'
  | 'registrationUrl'
  | 'externalEventUrl'
  | 'slug'
  | 'updatedAt'
>

type CourseInput = Pick<
  Course,
  | 'id'
  | 'title'
  | 'subtitle'
  | 'description'
  | 'startDate'
  | 'startDate_tz'
  | 'endDate'
  | 'location'
  | 'courseUrl'
  | 'updatedAt'
> & { provider: number | Pick<Provider, 'name'> }

const localDate = (instant: string, timeZone: string) =>
  formatDateTime(instant, timeZone, 'yyyy-MM-dd')

const nextDay = (date: string) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10)

const addMs = (instant: string, ms: number) => new Date(Date.parse(instant) + ms).toISOString()

/**
 * Anything lasting a day or more becomes an all-day range in its own zone, so a 3-day course isn't
 * a 3-day timed block. A timed end at exactly local midnight closes the previous day.
 */
export const allDayRangeFor = (
  start: string,
  end: string,
  timeZone: string,
): AllDayRange | null => {
  if (Date.parse(end) - Date.parse(start) < DAY_MS) return null
  const lastDay = localDate(addMs(end, -1), timeZone)
  return { start: localDate(start, timeZone), endExclusive: nextDay(lastDay) }
}

// e.g. "Thu, Dec 10, 8:00 AM MST"
const NOTE_DATE_TIME = 'EEE, MMM d, p zzz'

// An all-day range drops the clock times, so the notes carry them
const startsAndEndsNote = (start: string, end: string, timeZone: string) =>
  `Starts ${formatDateTime(start, timeZone, NOTE_DATE_TIME)}. Ends ${formatDateTime(end, timeZone, NOTE_DATE_TIME)}.`

const isLocalMidnight = (instant: string, timeZone: string) =>
  formatDateTime(instant, timeZone, 'HH:mm:ss') === '00:00:00'

const resolveTiming = (startDate: string, endDate: string | null | undefined, timeZone: string) => {
  const start = new Date(startDate).toISOString()

  if (endDate && Date.parse(endDate) > Date.parse(startDate)) {
    const end = new Date(endDate).toISOString()
    // Midnight to midnight is a date-only listing, and its last day counts, as the listing shows it
    if (isLocalMidnight(start, timeZone) && isLocalMidnight(end, timeZone)) {
      const allDay = {
        start: localDate(start, timeZone),
        endExclusive: nextDay(localDate(end, timeZone)),
      }
      return { start, end, allDay, endIsEstimated: false, timesNote: null }
    }
    const allDay = allDayRangeFor(start, end, timeZone)
    const timesNote = allDay ? startsAndEndsNote(start, end, timeZone) : null
    return { start, end, allDay, endIsEstimated: false, timesNote }
  }

  // A start at local midnight with no end is a date-only listing, so it's a one-day all-day entry
  if (isLocalMidnight(start, timeZone)) {
    const day = localDate(start, timeZone)
    const allDay = { start: day, endExclusive: nextDay(day) }
    return { start, end: addMs(start, DAY_MS), allDay, endIsEstimated: false, timesNote: null }
  }

  const end = addMs(start, DEFAULT_DURATION_MS)
  return { start, end, allDay: null, endIsEstimated: true, timesNote: null }
}

const joinPresent = (parts: (string | null | undefined)[], separator = ', ') =>
  parts.filter((part): part is string => !!part && part.trim().length > 0).join(separator)

/** "Place, street, city, ST zip" — the shape Google and Apple geocode best. */
export const formatPostalLocation = (location: {
  placeName?: string | null
  address?: string | null
  city?: string | null
  state?: string | null
  zip?: string | null
}) => {
  const state = location.state === 'INTL' ? null : location.state
  const stateZip = joinPresent([state, location.zip], ' ')
  return joinPresent([location.placeName, location.address, location.city, stateZip]) || null
}

export const eventToCalendarEntry = (event: EventInput): CalendarEntry => {
  const timing = resolveTiming(event.startDate, event.endDate, event.startDate_tz)
  const { location } = event
  const isVirtual = !!location?.isVirtual
  const virtualUrl = isVirtual ? location?.virtualUrl : null

  const notes = [
    timing.timesNote,
    event.subtitle,
    event.description,
    location?.extraInfo,
    virtualUrl ? `Join online: ${virtualUrl}` : null,
    event.registrationUrl ? `Register: ${event.registrationUrl}` : null,
    timing.endIsEstimated ? endTimeNotListedNote('event page') : null,
  ].filter((note): note is string => !!note)

  return {
    uid: `event-${event.id}@avyweb`,
    title: event.title,
    start: timing.start,
    end: timing.end,
    allDay: timing.allDay,
    timeZone: event.startDate_tz,
    location: isVirtual ? virtualUrl || 'Online' : location ? formatPostalLocation(location) : null,
    notes,
    url: event.externalEventUrl || (event.slug ? `/events/${event.slug}` : null),
    lastModified: event.updatedAt,
  }
}

export const courseToCalendarEntry = (course: CourseInput): CalendarEntry => {
  const timing = resolveTiming(course.startDate, course.endDate, course.startDate_tz)
  const providerName =
    course.provider && typeof course.provider === 'object' ? course.provider.name : null

  const notes = [
    timing.timesNote,
    course.subtitle,
    course.description,
    providerName ? `Offered by ${providerName}` : null,
    timing.endIsEstimated ? endTimeNotListedNote("provider's course page") : null,
  ].filter((note): note is string => !!note)

  return {
    uid: `course-${course.id}@avyweb`,
    title: course.title,
    start: timing.start,
    end: timing.end,
    allDay: timing.allDay,
    timeZone: course.startDate_tz,
    location: formatPostalLocation(course.location),
    notes,
    url: course.courseUrl || null,
    lastModified: course.updatedAt,
  }
}

export const absoluteEntryUrl = (entry: CalendarEntry, origin: string) => {
  if (!entry.url) return null
  try {
    return new URL(entry.url, origin).toString()
  } catch {
    return null
  }
}

/** Plain-text description shared by the .ics file and the Google link. */
export const describeCalendarEntry = (entry: CalendarEntry, origin: string) => {
  const url = absoluteEntryUrl(entry, origin)
  return [...entry.notes, url ? `More info: ${url}` : null]
    .filter((line): line is string => !!line)
    .join('\n\n')
}
