import '@testing-library/jest-dom'
import { fireEvent, render, screen } from '@testing-library/react'

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({
    children,
    href,
    ...rest
  }: {
    children: React.ReactNode
    href: string
    [key: string]: unknown
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

import { CoursePreviewSmallRow } from '@/components/CoursePreviewSmallRow'
import type { Course, Provider } from '@/payload-types'

const testProvider: Provider = {
  id: 1,
  name: 'Mountain Education Center',
  statesServiced: ['WA'],
  courseTypes: ['rec-1'],
  slug: 'mountain-education-center',
  updatedAt: '',
  createdAt: '',
}

const baseCourse: Course = {
  id: 1,
  title: 'AIARE Recreational Level 1',
  startDate: '2027-02-14T08:00:00.000Z',
  startDate_tz: 'America/Los_Angeles',
  endDate: '2027-02-16T17:00:00.000Z',
  endDate_tz: 'America/Los_Angeles',
  registrationDeadline_tz: 'America/Los_Angeles',
  location: {
    placeName: 'Mountain Education Center',
    city: 'Leavenworth',
    state: 'WA',
  },
  courseType: 'rec-1',
  provider: testProvider,
  updatedAt: '',
  createdAt: '',
}

describe('CoursePreviewSmallRow subtitle', () => {
  it('renders the subtitle below the title and provider line when present', () => {
    const doc: Course = {
      ...baseCourse,
      subtitle: '3-day comprehensive avalanche course',
    }
    render(<CoursePreviewSmallRow doc={doc} />)

    const title = screen.getByText('AIARE Recreational Level 1')
    const provider = screen.getByText('Provided by:').parentElement
    const subtitle = screen.getByText('3-day comprehensive avalanche course')

    expect(provider).toHaveTextContent('Provided by: Mountain Education Center')
    expect(title.compareDocumentPosition(subtitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(provider?.compareDocumentPosition(subtitle)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('renders the subtitle under the title for courses with courseUrl (external link)', () => {
    const doc: Course = {
      ...baseCourse,
      subtitle: '3-day comprehensive avalanche course',
      courseUrl: 'https://example.com/register',
    }
    render(<CoursePreviewSmallRow doc={doc} />)

    // The title link stretches over the row, so the subtitle sits beside it rather than inside it
    const link = screen.getByRole('link', { name: 'AIARE Recreational Level 1' })
    expect(link).toHaveAttribute('href', 'https://example.com/register')
    const subtitle = screen.getByText('3-day comprehensive avalanche course')
    expect(link.closest('article')).toContainElement(subtitle)
    expect(link.compareDocumentPosition(subtitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('does not render an empty gap when no subtitle is provided', () => {
    const doc: Course = { ...baseCourse }
    render(<CoursePreviewSmallRow doc={doc} />)

    expect(screen.getByText('AIARE Recreational Level 1')).toBeInTheDocument()
    expect(screen.queryByText(/comprehensive/)).not.toBeInTheDocument()
  })

  it('does not show the subtitle again in the expanded details panel', () => {
    const doc: Course = {
      ...baseCourse,
      subtitle: '3-day comprehensive avalanche course',
      description: 'Learn essential avalanche safety skills.',
    }
    render(<CoursePreviewSmallRow doc={doc} />)

    // Subtitle should appear once (in the always-visible header)
    expect(screen.getAllByText('3-day comprehensive avalanche course')).toHaveLength(1)

    // Expand details
    fireEvent.click(screen.getByRole('button', { name: 'Expand details' }))

    // Subtitle should still appear only once (not duplicated in expanded panel)
    expect(screen.getAllByText('3-day comprehensive avalanche course')).toHaveLength(1)
    // The description should appear in the expanded panel
    expect(screen.getByText('Learn essential avalanche safety skills.')).toBeInTheDocument()
  })

  it('does not show an expand toggle when subtitle is the only extra detail', () => {
    const doc: Course = {
      ...baseCourse,
      subtitle: '3-day comprehensive avalanche course',
    }
    render(<CoursePreviewSmallRow doc={doc} />)

    expect(screen.getByText('3-day comprehensive avalanche course')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /expand/i })).not.toBeInTheDocument()
  })
})

describe('CoursePreviewSmallRow dates', () => {
  it('shows calendar dates only, with no time or timezone', () => {
    const { container } = render(<CoursePreviewSmallRow doc={baseCourse} />)

    const time = container.querySelector('time')
    expect(time).toHaveTextContent(/^Feb 14 - Feb 16, 2027$/)
    expect(time).toHaveAttribute('datetime', baseCourse.startDate)
  })
})

describe('CoursePreviewSmallRow search highlighting', () => {
  it('marks the title and subtitle words matching the search', () => {
    const { container } = render(
      <CoursePreviewSmallRow
        doc={{ ...baseCourse, subtitle: 'Splitboard and ski touring' }}
        highlight="recreationl splitbord"
      />,
    )
    const marks = [...container.querySelectorAll('mark')].map((mark) => mark.textContent)
    expect(marks).toEqual(['Recreational', 'Splitboard'])
  })

  it('marks the description words matching the search once expanded', () => {
    const { container } = render(
      <CoursePreviewSmallRow
        doc={{ ...baseCourse, courseUrl: null, description: 'Companion rescue with beacons' }}
        highlight="beacon"
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Expand details' }))
    const marks = [...container.querySelectorAll('mark')].map((mark) => mark.textContent)
    expect(marks).toEqual(['beacons'])
  })

  it('marks the location and provider words matching the search', () => {
    const { container } = render(
      <CoursePreviewSmallRow
        doc={{ ...baseCourse, location: { placeName: 'Stevens Pass', state: 'WA' } }}
        highlight="stevens mountain"
      />,
    )
    const marks = [...container.querySelectorAll('mark')].map((mark) => mark.textContent)
    expect(marks).toEqual(['Mountain', 'Stevens'])
  })

  it('marks nothing without a search', () => {
    const { container } = render(<CoursePreviewSmallRow doc={baseCourse} />)
    expect(container.querySelector('mark')).toBeNull()
    expect(screen.getByRole('heading', { name: 'AIARE Recreational Level 1' })).toBeInTheDocument()
  })
})
