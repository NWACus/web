import { EventPreview } from '@/components/EventPreview'
import type { Event } from '@/payload-types'
import { RenderedAtProvider } from '@/providers/RenderedAtProvider'
import '@testing-library/jest-dom'
import { act, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'

const at = (iso: string) => new Date(iso).getTime()
const BEFORE_DEADLINE = at('2026-12-07T12:00:00.000Z')
const AFTER_DEADLINE = at('2026-12-09T12:00:00.000Z')
const AFTER_START = at('2026-12-10T12:00:00.000Z')

const event: Event = {
  id: 1,
  tenant: 1,
  title: 'Avalanche Awareness',
  slug: 'avalanche-awareness',
  startDate: '2026-12-10T02:00:00.000Z',
  startDate_tz: 'America/Los_Angeles',
  endDate_tz: 'America/Los_Angeles',
  type: 'awareness',
  registrationDeadline: '2026-12-08T02:00:00.000Z',
  registrationUrl: 'https://example.com/register',
  updatedAt: '2026-12-01T00:00:00.000Z',
  createdAt: '2026-12-01T00:00:00.000Z',
}

const builtAt = (renderedAt: number) => (
  <RenderedAtProvider renderedAt={renderedAt}>
    <EventPreview event={event} />
  </RenderedAtProvider>
)

const readAt = (now: number) => jest.spyOn(Date, 'now').mockReturnValue(now)

afterEach(() => jest.restoreAllMocks())

describe('EventPreview', () => {
  it('links to registration while it is open', () => {
    readAt(BEFORE_DEADLINE)
    render(builtAt(BEFORE_DEADLINE))

    expect(screen.getByRole('link', { name: /Register/ })).toHaveAttribute(
      'href',
      'https://example.com/register',
    )
    expect(screen.queryByText('Past Event')).not.toBeInTheDocument()
  })

  it('closes registration in the browser on a page built before the deadline', () => {
    readAt(AFTER_DEADLINE)
    render(builtAt(BEFORE_DEADLINE))

    expect(screen.getByRole('button', { name: /Registration Closed/ })).toBeDisabled()
    expect(screen.queryByText('Past Event')).not.toBeInTheDocument()
  })

  it('hydrates day-old HTML without a mismatch, then marks the event past', async () => {
    const tree = builtAt(BEFORE_DEADLINE)
    const container = document.createElement('div')
    container.innerHTML = renderToString(tree)
    expect(container).not.toHaveTextContent('Past Event')

    readAt(AFTER_START)
    const onRecoverableError = jest.fn()
    await act(async () => {
      hydrateRoot(container, tree, { onRecoverableError })
    })

    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(container).toHaveTextContent('Past Event')
    expect(container).toHaveTextContent('Registration Closed')
  })
})
