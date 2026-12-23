import { NACWidget } from '@/components/NACWidget'
import { NACWidgetsConfigProvider } from '@/providers/NACWidgetsConfigProvider'
import '@testing-library/jest-dom'
import { fireEvent, render, waitFor } from '@testing-library/react'
import posthog from 'posthog-js'

const mockPreloadModule = jest.fn()
const mockPreload = jest.fn()
const mockPreconnect = jest.fn()

jest.mock('react-dom', () => {
  const actual = jest.requireActual('react-dom')
  return {
    ...actual,
    preloadModule: (...args: unknown[]) => mockPreloadModule(...args),
    preload: (...args: unknown[]) => mockPreload(...args),
    preconnect: (...args: unknown[]) => mockPreconnect(...args),
  }
})

// Stand-in for the posthog-js singleton; the test only checks the same object is handed over.
jest.mock('posthog-js', () => ({
  __esModule: true,
  default: { capture: jest.fn() },
}))

const config = { version: '1.0.0', baseUrl: 'https://widgets.example.com', devMode: false }

describe('NACWidget', () => {
  const originalPostHogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY

  afterEach(() => {
    delete window.mapWidgetData
    delete window.forecastWidgetData
    delete window.mapWidget
    delete window.forecastWidget
    document.querySelectorAll('script[type="module"]').forEach((el) => el.remove())
    document.querySelectorAll('link[rel="stylesheet"]').forEach((el) => el.remove())
    mockPreloadModule.mockClear()
    mockPreload.mockClear()
    mockPreconnect.mockClear()
    // Assigning undefined to process.env stores the string "undefined", so delete instead.
    if (originalPostHogKey === undefined) {
      delete process.env.NEXT_PUBLIC_POSTHOG_KEY
    } else {
      process.env.NEXT_PUBLIC_POSTHOG_KEY = originalPostHogKey
    }
  })

  it('passes mapHeight through to the danger map widget as mapWidgetData.height', () => {
    render(
      <NACWidgetsConfigProvider config={config}>
        <NACWidget center="nwac" widget="map" mapHeight={500} />
      </NACWidgetsConfigProvider>,
    )

    expect(window.mapWidgetData).toMatchObject({
      centerId: 'NWAC',
      mountId: '#nac-widget-map',
      controlledMount: true,
      height: 500,
    })
  })

  it('does not set a height on widgets other than the danger map', () => {
    render(
      <NACWidgetsConfigProvider config={config}>
        <NACWidget center="nwac" widget="forecast" mapHeight={500} />
      </NACWidgetsConfigProvider>,
    )

    expect(window.forecastWidgetData).toMatchObject({ centerId: 'NWAC' })
    expect(window.forecastWidgetData).not.toHaveProperty('height')
  })

  it('hands the widget a narrow PostHog handle when PostHog is configured', () => {
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test'

    render(
      <NACWidgetsConfigProvider config={config}>
        <NACWidget center="nwac" widget="forecast" />
      </NACWidgetsConfigProvider>,
    )

    const handle = window.forecastWidgetData?.posthog
    expect(handle).toBeDefined()
    expect(handle).not.toHaveProperty('register')

    handle?.capture('forecast_viewed', { zone: 'olympics' })
    expect(posthog.capture).toHaveBeenCalledWith(
      'forecast_viewed',
      { zone: 'olympics', host_source: 'nwacus/web' },
      undefined,
    )
  })

  it('omits the PostHog client when PostHog is not configured', () => {
    delete process.env.NEXT_PUBLIC_POSTHOG_KEY

    render(
      <NACWidgetsConfigProvider config={config}>
        <NACWidget center="nwac" widget="forecast" />
      </NACWidgetsConfigProvider>,
    )

    expect(window.forecastWidgetData).toMatchObject({ centerId: 'NWAC' })
    expect(window.forecastWidgetData).not.toHaveProperty('posthog')
  })

  it('emits modulepreload, stylesheet preload, and API preconnect hints', () => {
    const hintConfig = { ...config, version: 'hint-test' }

    render(
      <NACWidgetsConfigProvider config={hintConfig}>
        <NACWidget center="nwac" widget="forecast" />
      </NACWidgetsConfigProvider>,
    )

    expect(mockPreloadModule).toHaveBeenCalledWith(
      'https://widgets.example.com/hint-test/forecasts.js',
      { as: 'script', crossOrigin: 'anonymous' },
    )
    expect(mockPreload).toHaveBeenCalledWith(
      'https://widgets.example.com/hint-test/forecasts.css',
      { as: 'style' },
    )
    expect(mockPreconnect).toHaveBeenCalledWith('https://api.avalanche.org', {
      crossOrigin: 'anonymous',
    })
  })

  it('appends a stylesheet link even when a preload link for the same CSS already exists', () => {
    const cssConfig = { ...config, version: 'css-test' }
    const cssHref = 'https://widgets.example.com/css-test/forecasts.css'
    const preloadLink = document.createElement('link')
    preloadLink.rel = 'preload'
    preloadLink.as = 'style'
    preloadLink.href = cssHref
    document.head.appendChild(preloadLink)

    render(
      <NACWidgetsConfigProvider config={cssConfig}>
        <NACWidget center="nwac" widget="forecast" />
      </NACWidgetsConfigProvider>,
    )

    expect(
      document.head.querySelectorAll(`link[rel="stylesheet"][href="${cssHref}"]`),
    ).toHaveLength(1)
    preloadLink.remove()
  })

  it('appends a single module script, mounts on load, and deduplicates across remounts', async () => {
    const mountConfig = { ...config, version: 'mount-test' }
    const mount = jest.fn()
    const unmount = jest.fn()
    window.mapWidget = { _mounted: false, mount, unmount }

    const { unmount: unmountFirst } = render(
      <NACWidgetsConfigProvider config={mountConfig}>
        <NACWidget center="nwac" widget="map" mapHeight={500} />
      </NACWidgetsConfigProvider>,
    )

    const scripts = document.querySelectorAll(
      'script[src="https://widgets.example.com/mount-test/danger-map.js"]',
    )
    expect(scripts).toHaveLength(1)
    expect(scripts[0]).toHaveAttribute('type', 'module')
    expect(scripts[0]).toHaveAttribute('crossorigin', 'anonymous')
    expect(mount).not.toHaveBeenCalled()

    fireEvent.load(scripts[0])
    await waitFor(() => expect(mount).toHaveBeenCalledTimes(1))

    // Remounting after load should reuse the cached script state without appending a second tag.
    unmountFirst()
    render(
      <NACWidgetsConfigProvider config={mountConfig}>
        <NACWidget center="nwac" widget="map" mapHeight={500} />
      </NACWidgetsConfigProvider>,
    )

    expect(
      document.querySelectorAll(
        'script[src="https://widgets.example.com/mount-test/danger-map.js"]',
      ),
    ).toHaveLength(1)
    await waitFor(() => expect(mount).toHaveBeenCalledTimes(2))
  })

  it('preconnects to the staging API origin when devMode is enabled', () => {
    const devHintConfig = { ...config, version: 'dev-hint-test', devMode: true }

    render(
      <NACWidgetsConfigProvider config={devHintConfig}>
        <NACWidget center="nwac" widget="forecast" />
      </NACWidgetsConfigProvider>,
    )

    expect(mockPreconnect).toHaveBeenCalledWith('https://staging-api.avalanche.org', {
      crossOrigin: 'anonymous',
    })
  })

  it('resets script readiness when switching widgets while mounted', async () => {
    const switchConfig = { ...config, version: 'switch-widget-test' }
    const mapMount = jest.fn()
    const mapUnmount = jest.fn()
    const forecastMount = jest.fn()
    const forecastUnmount = jest.fn()
    window.mapWidget = { _mounted: false, mount: mapMount, unmount: mapUnmount }
    window.forecastWidget = { _mounted: false, mount: forecastMount, unmount: forecastUnmount }

    const { rerender } = render(
      <NACWidgetsConfigProvider config={switchConfig}>
        <NACWidget center="nwac" widget="map" mapHeight={500} />
      </NACWidgetsConfigProvider>,
    )

    const mapScript = document.querySelector(
      'script[src="https://widgets.example.com/switch-widget-test/danger-map.js"]',
    )
    expect(mapScript).not.toBeNull()
    if (mapScript) fireEvent.load(mapScript)
    await waitFor(() => expect(mapMount).toHaveBeenCalledTimes(1))

    rerender(
      <NACWidgetsConfigProvider config={switchConfig}>
        <NACWidget center="nwac" widget="forecast" />
      </NACWidgetsConfigProvider>,
    )

    expect(forecastMount).not.toHaveBeenCalled()

    const forecastScript = document.querySelector(
      'script[src="https://widgets.example.com/switch-widget-test/forecasts.js"]',
    )
    expect(forecastScript).not.toBeNull()
    if (forecastScript) fireEvent.load(forecastScript)
    await waitFor(() => expect(forecastMount).toHaveBeenCalledTimes(1))
  })
})
