import { buildIcs, icsFilename } from '@/utilities/calendar/buildIcs'
import {
  courseToCalendarEntry,
  describeCalendarEntry,
  eventToCalendarEntry,
} from '@/utilities/calendar/calendarEntry'
import { googleCalendarUrl } from '@/utilities/calendar/googleCalendarUrl'

const ORIGIN = 'https://nwac.us'

const baseEvent = {
  id: 42,
  title: 'Know Before You Go',
  subtitle: null,
  description: 'An intro to avalanche safety.',
  startDate: '2026-12-11T02:00:00.000Z',
  startDate_tz: 'America/Los_Angeles' as const,
  endDate: '2026-12-11T04:00:00.000Z',
  location: {
    isVirtual: false,
    placeName: 'REI Seattle',
    address: '222 Yale Ave N',
    city: 'Seattle',
    state: 'WA' as const,
    zip: '98109',
    virtualUrl: 'https://zoom.us/stale',
    extraInfo: 'Meet in the community room',
  },
  registrationUrl: 'https://example.org/register',
  externalEventUrl: null,
  slug: 'know-before-you-go',
  updatedAt: '2026-11-01T12:00:00.000Z',
}

const baseCourse = {
  id: 7,
  title: 'AIARE Rec 1',
  subtitle: null,
  description: null,
  startDate: '2026-12-01T16:00:00.000Z',
  startDate_tz: 'America/Denver' as const,
  endDate: '2026-12-03T23:00:00.000Z',
  location: { placeName: 'Cottonwood Canyons', state: 'UT' as const },
  courseUrl: 'https://provider.example/rec1',
  provider: 3,
  updatedAt: '2026-11-01T12:00:00.000Z',
}

describe('eventToCalendarEntry', () => {
  it('keeps a same-evening event timed, in UTC', () => {
    const entry = eventToCalendarEntry(baseEvent)
    expect(entry.allDay).toBeNull()
    expect(entry.start).toBe('2026-12-11T02:00:00.000Z')
    expect(entry.end).toBe('2026-12-11T04:00:00.000Z')
    expect(entry.uid).toBe('event-42@avyweb')
    expect(entry.url).toBe('/events/know-before-you-go')
  })

  it('defaults a missing end to two hours and says so', () => {
    const entry = eventToCalendarEntry({ ...baseEvent, endDate: null })
    expect(entry.end).toBe('2026-12-11T04:00:00.000Z')
    expect(entry.notes.at(-1)).toMatch(/End time not listed \(shown here as 2 hours\)/)
  })

  it('treats an end at or before the start as missing', () => {
    const entry = eventToCalendarEntry({ ...baseEvent, endDate: baseEvent.startDate })
    expect(entry.end).toBe('2026-12-11T04:00:00.000Z')
  })

  it('adds no start and end note to a timed or date-only entry', () => {
    const timed = eventToCalendarEntry(baseEvent)
    const dateOnly = eventToCalendarEntry({
      ...baseEvent,
      startDate: '2026-12-19T08:00:00.000Z',
      endDate: '2026-12-20T08:00:00.000Z',
    })
    expect([...timed.notes, ...dateOnly.notes].join('\n')).not.toContain('Starts ')
  })

  it('keeps an evening event that ends after local midnight timed', () => {
    // 8 PM to 1 AM Pacific
    const entry = eventToCalendarEntry({
      ...baseEvent,
      startDate: '2026-12-12T04:00:00.000Z',
      endDate: '2026-12-12T09:00:00.000Z',
    })
    expect(entry.allDay).toBeNull()
  })

  it('makes a multi-day event an all-day range in its own zone, end exclusive', () => {
    // Oct 30 10 AM MDT to Nov 1 3 PM MST (DST ends Nov 1)
    const entry = eventToCalendarEntry({
      ...baseEvent,
      startDate: '2026-10-30T16:00:00.000Z',
      endDate: '2026-11-01T22:00:00.000Z',
      startDate_tz: 'America/Denver',
    })
    expect(entry.allDay).toEqual({ start: '2026-10-30', endExclusive: '2026-11-02' })
    // The all-day range drops the clock times, so the notes lead with them
    expect(entry.notes[0]).toBe('Starts Fri, Oct 30, 10:00 AM MDT. Ends Sun, Nov 1, 3:00 PM MST.')
  })

  it('closes an all-day range on the previous day when a timed item ends at local midnight', () => {
    // Oct 30 10 AM to Nov 1 00:00 Mountain covers Oct 30 and 31
    const entry = eventToCalendarEntry({
      ...baseEvent,
      startDate: '2026-10-30T16:00:00.000Z',
      endDate: '2026-11-01T06:00:00.000Z',
      startDate_tz: 'America/Denver',
    })
    expect(entry.allDay).toEqual({ start: '2026-10-30', endExclusive: '2026-11-01' })
  })

  it('counts the last day of a midnight-to-midnight (date-only) listing', () => {
    // Dec 19 00:00 to Dec 20 00:00 Pacific is listed as Dec 19 - Dec 20, so both days
    const entry = eventToCalendarEntry({
      ...baseEvent,
      startDate: '2026-12-19T08:00:00.000Z',
      endDate: '2026-12-20T08:00:00.000Z',
    })
    expect(entry.allDay).toEqual({ start: '2026-12-19', endExclusive: '2026-12-21' })
    expect(entry.notes.join('\n')).not.toContain('End time not listed')
  })

  it('treats a midnight-to-midnight listing across spring-forward as date-only', () => {
    // Mar 8 00:00 PST to Mar 9 00:00 PDT is only 23 hours
    const entry = eventToCalendarEntry({
      ...baseEvent,
      startDate: '2026-03-08T08:00:00.000Z',
      endDate: '2026-03-09T07:00:00.000Z',
    })
    expect(entry.allDay).toEqual({ start: '2026-03-08', endExclusive: '2026-03-10' })
  })

  it('treats a midnight start with no end as a one-day all-day entry, without the note', () => {
    const entry = eventToCalendarEntry({
      ...baseEvent,
      startDate: '2026-12-12T08:00:00.000Z',
      endDate: null,
    })
    expect(entry.allDay).toEqual({ start: '2026-12-12', endExclusive: '2026-12-13' })
    expect(entry.notes.join('\n')).not.toContain('End time not listed')
  })

  it('keeps local calendar days across a DST change', () => {
    // Oct 31 8 AM PDT to Nov 2 5 PM PST (DST ends Nov 1)
    const entry = eventToCalendarEntry({
      ...baseEvent,
      startDate: '2026-10-31T15:00:00.000Z',
      endDate: '2026-11-03T01:00:00.000Z',
    })
    expect(entry.allDay).toEqual({ start: '2026-10-31', endExclusive: '2026-11-03' })
  })

  it('uses the postal address for in-person events and ignores a stale virtual URL', () => {
    const entry = eventToCalendarEntry(baseEvent)
    expect(entry.location).toBe('REI Seattle, 222 Yale Ave N, Seattle, WA 98109')
    expect(entry.notes.join('\n')).not.toContain('zoom.us')
    expect(entry.notes).toContain('Meet in the community room')
  })

  it('uses the virtual URL for virtual events and ignores a stale address', () => {
    const entry = eventToCalendarEntry({
      ...baseEvent,
      location: { ...baseEvent.location, isVirtual: true, virtualUrl: 'https://zoom.us/j/1' },
    })
    expect(entry.location).toBe('https://zoom.us/j/1')
    expect(entry.notes).toContain('Join online: https://zoom.us/j/1')
    // Additional information shows on the event page for virtual events too
    expect(entry.notes).toContain('Meet in the community room')
  })

  it('points at the external event URL when there is one', () => {
    const entry = eventToCalendarEntry({ ...baseEvent, externalEventUrl: 'https://ext.example/e' })
    expect(describeCalendarEntry(entry, ORIGIN)).toContain('More info: https://ext.example/e')
  })
})

describe('courseToCalendarEntry', () => {
  it('makes a multi-day course an all-day range and names the provider', () => {
    const entry = courseToCalendarEntry({
      ...baseCourse,
      provider: { name: 'Utah Mountain Guides' },
    })
    expect(entry.allDay).toEqual({ start: '2026-12-01', endExclusive: '2026-12-04' })
    expect(entry.notes).toContain('Offered by Utah Mountain Guides')
    expect(entry.location).toBe('Cottonwood Canyons, UT')
  })

  it("points a course with no end time at the provider's page", () => {
    const entry = courseToCalendarEntry({ ...baseCourse, endDate: null })
    expect(entry.end).toBe('2026-12-01T18:00:00.000Z')
    expect(entry.notes.at(-1)).toContain("Check the provider's course page for details.")
  })

  it('drops the INTL pseudo-state from the location', () => {
    const entry = courseToCalendarEntry({
      ...baseCourse,
      location: { placeName: 'Niseko', state: 'INTL' },
    })
    expect(entry.location).toBe('Niseko')
  })
})

describe('googleCalendarUrl', () => {
  it('encodes timed events as UTC with the display zone', () => {
    const url = new URL(googleCalendarUrl(eventToCalendarEntry(baseEvent), ORIGIN))
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render')
    expect(url.searchParams.get('action')).toBe('TEMPLATE')
    expect(url.searchParams.get('dates')).toBe('20261211T020000Z/20261211T040000Z')
    expect(url.searchParams.get('ctz')).toBe('America/Los_Angeles')
    expect(url.searchParams.get('details')).toContain(
      'More info: https://nwac.us/events/know-before-you-go',
    )
  })

  it('encodes all-day ranges as dates with an exclusive end', () => {
    const url = new URL(googleCalendarUrl(courseToCalendarEntry(baseCourse), ORIGIN))
    expect(url.searchParams.get('dates')).toBe('20261201/20261204')
  })
})

describe('buildIcs', () => {
  const ics = buildIcs(eventToCalendarEntry(baseEvent), { origin: ORIGIN, prodId: 'NWAC' })

  it('writes CRLF lines with a stable UID and UTC times', () => {
    expect(ics).toContain('\r\n')
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n')
    expect(ics).toContain('UID:event-42@avyweb')
    expect(ics).toContain('DTSTART:20261211T020000Z')
    expect(ics).toContain('DTEND:20261211T040000Z')
    expect(ics).toContain('DTSTAMP:20261101T120000Z')
    expect(ics).toContain('PRODID:-//AvyWeb//NWAC//EN')
    expect(ics).toContain(`SEQUENCE:${Math.floor(Date.parse(baseEvent.updatedAt) / 60_000)}`)
  })

  it('escapes commas in the location', () => {
    expect(ics).toContain('LOCATION:REI Seattle\\, 222 Yale Ave N\\, Seattle\\, WA 98109')
  })

  it('writes all-day ranges as DATE values', () => {
    const allDay = buildIcs(courseToCalendarEntry(baseCourse), {
      origin: ORIGIN,
      prodId: 'Courses',
    })
    expect(allDay).toContain('DTSTART;VALUE=DATE:20261201')
    expect(allDay).toContain('DTEND;VALUE=DATE:20261204')
  })

  it('leaves out a URL that ical-generator would mangle, keeping it in the description', () => {
    const url = 'https://ext.example/e?ids=1,2;sess=3'
    const withCommas = buildIcs(eventToCalendarEntry({ ...baseEvent, externalEventUrl: url }), {
      origin: ORIGIN,
      prodId: 'NWAC',
    })
    expect(withCommas).not.toMatch(/^URL/m)
    // Unfold continuation lines (CRLF + space) before searching the description
    expect(withCommas.replace(/\r\n /g, '')).toContain(
      'More info: https://ext.example/e?ids=1\\,2\\;sess=3',
    )
  })

  it('writes a plain URL', () => {
    expect(ics).toContain('URL;VALUE=URI:https://nwac.us/events/know-before-you-go')
  })
})

describe('icsFilename', () => {
  it('reduces a title to a safe filename', () => {
    expect(icsFilename('AIARE Rec 1: Snoqualmie!')).toBe('aiare-rec-1-snoqualmie.ics')
    expect(icsFilename('!!!')).toBe('event.ics')
  })
})
