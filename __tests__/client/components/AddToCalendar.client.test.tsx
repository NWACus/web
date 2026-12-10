import '@testing-library/jest-dom'
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'

const mockCapture = jest.fn()
jest.mock('../../../src/utilities/useAnalytics', () => ({
  useAnalytics: () => ({ capture: mockCapture }),
}))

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
import { EventPreviewSmallRow } from '@/components/EventPreviewSmallRow'
import type { Course, Event } from '@/payload-types'
import { RenderedAtProvider } from '@/providers/RenderedAtProvider'

// jsdom has no PointerEvent, so fireEvent.pointerDown would drop pointerType
class TestPointerEvent extends MouseEvent {
  readonly pointerType: string
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init)
    this.pointerType = init.pointerType ?? ''
  }
}
Object.assign(window, { PointerEvent: TestPointerEvent })

const DAY_MS = 24 * 60 * 60 * 1000
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString()

const upcomingEvent: Event = {
  id: 42,
  title: 'Avy Talk',
  slug: 'avy-talk',
  startDate: daysFromNow(30),
  startDate_tz: 'America/Los_Angeles',
  endDate_tz: 'America/Los_Angeles',
  type: 'event',
  tenant: 1,
  updatedAt: '',
  createdAt: '',
}

const upcomingCourse: Course = {
  id: 7,
  title: 'AIARE Recreational Level 1',
  startDate: daysFromNow(30),
  startDate_tz: 'America/Los_Angeles',
  endDate: daysFromNow(32),
  endDate_tz: 'America/Los_Angeles',
  registrationDeadline_tz: 'America/Los_Angeles',
  courseUrl: 'https://provider.example/rec1',
  location: { placeName: 'Mountain Education Center', state: 'WA' },
  courseType: 'rec-1',
  provider: 1,
  updatedAt: '',
  createdAt: '',
}

// `hidden`: the open (modal) menu marks everything outside it aria-hidden, the trigger included
const trigger = () => screen.getByRole('button', { name: /^Add to calendar/, hidden: true })

// Radix sets aria-expanded on the trigger, so it tracks whether the menu is open
const openWithMouse = () =>
  act(() => {
    fireEvent.pointerDown(trigger(), { button: 0, ctrlKey: false, pointerType: 'mouse' })
  })

beforeEach(() => mockCapture.mockClear())

describe('AddToCalendar in an event row', () => {
  it('keeps the trigger outside the title link, and names the event', () => {
    render(<EventPreviewSmallRow doc={upcomingEvent} />)

    const titleLink = screen.getByRole('link', { name: 'Avy Talk' })
    expect(titleLink).toHaveAttribute('href', '/events/avy-talk')
    expect(titleLink).not.toContainElement(trigger())
    expect(trigger()).toHaveAccessibleName('Add to calendar: Avy Talk')
  })

  it('is hidden once the event has started', () => {
    render(<EventPreviewSmallRow doc={{ ...upcomingEvent, startDate: daysFromNow(-1) }} />)

    expect(screen.queryByRole('button', { name: /^Add to calendar/ })).not.toBeInTheDocument()
    expect(screen.getByText('Past Event')).toBeInTheDocument()
  })

  it('opens on mouse press and links to the event .ics file', () => {
    render(<EventPreviewSmallRow doc={upcomingEvent} />)
    openWithMouse()

    expect(trigger()).toHaveAttribute('aria-expanded', 'true')
    const ics = screen.getByRole('menuitem', { name: 'Apple, Outlook & others' })
    expect(ics).toHaveAttribute('href', '/events/avy-talk/event.ics')
    expect(ics).not.toHaveAttribute('target')
  })

  it('does not open when a touch starts on it, only when the touch ends as a tap', () => {
    render(<EventPreviewSmallRow doc={upcomingEvent} />)

    // A finger that goes on to scroll fires pointerdown and never a click
    act(() => {
      fireEvent.pointerDown(trigger(), { button: 0, ctrlKey: false, pointerType: 'touch' })
    })
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')

    act(() => {
      fireEvent.click(trigger())
    })
    expect(trigger()).toHaveAttribute('aria-expanded', 'true')
  })

  it('reports which calendar was picked', () => {
    render(<EventPreviewSmallRow doc={upcomingEvent} />)
    openWithMouse()

    const google = screen.getByRole('menuitem', { name: 'Google Calendar' })
    expect(google.getAttribute('href')).toMatch(
      /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/,
    )
    act(() => {
      fireEvent.click(google)
    })
    expect(mockCapture).toHaveBeenCalledWith('add_to_calendar', {
      calendar: 'google',
      kind: 'event',
      placement: 'row',
    })
  })
})

describe('AddToCalendar in a course row', () => {
  it('opens the .ics file in a new tab to escape the embed iframe', () => {
    render(<CoursePreviewSmallRow doc={upcomingCourse} />)

    const titleLink = screen.getByRole('link', { name: 'AIARE Recreational Level 1' })
    expect(titleLink).not.toContainElement(trigger())

    openWithMouse()
    const ics = screen.getByRole('menuitem', { name: 'Apple, Outlook & others' })
    expect(ics).toHaveAttribute('href', '/api/courses/7/course.ics')
    expect(ics).toHaveAttribute('target', '_blank')
  })

  it('is hidden once the course has ended', () => {
    render(
      <CoursePreviewSmallRow
        doc={{ ...upcomingCourse, startDate: daysFromNow(-3), endDate: daysFromNow(-1) }}
      />,
    )

    expect(screen.queryByRole('button', { name: /^Add to calendar/ })).not.toBeInTheDocument()
  })
})

describe("AddToCalendar on a cached page, by the reader's clock", () => {
  const triggerName = /Add to calendar/

  // Server-renders `tree`, then hydrates it with Date.now() at `readerNow`
  const serveThenHydrate = async (tree: ReactElement, readerNow: number) => {
    const container = document.createElement('div')
    container.innerHTML = renderToString(tree)
    const serverHtml = container.innerHTML

    jest.spyOn(Date, 'now').mockReturnValue(readerNow)
    const onRecoverableError = jest.fn()
    await act(async () => {
      hydrateRoot(container, tree, { onRecoverableError })
    })
    return { container, serverHtml, onRecoverableError }
  }

  afterEach(() => jest.restoreAllMocks())

  it('drops the menu from an event row built before the event started', async () => {
    const startDate = daysFromNow(1)
    const builtAt = Date.now()
    const tree = (
      <RenderedAtProvider renderedAt={builtAt}>
        <EventPreviewSmallRow doc={{ ...upcomingEvent, startDate }} />
      </RenderedAtProvider>
    )

    const { container, serverHtml, onRecoverableError } = await serveThenHydrate(
      tree,
      builtAt + 2 * DAY_MS,
    )

    expect(serverHtml).toMatch(triggerName)
    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(container.textContent).not.toMatch(triggerName)
    expect(container).toHaveTextContent('Past Event')
  })

  it('hydrates a course row that ended since the server rendered it without a mismatch', async () => {
    const endDate = daysFromNow(1)
    const tree = (
      <CoursePreviewSmallRow doc={{ ...upcomingCourse, startDate: daysFromNow(-1), endDate }} />
    )

    const { container, serverHtml, onRecoverableError } = await serveThenHydrate(
      tree,
      Date.now() + 2 * DAY_MS,
    )

    expect(serverHtml).toMatch(triggerName)
    expect(serverHtml).not.toMatch('Past Course')
    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(container.textContent).not.toMatch(triggerName)
    expect(container).toHaveTextContent('Past Course')
  })
})
