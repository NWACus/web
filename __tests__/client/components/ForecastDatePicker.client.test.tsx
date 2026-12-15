const mockPush = jest.fn()
jest.mock('nextjs-toploader/app', () => ({ useRouter: () => ({ push: mockPush }) }))

import { ForecastDatePicker } from '@/components/forecast/ForecastDatePicker.client'
import type { ForecastArchiveDate } from '@/components/forecast/datePickerNavigation'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'

const BASE = '/forecasts/avalanche/west-slopes-north'
const CURRENT = '2026-02-09'

const DATES: ForecastArchiveDate[] = [
  {
    date: '2026-02-05',
    dangerRating: 2,
    dangerLevelText: 'moderate',
    danger: { upper: 2, middle: 2, lower: 1 },
  },
  { date: CURRENT, dangerRating: 0, dangerLevelText: 'no rating', danger: null },
]

// Only Date is faked, so the notice's timer and waitFor still run on the real clock.
beforeEach(() => {
  jest.useFakeTimers({
    now: new Date('2026-02-15T12:00:00'),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
    ],
  })
})

afterEach(() => {
  jest.useRealTimers()
})

function renderPicker(props: Partial<ComponentProps<typeof ForecastDatePicker>> = {}) {
  return render(
    <ForecastDatePicker
      center="nwac"
      zoneSlug="west-slopes-north"
      zoneName="West Slopes North"
      basePath={BASE}
      selectedDate={null}
      currentDate={CURRENT}
      initialDates={DATES}
      initialRange={{ from: '2026-01-01', to: '2026-02-28' }}
      calendarStart="2025-09-01"
      showZoneName
      timeZone="America/Los_Angeles"
      latest="2026-02-16"
      {...props}
    />,
  )
}

function openCalendar(label: string) {
  fireEvent.click(screen.getByRole('button', { name: label }))
}

describe('ForecastDatePicker', () => {
  it('labels the button with the live product’s date, with the widget’s hint', () => {
    renderPicker()

    const trigger = screen.getByRole('button', { name: 'Feb 9, 2026' })
    expect(trigger).toHaveAttribute('title', 'Choose a date')
  })

  it('names the zone only when asked to', () => {
    const { unmount } = renderPicker()
    openCalendar('Feb 9, 2026')
    expect(screen.getByText('West Slopes North')).toBeInTheDocument()
    unmount()

    renderPicker({ showZoneName: false })
    openCalendar('Feb 9, 2026')
    expect(screen.queryByText('West Slopes North')).toBeNull()
  })

  it('answers a day with no product with a brief, announced notice', async () => {
    renderPicker()
    openCalendar('Feb 9, 2026')

    fireEvent.click(screen.getByRole('button', { name: 'Fri Feb 06 2026' }))

    const notice = screen.getByText('Nothing found for the selected date and forecast zone')
    const status = notice.closest('[role="status"]')
    expect(status).not.toBeNull()
    await waitFor(() => expect(status).toHaveTextContent(''), { timeout: 3000 })
  })

  it('describes a rated day by its danger and draws its elevation triangle', () => {
    renderPicker()
    openCalendar('Feb 9, 2026')

    const day = screen.getByRole('link', { name: 'Thu Feb 05 2026' })
    expect(day).toHaveAccessibleDescription('moderate')

    const preview = document.getElementById(day.getAttribute('aria-describedby') ?? '')
    expect(preview).toHaveAttribute('role', 'tooltip')
    expect(preview?.querySelector('svg')).not.toBeNull()
  })

  it('previews a day rated 0 or below as having no danger rating', () => {
    renderPicker()
    openCalendar('Feb 9, 2026')

    const day = screen.getByRole('link', { name: 'Mon Feb 09 2026' })
    expect(day).toHaveAccessibleDescription('No Danger Rating')
  })

  it('keeps a retired zone’s days, newest included, on dated addresses', () => {
    // A retired zone's dated page has no live product, so nothing links to its (missing) live page.
    renderPicker({ selectedDate: '2026-02-05', currentDate: null })
    openCalendar('Feb 5, 2026')

    expect(screen.getByRole('link', { name: 'Mon Feb 09 2026' })).toHaveAttribute(
      'href',
      `${BASE}/2026-02-09`,
    )
    expect(screen.getByRole('link', { name: 'Newer forecast' })).toHaveAttribute(
      'href',
      `${BASE}/2026-02-09`,
    )
    expect(screen.queryByRole('link', { name: 'Current forecast' })).toBeNull()
  })

  it('leaves a future day inert', () => {
    renderPicker()
    openCalendar('Feb 9, 2026')

    const calendar = screen.getByRole('grid')
    expect(within(calendar).queryByRole('button', { name: 'Fri Feb 20 2026' })).toBeNull()
    expect(within(calendar).queryByRole('link', { name: 'Fri Feb 20 2026' })).toBeNull()
  })

  it('decides which days are still to come by the center’s calendar, not the viewer’s', () => {
    // 9:30 PM Feb 15 in Honolulu, 2:30 AM Feb 16 in New York.
    jest.setSystemTime(new Date('2026-02-16T07:30:00Z'))
    const feb16 = { name: 'Mon Feb 16 2026' }

    const { unmount } = renderPicker({ timeZone: 'Pacific/Honolulu' })
    openCalendar('Feb 9, 2026')
    expect(within(screen.getByRole('grid')).queryByRole('button', feb16)).toBeNull()
    unmount()

    renderPicker({ timeZone: 'America/New_York' })
    openCalendar('Feb 9, 2026')
    expect(within(screen.getByRole('grid')).getByRole('button', feb16)).toBeInTheDocument()
  })

  it('opens on the center’s current month when no date is shown', () => {
    // 8 PM Feb 28 in Seattle: the center's tomorrow is already in March.
    jest.setSystemTime(new Date('2026-03-01T04:00:00Z'))
    renderPicker({ currentDate: null })
    openCalendar('Current forecast')

    expect(screen.getByRole('grid', { name: 'February 2026' })).toBeInTheDocument()
  })

  it('hydrates a page rendered before a month turned over, then looks past the new month', async () => {
    // Rendered Feb 27, when tomorrow was still in February; hydrated after March began.
    const picker = (
      <ForecastDatePicker
        center="nwac"
        zoneSlug="west-slopes-north"
        zoneName="West Slopes North"
        basePath={BASE}
        selectedDate="2026-01-15"
        currentDate={null}
        initialDates={[{ ...DATES[0], date: '2026-01-15' }]}
        initialRange={{ from: '2025-12-01', to: '2026-02-28' }}
        calendarStart="2025-09-01"
        showZoneName
        timeZone="America/Los_Angeles"
        latest="2026-02-28"
      />
    )
    const container = document.createElement('div')
    container.innerHTML = renderToString(picker)
    document.body.appendChild(container)
    expect(within(container).getByRole('button', { name: 'Newer forecast' })).toBeDisabled()

    jest.setSystemTime(new Date('2026-03-01T20:00:00Z'))
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
    const recoverableErrors: unknown[] = []
    await act(async () => {
      hydrateRoot(container, picker, {
        onRecoverableError: (error) => recoverableErrors.push(error),
      })
    })

    expect(recoverableErrors).toEqual([])
    expect(consoleError).not.toHaveBeenCalled()
    expect(within(container).getByRole('button', { name: 'Newer forecast' })).toBeEnabled()
    consoleError.mockRestore()
    container.remove()
  })

  it('steps older across the loaded window by asking the server', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ date: '2025-04-21' }),
    })
    renderPicker({ selectedDate: '2026-02-05' })

    // 2026-02-05 is the oldest loaded date, but months remain back to the calendar start.
    fireEvent.click(screen.getByRole('button', { name: 'Older forecast' }))

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith(`${BASE}/2025-04-21`))
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/nwac/forecast-archive/adjacent?zone=west-slopes-north&date=2026-02-05&dir=older',
    )
  })

  it('says so, and disables the arrow, when there is no older forecast', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ date: null }) })
    renderPicker({ selectedDate: '2026-02-05' })

    fireEvent.click(screen.getByRole('button', { name: 'Older forecast' }))

    expect(await screen.findByText('No older forecast for this zone.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Older forecast' })).toBeDisabled()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('keeps the arrow for another try when the lookup fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false })
    renderPicker({ selectedDate: '2026-02-05' })

    fireEvent.click(screen.getByRole('button', { name: 'Older forecast' }))

    expect(
      await screen.findByText("Couldn't find the older forecast. Try again."),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Older forecast' })).toBeEnabled()
  })

  it('does not page back past the calendar start', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ dates: [] }) })
    renderPicker({ calendarStart: '2025-12-01' })
    openCalendar('Feb 9, 2026')

    fireEvent.click(screen.getByRole('button', { name: /previous month/i }))
    fireEvent.click(screen.getByRole('button', { name: /previous month/i }))

    await waitFor(() => expect(screen.getByText('December 2025')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: /previous month/i })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })
})
