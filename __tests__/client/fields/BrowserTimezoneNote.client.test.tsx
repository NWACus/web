import { BrowserTimezoneNote } from '@/fields/startAndEndDateField/components/BrowserTimezoneNote'
import { US_TIMEZONES } from '@/utilities/timezones'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'

const mockUseField = jest.fn()
const mockGetBrowserTimezone = jest.fn()

jest.mock('@payloadcms/ui', () => ({
  useField: (...args: unknown[]) => mockUseField(...args),
}))

// next/jest rewrites `@/` only in import statements, so the mock needs the relative path.
jest.mock('../../../src/utilities/getBrowserTimezone', () => ({
  getBrowserTimezone: () => mockGetBrowserTimezone(),
}))

function stub({
  browser,
  startDate,
  startDateTz,
}: {
  browser: string
  startDate?: string
  startDateTz?: string
}) {
  mockGetBrowserTimezone.mockReturnValue(browser)
  mockUseField.mockImplementation(({ path }: { path: string }) => ({
    value: path === 'startDate' ? startDate : path === 'startDate_tz' ? startDateTz : undefined,
  }))
}

describe('BrowserTimezoneNote', () => {
  beforeEach(() => {
    mockUseField.mockReset()
    mockGetBrowserTimezone.mockReset()
  })

  it("names the browser's timezone when it differs from the start date's", () => {
    stub({ browser: US_TIMEZONES.MOUNTAIN, startDateTz: US_TIMEZONES.PACIFIC })

    render(<BrowserTimezoneNote path="startDate" />)

    expect(mockUseField).toHaveBeenCalledWith({ path: 'startDate_tz' })
    expect(screen.getByRole('status')).toHaveTextContent('Your browser is in Mountain Time (MT).')
  })

  it('renders nothing when the timezones match', () => {
    stub({ browser: US_TIMEZONES.PACIFIC, startDateTz: US_TIMEZONES.PACIFIC })

    const { container } = render(<BrowserTimezoneNote path="startDate" />)

    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing before a timezone is set', () => {
    stub({ browser: US_TIMEZONES.MOUNTAIN })

    const { container } = render(<BrowserTimezoneNote path="startDate" />)

    expect(container).toBeEmptyDOMElement()
  })

  it('stays quiet when the browser zone is another name for the same offset', () => {
    stub({ browser: 'America/Boise', startDateTz: US_TIMEZONES.MOUNTAIN })

    const { container } = render(<BrowserTimezoneNote path="startDate" />)

    expect(container).toBeEmptyDOMElement()
  })

  it('notes an Arizona browser on a summer Mountain event but not a winter one', () => {
    stub({
      browser: US_TIMEZONES.ARIZONA,
      startDate: '2026-07-15T12:00:00.000Z',
      startDateTz: US_TIMEZONES.MOUNTAIN,
    })
    const summer = render(<BrowserTimezoneNote path="startDate" />)
    expect(screen.getByRole('status')).toBeInTheDocument()
    summer.unmount()

    stub({
      browser: US_TIMEZONES.ARIZONA,
      startDate: '2026-01-15T12:00:00.000Z',
      startDateTz: US_TIMEZONES.MOUNTAIN,
    })
    const { container } = render(<BrowserTimezoneNote path="startDate" />)
    expect(container).toBeEmptyDOMElement()
  })
})
