import { SearchFilter } from '@/components/filters/SearchFilter'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useQueryState } from 'nuqs'
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from 'nuqs/adapters/testing'

/** Stands in for an outside URL change, e.g. the back button, by setting `q` from elsewhere. */
const OutsideNavigation = ({ to }: { to: string | null }) => {
  const [, setQ] = useQueryState('q')
  return (
    <button type="button" onClick={() => setQ(to)}>
      Navigate
    </button>
  )
}

function renderSearch(searchParams = '', outsideTo: string | null = null) {
  const onUrlUpdate = jest.fn<ReturnType<OnUrlUpdateFunction>, Parameters<OnUrlUpdateFunction>>()
  render(
    <NuqsTestingAdapter searchParams={searchParams} onUrlUpdate={onUrlUpdate} hasMemory>
      <SearchFilter placeholder="Search events" />
      <OutsideNavigation to={outsideTo} />
    </NuqsTestingAdapter>,
  )
  return { onUrlUpdate, input: screen.getByRole('searchbox', { name: 'Search events' }) }
}

const lastQuery = (onUrlUpdate: jest.Mock) => onUrlUpdate.mock.lastCall?.[0].searchParams.get('q')

/** Clicks the stand-in without moving focus, as a navigation would. */
const navigateFromOutside = () =>
  act(() => {
    screen.getByRole('button', { name: 'Navigate' }).click()
  })

describe('SearchFilter', () => {
  it('shows the search from the URL', () => {
    const { input } = renderSearch('?q=rescue')
    expect(input).toHaveValue('rescue')
  })

  it('writes typing to the q param once the reader pauses', async () => {
    const { input, onUrlUpdate } = renderSearch()

    fireEvent.change(input, { target: { value: 'res' } })
    fireEvent.change(input, { target: { value: 'rescue' } })

    expect(input).toHaveValue('rescue')
    expect(onUrlUpdate).not.toHaveBeenCalled()
    await waitFor(() => expect(lastQuery(onUrlUpdate)).toBe('rescue'))
    expect(onUrlUpdate).toHaveBeenCalledTimes(1)
  })

  it('trims what it writes, and a trailing space is no new search', async () => {
    const { input, onUrlUpdate } = renderSearch()

    fireEvent.change(input, { target: { value: ' rescue ' } })
    await waitFor(() => expect(lastQuery(onUrlUpdate)).toBe('rescue'))
    fireEvent.change(input, { target: { value: ' rescue  ' } })
    await new Promise((resolve) => setTimeout(resolve, 400))

    expect(input).toHaveValue(' rescue  ')
    expect(onUrlUpdate).toHaveBeenCalledTimes(1)
  })

  it('clears the search from the URL right away and keeps focus in the box', async () => {
    const { input, onUrlUpdate } = renderSearch('?q=rescue&types=workshop')

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))

    expect(input).toHaveValue('')
    expect(input).toHaveFocus()
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled())
    expect(lastQuery(onUrlUpdate)).toBeNull()
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get('types')).toBe('workshop')
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()
  })

  it('keeps the sidebar and mobile copies in step', async () => {
    render(
      <NuqsTestingAdapter hasMemory>
        <div data-testid="sidebar">
          <SearchFilter placeholder="Search events" />
        </div>
        <div data-testid="drawer">
          <SearchFilter placeholder="Search events" />
        </div>
      </NuqsTestingAdapter>,
    )
    const [sidebar, drawer] = screen.getAllByRole('searchbox', { name: 'Search events' })

    sidebar.focus()
    fireEvent.change(sidebar, { target: { value: 'rescue' } })
    await waitFor(() => expect(drawer).toHaveValue('rescue'))

    drawer.focus()
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear search' })[1])
    await waitFor(() => expect(sidebar).toHaveValue(''))
    expect(drawer).toHaveValue('')
  })

  it('follows an outside URL change, like the back button', async () => {
    const { input } = renderSearch('?q=rescue', 'workshop')

    await navigateFromOutside()

    await waitFor(() => expect(input).toHaveValue('workshop'))
  })

  it('keeps the reader’s text, and puts it back in the URL, if a navigation drops it mid-typing', async () => {
    const { input, onUrlUpdate } = renderSearch('?q=rescue', null)

    input.focus()
    await navigateFromOutside()

    expect(input).toHaveValue('rescue')
    await waitFor(() => expect(lastQuery(onUrlUpdate)).toBe('rescue'))
  })
})
