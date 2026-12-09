import { useObservationList } from '@/components/observations/useObservationList'
import type { ObservationKind } from '@/services/nac/model/observation'
import { DEFAULT_LIST_STATE, type ListState } from '@/services/nac/observations/filters'
import type { BBox } from '@/services/nac/observations/listParams'
import { act, renderHook } from '@testing-library/react'

const BBOX: BBox = [-122, 46, -120, 49]

interface Props {
  kind: ObservationKind
  search: string
  list: ListState
}

const response = (page: number) => ({ items: [], total: 0, page })

describe('useObservationList', () => {
  const fetchMock = jest.fn()

  beforeEach(() => {
    jest.useFakeTimers()
    fetchMock.mockReset()
    fetchMock.mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => response(Number(new URL(url, 'http://x').searchParams.get('page') ?? 1)),
    }))
    global.fetch = fetchMock
  })
  afterEach(() => jest.useRealTimers())

  async function settle(ms: number) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(ms)
    })
  }

  function renderList(initial: Props) {
    return renderHook(
      (props: Props) => useObservationList({ centerSlug: 'nwac', bbox: BBOX, ...props }),
      { initialProps: initial },
    )
  }

  const first: Props = { kind: 'observation', search: '', list: DEFAULT_LIST_STATE }

  it('waits out a burst of filter changes, as the widget does', async () => {
    const { result, rerender } = renderList(first)
    await settle(150)
    expect(result.current.state).toBe('ready')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    rerender({ ...first, search: 'observer=%5B%22public%22%5D' })
    await settle(100)
    rerender({ ...first, search: 'observer=%5B%22public%22%2C%22forecaster%22%5D' })
    await settle(100)
    // Still showing the last answer, and nothing asked yet.
    expect(result.current.state).toBe('ready')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await settle(50)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][0]).toContain('forecaster')
  })

  it('asks at once for another page or sort', async () => {
    const { result, rerender } = renderList(first)
    await settle(150)

    rerender({ ...first, search: 'page=2', list: { ...DEFAULT_LIST_STATE, page: 2 } })
    await settle(0)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][0]).toContain('page=2')
    expect(result.current.state).toBe('ready')

    rerender({
      ...first,
      search: 'sortBy=createdAt',
      list: { ...DEFAULT_LIST_STATE, sortBy: 'createdAt' },
    })
    await settle(0)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('never shows one tab’s list under the other, and asks for the new tab at once', async () => {
    const { result, rerender } = renderList(first)
    await settle(150)
    expect(result.current.state).toBe('ready')

    rerender({ ...first, kind: 'avalanche' })
    // The same render the tab changes in: the observations' answer is not the avalanches'.
    expect(result.current.state).toBe('loading')
    await settle(0)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][0]).toContain('/observations/avalanches/list')
    expect(result.current.state).toBe('ready')
  })
})
