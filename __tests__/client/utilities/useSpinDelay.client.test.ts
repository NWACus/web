import { useSpinDelay } from '@/utilities/useSpinDelay'
import { act, renderHook } from '@testing-library/react'

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

const render = (loading: boolean) =>
  renderHook(({ loading }) => useSpinDelay(loading, { delay: 300, minDuration: 400 }), {
    initialProps: { loading },
  })

describe('useSpinDelay', () => {
  it('never shows for loading shorter than the delay', () => {
    const { result, rerender } = render(true)
    act(() => jest.advanceTimersByTime(299))
    rerender({ loading: false })
    act(() => jest.advanceTimersByTime(1000))
    expect(result.current).toBe(false)
  })

  it('shows once loading outlasts the delay', () => {
    const { result } = render(true)
    expect(result.current).toBe(false)
    act(() => jest.advanceTimersByTime(300))
    expect(result.current).toBe(true)
  })

  it('stays shown for the minimum duration even if loading ends sooner', () => {
    const { result, rerender } = render(true)
    act(() => jest.advanceTimersByTime(300))
    act(() => jest.advanceTimersByTime(100))
    rerender({ loading: false })
    act(() => jest.advanceTimersByTime(299))
    expect(result.current).toBe(true)
    act(() => jest.advanceTimersByTime(1))
    expect(result.current).toBe(false)
  })

  it('hides as soon as loading ends after the minimum duration', () => {
    const { result, rerender } = render(true)
    act(() => jest.advanceTimersByTime(1000))
    rerender({ loading: false })
    act(() => jest.advanceTimersByTime(0))
    expect(result.current).toBe(false)
  })
})
