import { PlaceSearch } from '@/components/observations/filters/PlaceSearch'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen } from '@testing-library/react'

jest.mock('../../../src/components/observations/map/placeSearch', () => ({
  suggestPlaces: jest.fn(async () => [
    { id: 'baker', name: 'Mount Baker', context: 'Whatcom County Washington', regionCode: 'WA' },
  ]),
  retrievePlace: jest.fn(),
}))

async function typeQuery(input: HTMLElement, query: string) {
  fireEvent.change(input, { target: { value: query } })
  // The search waits half a second after typing stops.
  await act(async () => {
    await jest.advanceTimersByTimeAsync(500)
  })
}

describe('PlaceSearch', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  function renderSearch() {
    render(
      <PlaceSearch
        token="token"
        chosen={null}
        proximity={() => null}
        onChoose={jest.fn()}
        onClear={jest.fn()}
      />,
    )
    return screen.getByRole('combobox', { name: 'Search for a location' })
  }

  it('closes its suggestions on a press elsewhere, keeping what was typed', async () => {
    const input = renderSearch()
    await typeQuery(input, 'Mount Baker')
    expect(screen.getByRole('option', { name: /Mount Baker/ })).toBeVisible()

    // A press inside the search (on the input, say) leaves them open.
    fireEvent.pointerDown(input)
    expect(screen.getByRole('option', { name: /Mount Baker/ })).toBeVisible()

    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('option')).not.toBeInTheDocument()
    expect(input).toHaveValue('Mount Baker')
  })

  it('closes its suggestions on Escape, and searches again on more typing', async () => {
    const input = renderSearch()
    await typeQuery(input, 'Mount Baker')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('option')).not.toBeInTheDocument()

    await typeQuery(input, 'Mount Baker Ski')
    expect(screen.getByRole('option', { name: /Mount Baker/ })).toBeVisible()
  })
})
