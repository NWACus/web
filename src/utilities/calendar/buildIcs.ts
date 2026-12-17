import ical, { ICalEventBusyStatus, ICalEventTransparency } from 'ical-generator'

import { absoluteEntryUrl, describeCalendarEntry, type CalendarEntry } from './calendarEntry'

/**
 * A single-event iCalendar file. Timed events are written in UTC so no VTIMEZONE is needed;
 * all-day ranges are passed as date strings so the server's own zone never shifts them.
 */
export const buildIcs = (
  entry: CalendarEntry,
  { origin, prodId }: { origin: string; prodId: string },
) => {
  const calendar = ical({ prodId: { company: 'AvyWeb', product: prodId, language: 'EN' } })
  const modifiedMs = Date.parse(entry.lastModified)
  const modified = Number.isNaN(modifiedMs) ? new Date() : new Date(modifiedMs)
  const url = absoluteEntryUrl(entry, origin)

  calendar.createEvent({
    id: entry.uid,
    summary: entry.title,
    start: entry.allDay ? entry.allDay.start : new Date(entry.start),
    end: entry.allDay ? entry.allDay.endExclusive : new Date(entry.end),
    allDay: !!entry.allDay,
    // TRANSP for most calendars; Outlook reads its own busy-status property instead
    ...(entry.showAsFree
      ? { transparency: ICalEventTransparency.TRANSPARENT, busystatus: ICalEventBusyStatus.FREE }
      : {}),
    stamp: modified,
    // Minutes since epoch: rises on every edit so re-imports read as updates, and fits an int32
    sequence: Math.floor(modified.getTime() / 60_000),
    lastModified: modified,
    location: entry.location,
    description: describeCalendarEntry(entry, origin),
    // ical-generator backslash-escapes `,` and `;` in URL values, which breaks the link; the
    // description still carries it
    url: url && !/[,;]/.test(url) ? url : null,
  })

  return calendar.toString()
}

export const icsResponse = (body: string, filename: string, cacheControl?: string) =>
  new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      // inline, not attachment: iOS Safari hands inline calendars to the Calendar preview sheet
      'Content-Disposition': `inline; filename="${filename}"`,
      ...(cacheControl ? { 'Cache-Control': cacheControl } : {}),
    },
  })

// Keep filenames to safe characters: anything outside [a-z0-9-] becomes a hyphen
export const icsFilename = (base: string) =>
  `${
    base
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'event'
  }.ics`
