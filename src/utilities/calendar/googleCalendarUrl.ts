import { describeCalendarEntry, type CalendarEntry } from './calendarEntry'

// 2026-12-06T02:30:00.000Z → 20261206T023000Z: drop separators and milliseconds
const toGoogleDateTime = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '')

// 2026-12-01 → 20261201
const toGoogleDate = (date: string) => date.replace(/-/g, '')

/**
 * Google's prefilled event editor. The `render?action=TEMPLATE` format is undocumented but has
 * been stable for over a decade; see docs/events-and-courses.md#add-to-calendar.
 */
export const googleCalendarUrl = (entry: CalendarEntry, origin: string) => {
  const dates = entry.allDay
    ? `${toGoogleDate(entry.allDay.start)}/${toGoogleDate(entry.allDay.endExclusive)}`
    : `${toGoogleDateTime(entry.start)}/${toGoogleDateTime(entry.end)}`

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: entry.title,
    dates,
    ctz: entry.timeZone,
    details: describeCalendarEntry(entry, origin),
  })
  if (entry.location) params.set('location', entry.location)

  return `https://calendar.google.com/calendar/render?${params.toString()}`
}
