import { dayRangeInEachZoneWhere, dayRangeWhere, startDayOrToday } from '@/utilities/dayRangeWhere'

const PACIFIC = 'America/Los_Angeles'

describe('dayRangeWhere', () => {
  it('spans whole Pacific days, not UTC ones', () => {
    expect(dayRangeWhere('startDate', '12-08-2027', '12-18-2027', PACIFIC)).toEqual({
      startDate: {
        greater_than_equal: '2027-12-08T08:00:00.000Z',
        less_than: '2027-12-19T08:00:00.000Z',
      },
    })
  })

  it('follows daylight saving time', () => {
    expect(dayRangeWhere('startDate', '07-04-2027', null, 'America/Denver')).toEqual({
      startDate: { greater_than_equal: '2027-07-04T06:00:00.000Z' },
    })
  })

  it('ends a day that clocks spring forward on after 23 hours', () => {
    expect(dayRangeWhere('startDate', '03-14-2027', '03-14-2027', PACIFIC)).toEqual({
      startDate: {
        greater_than_equal: '2027-03-14T08:00:00.000Z',
        less_than: '2027-03-15T07:00:00.000Z',
      },
    })
  })

  it('leaves out a missing bound', () => {
    expect(dayRangeWhere('startDate', null, '12-18-2027', PACIFIC)).toEqual({
      startDate: { less_than: '2027-12-19T08:00:00.000Z' },
    })
  })

  it('returns null with no usable dates', () => {
    expect(dayRangeWhere('startDate', null, null, PACIFIC)).toBeNull()
    expect(dayRangeWhere('startDate', '2027-12-08', 'nonsense', PACIFIC)).toBeNull()
  })
})

describe('startDayOrToday', () => {
  afterEach(() => jest.useRealTimers())

  it('defaults to today in the zone when UTC has already rolled over', () => {
    // 5pm Pacific on Dec 7 is already Dec 8 in UTC
    jest.useFakeTimers().setSystemTime(new Date('2027-12-08T01:00:00Z'))
    expect(startDayOrToday(null, null, PACIFIC)).toBe('12-07-2027')
    // An unreadable start (here ISO) counts as none, so the list stays upcoming-only
    expect(startDayOrToday('2027-12-10', null, PACIFIC)).toBe('12-07-2027')
  })

  it('keeps the given start, and adds none when only an end is given', () => {
    expect(startDayOrToday('12-08-2027', null, PACIFIC)).toBe('12-08-2027')
    expect(startDayOrToday(null, '12-18-2027', PACIFIC)).toBeNull()
  })
})

describe('dayRangeInEachZoneWhere', () => {
  const zones = [PACIFIC, 'Asia/Tokyo']

  it("bounds each zone's documents by that zone's day, and unset ones by UTC", () => {
    const day = (from: string, until: string) => ({
      startDate: { greater_than_equal: from, less_than: until },
    })
    expect(dayRangeInEachZoneWhere('startDate', '12-08-2027', '12-08-2027', zones)).toEqual({
      or: [
        {
          and: [
            { startDate_tz: { equals: PACIFIC } },
            day('2027-12-08T08:00:00.000Z', '2027-12-09T08:00:00.000Z'),
          ],
        },
        {
          and: [
            { startDate_tz: { equals: 'Asia/Tokyo' } },
            day('2027-12-07T15:00:00.000Z', '2027-12-08T15:00:00.000Z'),
          ],
        },
        {
          and: [
            { startDate_tz: { exists: false } },
            day('2027-12-08T00:00:00.000Z', '2027-12-09T00:00:00.000Z'),
          ],
        },
      ],
    })
  })

  it('returns null with no usable dates', () => {
    expect(dayRangeInEachZoneWhere('startDate', null, null, zones)).toBeNull()
    expect(dayRangeInEachZoneWhere('startDate', 'nonsense', null, zones)).toBeNull()
  })
})
