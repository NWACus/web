import '@testing-library/jest-dom'
import { act, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'

let mockSearchParams = new URLSearchParams()
let mockInView = true
jest.mock('next/navigation', () => ({ useSearchParams: () => mockSearchParams }))
jest.mock('react-intersection-observer', () => ({
  useInView: () => ({ ref: jest.fn(), inView: mockInView }),
}))
// The real previews pull in the Payload config, which jsdom can't load.
jest.mock('../../../src/components/EventPreview', () => ({
  EventPreview: ({ event }: { event: { title: string } }) => <p>{event.title}</p>,
}))
jest.mock('../../../src/components/PostPreview', () => ({ PostPreview: () => null }))
let mockOrigin: { point: { latitude: number; longitude: number }; query: string } | null = null
jest.mock('../../../src/components/EventsMap/useNearOrigin', () => ({
  ...jest.requireActual('../../../src/components/EventsMap/useNearOrigin'),
  useNearOrigin: () => mockOrigin,
}))
jest.mock('../../../src/components/CoursePreviewSmallRow', () => ({
  CoursePreviewSmallRow: () => null,
}))

import { CoursesList } from '@/components/courses/CoursesList'
import { EventsList } from '@/components/EventsList'
import { FilterParamsProvider } from '@/components/filters/FilterParamsContext'
import { PostsList } from '@/components/PostsList'
import { FiltersTotalProvider, useFiltersTotalContext } from '@/contexts/FiltersTotalContext'
import { buildCourse } from '../../builders'

let mockFetch: jest.Mock

const page = (body: object) => Promise.resolve({ json: () => Promise.resolve(body) })
const emptyPage = { events: [], posts: [], courses: [], hasMore: false, total: 0 }
const withTotal = (list: ReactNode) => (
  <FiltersTotalProvider initialTotal={0}>{list}</FiltersTotalProvider>
)
const fetchedUrl = (call: number) => new URL(mockFetch.mock.calls[call][0], 'http://localhost')

beforeEach(() => {
  mockSearchParams = new URLSearchParams()
  mockInView = true
  mockOrigin = null
  mockFetch = jest.fn(() => page(emptyPage))
  // defineProperty rather than assignment: jsdom has no fetch to spy on.
  Object.defineProperty(globalThis, 'fetch', {
    configurable: true,
    writable: true,
    value: mockFetch,
  })
})

describe.each([
  [
    'EventsList',
    '/api/nwac/events',
    <EventsList key="e" initialEvents={[]} initialHasMore center="nwac" />,
  ],
  [
    'PostsList',
    '/api/nwac/posts',
    <PostsList key="p" initialPosts={[]} initialHasMore center="nwac" />,
  ],
  ['CoursesList', '/api/courses/list', <CoursesList key="c" initialCourses={[]} initialHasMore />],
])('%s', (_name, pathname, list) => {
  it('fetches the next page with a single ? so the API reads offset', async () => {
    render(withTotal(list))

    await waitFor(() => expect(mockFetch).toHaveBeenCalled())
    expect(fetchedUrl(0).pathname).toBe(pathname)
    expect(fetchedUrl(0).searchParams.get('offset')).toBe('0')
  })
})

describe('InfiniteList', () => {
  it("passes the page's filters to the API and drops empty and unrelated params", async () => {
    mockSearchParams = new URLSearchParams('types=a,b&startDate=&utm_source=x')
    render(withTotal(<EventsList initialEvents={[]} initialHasMore center="nwac" />))

    await waitFor(() => expect(mockFetch).toHaveBeenCalled())
    expect([...fetchedUrl(0).searchParams]).toEqual([
      ['types', 'a,b'],
      ['offset', '0'],
    ])
  })

  it('sends the default sort when the page URL has none', async () => {
    render(
      withTotal(<PostsList initialPosts={[]} initialHasMore center="nwac" defaultSort="title" />),
    )

    await waitFor(() => expect(mockFetch).toHaveBeenCalled())
    expect(fetchedUrl(0).searchParams.get('sort')).toBe('title')
  })

  it('starts over from the first page when a filter changes, but not for other params', async () => {
    mockInView = false
    mockFetch.mockImplementation(() =>
      page({ ...emptyPage, events: [{ id: 1, title: 'Avalanche Awareness' }] }),
    )
    const list = () => withTotal(<EventsList initialEvents={[]} initialHasMore center="nwac" />)
    const { rerender } = render(list())

    mockSearchParams = new URLSearchParams('utm_source=x')
    rerender(list())
    expect(mockFetch).not.toHaveBeenCalled()

    mockSearchParams = new URLSearchParams('types=workshop')
    rerender(list())
    expect(await screen.findByText('Avalanche Awareness')).toBeInTheDocument()
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(fetchedUrl(0).searchParams.get('types')).toBe('workshop')
    expect(fetchedUrl(0).searchParams.get('offset')).toBe('0')
  })

  it('marks the total as updating until the refetch for new filters lands', async () => {
    mockInView = false
    let resolveReset: (body: object) => void = () => {}
    mockFetch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveReset = (body) => resolve({ json: () => Promise.resolve(body) })
        }),
    )
    const TotalProbe = () => {
      const { total, isUpdating } = useFiltersTotalContext()
      return <p>{isUpdating ? 'updating' : `total ${total}`}</p>
    }
    const list = () =>
      withTotal(
        <>
          <EventsList initialEvents={[]} initialHasMore={false} center="nwac" />
          <TotalProbe />
        </>,
      )
    const { rerender } = render(list())
    expect(screen.getByText('total 0')).toBeInTheDocument()

    mockSearchParams = new URLSearchParams('q=rescue')
    rerender(list())
    expect(await screen.findByText('updating')).toBeInTheDocument()

    resolveReset({ ...emptyPage, events: [{ id: 1, title: 'Rescue' }], total: 1 })
    expect(await screen.findByText('total 1')).toBeInTheDocument()
  })

  it('records which search the total counts, and when the refetch for it failed', async () => {
    mockInView = false
    const CountsProbe = () => {
      const { totalCounts, isUpdating } = useFiltersTotalContext()
      if (isUpdating) return <p>updating</p>
      return <p>{`${totalCounts.search || 'none'} ${totalCounts.failed ? 'failed' : 'ok'}`}</p>
    }
    const list = () =>
      withTotal(
        <>
          <EventsList initialEvents={[]} initialHasMore={false} center="nwac" />
          <CountsProbe />
        </>,
      )
    const { rerender } = render(list())
    expect(screen.getByText('none ok')).toBeInTheDocument()

    mockSearchParams = new URLSearchParams('q=rescue!')
    rerender(list())
    expect(await screen.findByText('rescue ok')).toBeInTheDocument()

    mockFetch.mockImplementationOnce(() => Promise.reject(new Error('offline')))
    mockSearchParams = new URLSearchParams('q=bend')
    rerender(list())
    expect(await screen.findByText('bend failed')).toBeInTheDocument()
  })

  it('fades the old results only once a refetch for new filters is slow', async () => {
    mockInView = false
    const list = () =>
      withTotal(<EventsList initialEvents={[]} initialHasMore={false} center="nwac" />)
    const { container, rerender } = render(list())
    mockFetch.mockImplementationOnce(() =>
      page({ ...emptyPage, events: [{ id: 1, title: 'Rescue' }], total: 1 }),
    )
    mockSearchParams = new URLSearchParams('q=rescue')
    rerender(list())
    expect(await screen.findByText('Rescue')).toBeInTheDocument()

    jest.useFakeTimers()
    mockFetch.mockImplementationOnce(() => new Promise(() => {}))
    mockSearchParams = new URLSearchParams('q=bend')
    rerender(list())
    const listElement = container.querySelector('[aria-busy]')
    expect(listElement).toHaveAttribute('aria-busy', 'true')
    expect(listElement).not.toHaveClass('opacity-50')

    act(() => jest.advanceTimersByTime(300))
    expect(listElement).toHaveClass('opacity-50')
    jest.useRealTimers()
  })

  it('drops a next page still loading when the filters change', async () => {
    let resolveStale: (body: object) => void = () => {}
    mockFetch
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveStale = (body) => resolve({ json: () => Promise.resolve(body) })
          }),
      )
      .mockImplementationOnce(() => page({ ...emptyPage, events: [{ id: 2, title: 'Fresh' }] }))
    const list = () => withTotal(<EventsList initialEvents={[]} initialHasMore center="nwac" />)
    const { rerender } = render(list())
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1))

    mockSearchParams = new URLSearchParams('types=workshop')
    rerender(list())
    expect(await screen.findByText('Fresh')).toBeInTheDocument()
    resolveStale({ ...emptyPage, events: [{ id: 1, title: 'Stale' }] })

    expect(mockFetch.mock.calls[0][1].signal.aborted).toBe(true)
    await waitFor(() => expect(screen.queryByText('Stale')).not.toBeInTheDocument())
    expect(screen.getByText('Fresh')).toBeInTheDocument()
  })

  it("doesn't load the old filters' next page alongside the reset", async () => {
    mockInView = false
    const shown = [
      { id: 1, title: 'One' },
      { id: 2, title: 'Two' },
    ]
    // @ts-expect-error the stub events carry only what the mocked preview renders
    const list = () => withTotal(<EventsList initialEvents={shown} initialHasMore center="nwac" />)
    const { rerender } = render(list())

    mockInView = true
    mockSearchParams = new URLSearchParams('types=workshop')
    rerender(list())

    await waitFor(() => expect(mockFetch).toHaveBeenCalled())
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(fetchedUrl(0).searchParams.get('offset')).toBe('0')
  })

  it('skips items already shown when the next page overlaps', async () => {
    mockFetch
      .mockImplementationOnce(() =>
        page({
          ...emptyPage,
          hasMore: true,
          events: [
            { id: 1, title: 'One' },
            { id: 2, title: 'Two' },
          ],
        }),
      )
      .mockImplementationOnce(() =>
        page({
          ...emptyPage,
          events: [
            { id: 2, title: 'Two' },
            { id: 3, title: 'Three' },
          ],
        }),
      )
    render(withTotal(<EventsList initialEvents={[]} initialHasMore center="nwac" />))

    expect(await screen.findByText('Three')).toBeInTheDocument()
    expect(screen.getAllByText('Two')).toHaveLength(1)
    expect(fetchedUrl(1).searchParams.get('offset')).toBe('2')
  })

  it('refetches events sorted from the device location, which the server never sees', async () => {
    mockInView = false
    mockSearchParams = new URLSearchParams('near=me')
    mockOrigin = { point: { latitude: 47.61, longitude: -122.33 }, query: '47.61,-122.33' }
    render(withTotal(<EventsList initialEvents={[]} initialHasMore center="nwac" />))

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1))
    expect(fetchedUrl(0).searchParams.get('near')).toBe('47.61,-122.33')
    expect(fetchedUrl(0).searchParams.get('offset')).toBe('0')
  })

  it('lists unplaced events under their own heading once sorted by distance', async () => {
    mockInView = false
    mockSearchParams = new URLSearchParams('near=47.6,-120.66')
    mockOrigin = { point: { latitude: 47.6, longitude: -120.66 }, query: '47.6000,-120.6600' }
    const events = [
      { id: 1, title: 'Trailhead', location: { coordinates: { latitude: 47.5, longitude: -121 } } },
      { id: 2, title: 'Webinar', location: { isVirtual: true } },
    ]
    // @ts-expect-error the stub events carry only what the list and mocked preview read
    render(withTotal(<EventsList initialEvents={events} initialHasMore center="nwac" />))

    const heading = screen.getByRole('heading', { name: 'Online & no location' })
    expect(screen.getByText('Trailhead').compareDocumentPosition(heading)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('names the list in its error state', async () => {
    mockFetch.mockImplementation(() => Promise.reject(new Error('offline')))
    render(withTotal(<CoursesList initialCourses={[]} initialHasMore />))

    expect(await screen.findByRole('heading', { name: 'Error loading courses' })).toBeVisible()
    expect(
      screen.getByText('An unexpected error occurred while loading more courses.'),
    ).toBeVisible()
  })
})

describe('CoursesList on a statically rendered page', () => {
  const course = buildCourse({ id: 7 })

  it('keeps the rendered courses when the URL asks for nothing else', async () => {
    mockInView = false
    render(
      withTotal(
        <CoursesList
          initialCourses={[course]}
          initialHasMore={false}
          filters={{ states: 'CA,NV' }}
          renderedQuery="states=CA%2CNV"
        />,
      ),
    )

    await act(async () => {})
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it("hides the rendered courses and refetches when the URL holds the reader's filters", async () => {
    mockInView = false
    mockSearchParams = new URLSearchParams('types=rec-1')
    render(
      withTotal(<CoursesList initialCourses={[course]} initialHasMore={false} renderedQuery="" />),
    )

    expect(screen.queryByText('No courses found matching your criteria.')).not.toBeInTheDocument()
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1))
    expect(fetchedUrl(0).searchParams.get('types')).toBe('rec-1')
  })

  it('reads its prefixed params and sends the API the plain names', async () => {
    mockSearchParams = new URLSearchParams('types=rec-1&courses2-types=rec-2&courses2-q=stevens')
    render(
      withTotal(
        <FilterParamsProvider prefix="courses2-">
          <CoursesList initialCourses={[]} initialHasMore />
        </FilterParamsProvider>,
      ),
    )

    await waitFor(() => expect(mockFetch).toHaveBeenCalled())
    expect(fetchedUrl(0).searchParams.get('types')).toBe('rec-2')
    expect(fetchedUrl(0).searchParams.get('q')).toBe('stevens')
  })
})
