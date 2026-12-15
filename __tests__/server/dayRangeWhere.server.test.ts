import { dayRangeWhere } from '@/utilities/dayRangeWhere'

const PACIFIC = 'America/Los_Angeles'

describe('dayRangeWhere', () => {
  afterEach(() => jest.useRealTimers())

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

  it('keeps past events when only an end date is given', () => {
    expect(dayRangeWhere('startDate', null, '12-18-2027', PACIFIC)).toEqual({
      startDate: { less_than: '2027-12-19T08:00:00.000Z' },
    })
  })

  it('defaults to today in the center’s zone when UTC has already rolled over', () => {
    // 5pm Pacific on Dec 7 is already Dec 8 in UTC
    jest.useFakeTimers().setSystemTime(new Date('2027-12-08T01:00:00Z'))
    expect(dayRangeWhere('startDate', null, null, PACIFIC)).toEqual({
      startDate: { greater_than_equal: '2027-12-07T08:00:00.000Z' },
    })
  })

  it('drops a malformed date', () => {
    expect(dayRangeWhere('startDate', '2027-12-08', 'nonsense', PACIFIC)).toBeNull()
  })
})
