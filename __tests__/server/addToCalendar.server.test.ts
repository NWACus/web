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
    // Oct 30 10 AM to Nov 1 4 PM Mountain
    const entry = eventToCalendarEntry({
      ...baseEvent,
      startDate: '2026-10-30T16:00:00.000Z',
      endDate: '2026-11-01T22:00:00.000Z',
      startDate_tz: 'America/Denver',
    })
    expect(entry.allDay).toEqual({ start: '2026-10-30', endExclusive: '2026-11-02' })
  })

  it('closes an all-day range on the previous day when the end is exactly local midnight', () => {
    // Dec 12 00:00 to Dec 13 00:00 Pacific is one day
    const entry = eventToCalendarEntry({
      ...baseEvent,
      startDate: '2026-12-12T08:00:00.000Z',
      endDate: '2026-12-13T08:00:00.000Z',
    })
    expect(entry.allDay).toEqual({ start: '2026-12-12', endExclusive: '2026-12-13' })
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
    expect(entry.notes).not.toContain('Meet in the community room')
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

  it('writes all-day ranges as dates regardless of the server zone', () => {
    const allDay = buildIcs(courseToCalendarEntry(baseCourse), {
      origin: ORIGIN,
      prodId: 'Courses',
    })
    expect(allDay).toContain('DTSTART;VALUE=DATE:20261201')
    expect(allDay).toContain('DTEND;VALUE=DATE:20261204')
  })
})

describe('icsFilename', () => {
  it('reduces a title to a safe filename', () => {
    expect(icsFilename('AIARE Rec 1: Snoqualmie!')).toBe('aiare-rec-1-snoqualmie.ics')
    expect(icsFilename('!!!')).toBe('event.ics')
  })
})
