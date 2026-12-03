import { mapV3NWACWeatherForecastDay } from '@/services/nac/sources/v3/nwacWeatherMappers'
import { nwacWeatherForecastsResponseSchema } from '@/services/nac/types/nwacWeatherSchemas'
import fixture from './fixtures/nwac-weather-forecasts.json'

const mockGetDay = jest.fn()
jest.mock('../../src/services/nac/sources', () => ({
  getNWACWeatherSource: () => ({ getDay: (...a: unknown[]) => mockGetDay(...a) }),
}))

import { getNWACWeatherForForecast } from '@/services/nac/nwacWeatherForForecast'

const day = mapV3NWACWeatherForecastDay(nwacWeatherForecastsResponseSchema.parse(fixture))
const OLYMPICS = 1645
const TZ = 'America/Los_Angeles'

// The fixture is 2026-09-14: a morning issuance at 7 am PDT and an afternoon one at 3 pm PDT.
beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-09-15T15:00:00Z') })
  mockGetDay.mockReset()
  mockGetDay.mockImplementation(async (date: string) => (date === '2026-09-14' ? day : null))
})

afterEach(() => {
  jest.useRealTimers()
})

// The choice itself is covered through the widget's route, nwacWeatherZoneRoute.server.test.ts.
describe('getNWACWeatherForForecast', () => {
  it('picks the issuance the forecast was written against', async () => {
    // 6 pm PDT: the afternoon issuance.
    const found = await getNWACWeatherForForecast('nwac', OLYMPICS, '2026-09-15T01:00:00Z', TZ)

    expect(found?.issuances.map((i) => i.type)).toEqual(['afternoon'])
  })

  it('holds a forecast marked archived to what it was written against, even on its day', async () => {
    // 1 pm PDT, for the 15th, read on the 15th: the afternoon issuance is out but came after it.
    const found = await getNWACWeatherForForecast('nwac', OLYMPICS, '2026-09-14T20:00:00Z', TZ, {
      archived: true,
    })

    expect(found?.issuances.map((i) => i.type)).toEqual(['morning'])
    expect(found?.windows).toEqual([
      { startsAt: '2026-09-15T01:00:00.000Z', issuance: 0, periodKeys: ['n1', 'd2'], held: true },
    ])
    expect(mockGetDay).not.toHaveBeenCalledWith('2026-09-15', expect.anything())
  })

  it("passes over an issuance that doesn't forecast the 24 hours on show", async () => {
    // 7 pm PDT the 14th: the morning issuance has that night and the 15th, a later one without the 15th doesn't.
    jest.setSystemTime(new Date('2026-09-15T02:00:00Z'))
    const [afternoon, morning] = day?.issuances ?? []
    const withoutDayOne = {
      ...afternoon,
      periods: afternoon.periods.filter((p) => p.date !== '2026-09-15'),
    }
    mockGetDay.mockImplementation(async (date: string) =>
      date === '2026-09-14' && day ? { ...day, issuances: [withoutDayOne, morning] } : null,
    )

    const found = await getNWACWeatherForForecast('nwac', OLYMPICS, '2026-09-15T01:00:00Z', TZ)

    expect(found?.issuances.map((i) => i.type)).toEqual(['morning'])
  })

  // The app asks with the reader's clock, and an issuance rarely goes out at the same minute each day.
  it('keeps the last issuance past 24 hours while the next is still to come', async () => {
    // 3:30 pm PDT the 15th, half an hour past a day since the 14th's afternoon issuance.
    jest.setSystemTime(new Date('2026-09-15T22:30:00Z'))

    const found = await getNWACWeatherForForecast('nwac', OLYMPICS, '2026-09-15T22:30:00Z', TZ)

    expect(found?.issuances.map((i) => i.type)).toEqual(['afternoon'])
    expect(found?.windows[0]).toMatchObject({ issuance: 0, periodKeys: ['d2', 'n2'] })
  })

  // A holiday forecast published the 13th, valid the 14th, read the 15th. Held, it could only show
  // an issuance from before it (none in the fixture), never the 14th's.
  it("keeps the zone's latest forecast in force past its valid date", async () => {
    const published = '2026-09-14T01:00:00Z'

    expect(await getNWACWeatherForForecast('nwac', OLYMPICS, published, TZ)).toBeNull()

    const live = await getNWACWeatherForForecast('nwac', OLYMPICS, published, TZ, {
      latestForZone: true,
    })
    expect(live?.issuances.map((i) => i.type)).toEqual(['afternoon'])
    expect(live?.windows[0]).toEqual({
      startsAt: '2026-09-15T13:00:00.000Z',
      issuance: 0,
      periodKeys: ['d2', 'n2'],
    })
    for (const date of ['2026-09-12', '2026-09-13', '2026-09-14', '2026-09-15']) {
      expect(mockGetDay).toHaveBeenCalledWith(date, expect.anything())
    }
  })

  it('reads only the last three days for a forecast that has been up for weeks', async () => {
    const found = await getNWACWeatherForForecast('nwac', OLYMPICS, '2026-09-02T01:00:00Z', TZ, {
      latestForZone: true,
    })

    expect(found?.issuances.map((i) => i.type)).toEqual(['afternoon'])
    expect(mockGetDay.mock.calls.map(([date]) => date).sort()).toEqual([
      '2026-08-31',
      '2026-09-01',
      '2026-09-13',
      '2026-09-14',
      '2026-09-15',
    ])
  })

  // Published 6 pm PDT the 14th, valid the 15th, read the 20th with nothing issued since the 14th.
  it('keeps what it was written against when no recent issuance covers the hours on show', async () => {
    jest.setSystemTime(new Date('2026-09-20T17:00:00Z'))

    const found = await getNWACWeatherForForecast('nwac', OLYMPICS, '2026-09-15T01:00:00Z', TZ, {
      latestForZone: true,
    })

    expect(found?.issuances.map((i) => i.type)).toEqual(['afternoon'])
    expect(found?.windows).toEqual([
      { startsAt: '2026-09-15T01:00:00.000Z', issuance: 0, periodKeys: ['n1', 'd2'], held: true },
    ])
  })

  it('reads nothing for any other center', async () => {
    expect(await getNWACWeatherForForecast('sac', OLYMPICS, '2026-09-15T01:00:00Z', TZ)).toBeNull()
    expect(mockGetDay).not.toHaveBeenCalled()
  })

  it('throws when a day cannot be read, rather than answering none', async () => {
    mockGetDay.mockRejectedValue(new Error('upstream down'))

    await expect(
      getNWACWeatherForForecast('nwac', OLYMPICS, '2026-09-15T01:00:00Z', TZ),
    ).rejects.toThrow('upstream down')
  })

  // Without the 15th, the 14th's afternoon issuance would stand in for the 15th's own.
  it('throws when only one of the two days can be read', async () => {
    mockGetDay.mockImplementation(async (date: string) => {
      if (date === '2026-09-14') return day
      throw new Error('upstream down')
    })

    await expect(
      getNWACWeatherForForecast('nwac', OLYMPICS, '2026-09-15T13:00:00Z', TZ),
    ).rejects.toThrow('upstream down')
  })
})
