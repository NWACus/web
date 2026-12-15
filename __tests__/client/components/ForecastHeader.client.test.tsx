import { ForecastHeader } from '@/components/forecast/ForecastHeader'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'

jest.mock('../../../src/utilities/getBrowserTimezone', () => ({
  getBrowserTimezone: jest.fn(),
}))

const { getBrowserTimezone } = jest.requireMock('../../../src/utilities/getBrowserTimezone')

const DENVER = 'America/Denver'

beforeEach(() => getBrowserTimezone.mockReturnValue(DENVER))

describe('ForecastHeader', () => {
  it('lists issued, expires and author in the widget order and date format, in the center’s zone', () => {
    render(
      <ForecastHeader
        forecast={{
          published_time: '2026-04-05T12:19:00Z',
          expires_time: '2026-04-06T10:00:00Z',
          author: 'Test Forecaster A',
        }}
        timezone={DENVER}
      />,
    )

    const terms = screen.getAllByRole('term').map((el) => el.textContent)
    expect(terms).toEqual(['Issued', 'Expires', 'Author'])
    expect(screen.getByText('Sunday, April 5, 2026 - 6:19 AM MDT')).toBeInTheDocument()
    expect(screen.getByText('Monday, April 6, 2026 - 4:00 AM MDT')).toBeInTheDocument()
    expect(screen.getByText('Test Forecaster A')).toBeInTheDocument()
    expect(screen.queryByText(/your time/)).not.toBeInTheDocument()
  })

  it('follows each time with the viewer’s own when their zone differs', () => {
    getBrowserTimezone.mockReturnValue('America/Los_Angeles')
    render(
      <ForecastHeader
        forecast={{
          published_time: '2026-04-05T12:19:00Z',
          expires_time: '2026-04-06T10:00:00Z',
          author: 'Test Forecaster A',
        }}
        timezone={DENVER}
      />,
    )

    const [issued, expires] = screen.getAllByRole('definition')
    expect(issued).toHaveTextContent('Sunday, April 5, 2026 - 6:19 AM MDT (your time: 5:19 AM PDT)')
    expect(expires).toHaveTextContent(
      'Monday, April 6, 2026 - 4:00 AM MDT (your time: 3:00 AM PDT)',
    )
  })

  it('omits a field the product does not carry', () => {
    render(
      <ForecastHeader
        forecast={{ published_time: '2026-04-05T12:19:00Z', expires_time: null, author: '' }}
        timezone={DENVER}
      />,
    )

    expect(screen.getAllByRole('term').map((el) => el.textContent)).toEqual(['Issued'])
  })
})
