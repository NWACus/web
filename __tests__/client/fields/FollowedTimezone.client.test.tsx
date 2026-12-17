import { FollowedTimezone } from '@/fields/startAndEndDateField/components/FollowedTimezone'
import { US_TIMEZONES } from '@/utilities/timezones'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'

const mockUseField = jest.fn()

jest.mock('@payloadcms/ui', () => ({
  LinkIcon: () => <svg data-testid="link-icon" />,
  useField: (...args: unknown[]) => mockUseField(...args),
}))

describe('FollowedTimezone', () => {
  beforeEach(() => {
    mockUseField.mockReset()
  })

  it("shows the label of the date's timezone", () => {
    mockUseField.mockReturnValue({ value: US_TIMEZONES.PACIFIC })

    render(<FollowedTimezone path="endDate" />)

    expect(mockUseField).toHaveBeenCalledWith({ path: 'endDate_tz' })
    expect(screen.getByText('Pacific Time (PT)')).toBeInTheDocument()
    expect(screen.getByTitle('Linked to the Start Date timezone')).toContainElement(
      screen.getByTestId('link-icon'),
    )
  })

  it('renders nothing before a timezone is set', () => {
    mockUseField.mockReturnValue({ value: undefined })

    const { container } = render(<FollowedTimezone path="publishedAt" />)

    expect(container).toBeEmptyDOMElement()
  })
})
