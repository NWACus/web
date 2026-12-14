import { SearchFilter } from '@/components/filters/SearchFilter'
import { SearchResultsSummary } from '@/components/filters/SearchResultsSummary'
import { FiltersTotalProvider, useFiltersTotalContext } from '@/contexts/FiltersTotalContext'
import { normalizeSearchQuery } from '@/utilities/fuzzySearch'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from 'nuqs/adapters/testing'

/** Stands in for the list, which marks the total as updating while it refetches, and can fail. */
const ListStandIn = () => {
  const { setIsUpdating, setTotalCounts } = useFiltersTotalContext()
  return (
    <>
      <button type="button" onClick={() => setIsUpdating(true)}>
        Refetch
      </button>
      <button type="button" onClick={() => setTotalCounts({ search: 'rescue', failed: true })}>
        Fail
      </button>
    </>
  )
}

/** The server counted `total` for `countedSearch`, which defaults to the URL's search. */
function renderSummary(searchParams: string, total: number, countedSearch?: string) {
  const onUrlUpdate = jest.fn<ReturnType<OnUrlUpdateFunction>, Parameters<OnUrlUpdateFunction>>()
  const initialSearch =
    countedSearch ?? normalizeSearchQuery(new URLSearchParams(searchParams).get('q'))
  const { container } = render(
    <NuqsTestingAdapter searchParams={searchParams} onUrlUpdate={onUrlUpdate} hasMemory>
      <FiltersTotalProvider initialTotal={total} initialSearch={initialSearch}>
        <SearchFilter placeholder="Search events" />
        <SearchResultsSummary docLabel="events" docLabelSingular="event" />
        <ListStandIn />
      </FiltersTotalProvider>
    </NuqsTestingAdapter>,
  )
  return { onUrlUpdate, container }
}

/** The search box has its own Clear search button; the summary's comes after it. */
const summaryClearButton = () => {
  const buttons = screen.getAllByRole('button', { name: 'Clear search' })
  return buttons[buttons.length - 1]
}

const summaryText = (container: HTMLElement) =>
  container.querySelector('[aria-live]')?.textContent ?? ''

describe('SearchResultsSummary', () => {
  it('says how many results match the search and that they are ranked', () => {
    const { container } = renderSummary('?q=rescue', 3)
    expect(summaryText(container)).toContain('3 events match “rescue”, best matches first')
  })

  it('counts one result in the singular and none plainly', () => {
    expect(summaryText(renderSummary('?q=rescue', 1).container)).toContain(
      '1 event matches “rescue”',
    )
    expect(summaryText(renderSummary('?q=xyzzy', 0).container)).toContain('No events match “xyzzy”')
  })

  it('shows nothing without a search, or for one too short to apply', () => {
    expect(summaryText(renderSummary('', 9).container)).toBe('')
    expect(summaryText(renderSummary('?q=a', 9).container)).toBe('')
  })

  it('shows the search as it was run, without the characters it ignores', () => {
    const { container } = renderSummary('?q=rescue!!', 3)
    expect(summaryText(container)).toContain('3 events match “rescue”')
  })

  describe('while the list refetches', () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    it('keeps describing the results on screen, then says it is searching once that takes a while', () => {
      const { container } = renderSummary('?q=rescue', 9)
      fireEvent.click(screen.getByRole('button', { name: 'Refetch' }))
      expect(summaryText(container)).toContain('9 events match “rescue”')

      act(() => jest.advanceTimersByTime(300))
      expect(summaryText(container)).toContain('Searching for “rescue”')
      expect(summaryText(container)).not.toContain('9')
    })

    it("names the search the count belongs to, not a newer one the list hasn't fetched yet", () => {
      const { container } = renderSummary('?q=rescue+bend', 9, 'rescue')
      expect(summaryText(container)).toContain('9 events match “rescue”')
      expect(summaryText(container)).not.toContain('rescue bend')

      act(() => jest.advanceTimersByTime(300))
      expect(summaryText(container)).toContain('Searching for “rescue bend”')
      expect(summaryText(container)).not.toContain('9')
    })
  })

  it("says the results couldn't load instead of giving a count when the refetch fails", () => {
    const { container } = renderSummary('?q=rescue', 9)
    fireEvent.click(screen.getByRole('button', { name: 'Fail' }))
    expect(summaryText(container)).toContain("Couldn't load results for “rescue”")
    expect(summaryText(container)).not.toContain('9')
  })

  it('clears the search and nothing else', async () => {
    const { onUrlUpdate } = renderSummary('?q=rescue&types=workshop', 3)
    fireEvent.click(summaryClearButton())
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled())
    const searchParams = onUrlUpdate.mock.lastCall?.[0].searchParams
    expect(searchParams?.get('q')).toBeNull()
    expect(searchParams?.get('types')).toBe('workshop')
  })

  it('clears the search even while the search box has focus', async () => {
    const { onUrlUpdate } = renderSummary('?q=rescue', 3)
    const input = screen.getByRole('searchbox', { name: 'Search events' })
    act(() => input.focus())
    // A tap that doesn't move focus off the search box, as on iOS
    act(() => {
      summaryClearButton().click()
    })
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled())
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get('q')).toBeNull()
    expect(input).toHaveValue('')
  })
})
