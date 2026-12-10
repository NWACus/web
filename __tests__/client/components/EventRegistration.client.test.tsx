import { EventRegistration } from '@/components/EventRegistration'
import { RenderedAtProvider } from '@/providers/RenderedAtProvider'
import { useEventTiming } from '@/utilities/useEventTiming'
import '@testing-library/jest-dom'
import { act, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'

const START = '2026-12-10T02:00:00.000Z'
const DEADLINE = '2026-12-08T02:00:00.000Z'
const at = (iso: string) => new Date(iso).getTime()

const BEFORE_DEADLINE = at('2026-12-07T12:00:00.000Z')
const AFTER_DEADLINE = at('2026-12-09T12:00:00.000Z')
const AFTER_START = at('2026-12-10T12:00:00.000Z')

const builtAt = (renderedAt: number, children: ReactNode) => (
  <RenderedAtProvider renderedAt={renderedAt}>{children}</RenderedAtProvider>
)

const registration = (registrationDeadline: string | null = DEADLINE) => (
  <EventRegistration
    registrationUrl="https://example.com/register"
    startDate={START}
    registrationDeadline={registrationDeadline}
  />
)

const readAt = (now: number) => jest.spyOn(Date, 'now').mockReturnValue(now)

afterEach(() => jest.restoreAllMocks())

describe('EventRegistration', () => {
  it('links to registration while it is open', () => {
    readAt(BEFORE_DEADLINE)
    render(builtAt(BEFORE_DEADLINE, registration()))

    expect(screen.getByRole('link', { name: /Register for Event/ })).toHaveAttribute(
      'href',
      'https://example.com/register',
    )
  })

  it('renders on the server as of the time the page was built', () => {
    readAt(AFTER_START)

    expect(renderToString(builtAt(BEFORE_DEADLINE, registration()))).toContain('Register for Event')
    expect(renderToString(builtAt(AFTER_START, registration()))).toContain('This event has passed')
  })

  it('closes registration in the browser on a page built before the deadline', () => {
    readAt(AFTER_DEADLINE)
    render(builtAt(BEFORE_DEADLINE, registration()))

    expect(screen.getByText('Registration is closed')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('says the event has passed on a page built before it started', () => {
    readAt(AFTER_START)
    render(builtAt(BEFORE_DEADLINE, registration(null)))

    expect(screen.getByText('This event has passed')).toBeInTheDocument()
  })

  it('hydrates day-old HTML without a mismatch, then corrects it', async () => {
    const tree = builtAt(BEFORE_DEADLINE, registration())
    const container = document.createElement('div')
    container.innerHTML = renderToString(tree)
    expect(container).toHaveTextContent('Register for Event')

    readAt(AFTER_START)
    const onRecoverableError = jest.fn()
    await act(async () => {
      hydrateRoot(container, tree, { onRecoverableError })
    })

    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(container).toHaveTextContent('This event has passed')
  })
})

describe('useEventTiming outside the provider', () => {
  const Badge = () => (useEventTiming({ startDate: START }).isPastEvent ? <p>Past Event</p> : null)

  it('treats nothing as passed until mounted', () => {
    readAt(AFTER_START)

    expect(renderToString(<Badge />)).not.toContain('Past Event')
  })

  it("uses the reader's clock once mounted", () => {
    readAt(AFTER_START)
    render(<Badge />)

    expect(screen.getByText('Past Event')).toBeInTheDocument()
  })
})
