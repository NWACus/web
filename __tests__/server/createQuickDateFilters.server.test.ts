import { createQuickDateFilters } from '@/utilities/createQuickDateFilters'

const datesOf = (filters: ReturnType<typeof createQuickDateFilters>, id: string) => {
  const filter = filters.find((f) => f.id === id)
  return filter && { startDate: filter.startDate(), endDate: filter.endDate() }
}

describe('createQuickDateFilters', () => {
  afterEach(() => jest.useRealTimers())

  it("uses the given timezone's today when UTC has already rolled over", () => {
    // 5pm Pacific on Saturday Dec 4 is already Sunday Dec 5 in UTC
    jest.useFakeTimers().setSystemTime(new Date('2027-12-05T01:00:00Z'))
    const filters = createQuickDateFilters('Past Events', 'America/Los_Angeles')
    expect(datesOf(filters, 'upcoming')).toEqual({ startDate: '12-04-2027', endDate: null })
    expect(datesOf(filters, 'this-week')).toEqual({
      startDate: '12-04-2027',
      endDate: '12-04-2027',
    })
    expect(datesOf(filters, 'past')?.endDate).toBe('12-03-2027')
  })
})
