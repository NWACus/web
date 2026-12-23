/**
 * Verifies `<DangerMap>` degrades cleanly when Mapbox GL cannot initialize WebGL, matching
 * `<StationMap>`'s fallback pattern, and keeps the normal map controls when WebGL works.
 */
let shouldThrowWebGL = false
const mapRemove = jest.fn()
const mapInstances: { container: HTMLElement }[] = []

jest.mock('mapbox-gl', () => ({
  __esModule: true,
  default: {
    accessToken: '',
    Map: class {
      container: HTMLElement
      constructor({ container }: { container: HTMLElement }) {
        if (shouldThrowWebGL) {
          throw new Error('Failed to initialize WebGL')
        }
        this.container = container
        mapInstances.push(this)
      }
      dragRotate = { disable: jest.fn() }
      touchPitch = { disable: jest.fn() }
      touchZoomRotate = { disableRotation: jest.fn() }
      addControl = jest.fn()
      getCenter = () => ({ toArray: () => [-121, 47] })
      getCanvas = () => ({ style: { cursor: '' } })
      getStyle = () => ({})
      getSource = () => undefined
      isStyleLoaded = () => false
      once = jest.fn()
      on = jest.fn()
      off = jest.fn()
      fitBounds = jest.fn()
      remove = mapRemove
    },
    NavigationControl: jest.fn(),
    GeolocateControl: jest.fn(),
  },
}))

jest.mock('@mapbox/search-js-web', () => ({
  MapboxSearchBox: class {
    accessToken = ''
    options = {}
    placeholder = ''
    mapboxgl = null
    marker = {}
  },
}))

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}))

import { DangerMap } from '@/components/dangerMap/DangerMap.client'
import type { ZoneCollection } from '@/components/dangerMap/useDangerMap'
import { decorateZoneFeatures } from '@/services/nac/dangerMap/dangerMapZones'
import type { ZoneFeature } from '@/services/nac/model/mapLayer'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'

const sampleFeature: ZoneFeature = {
  type: 'Feature',
  id: 1647,
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [-121.5, 47.2],
        [-121.4, 47.2],
        [-121.4, 47.3],
        [-121.5, 47.2],
      ],
    ],
  },
  properties: {
    name: 'West Slopes Central',
    center: 'Northwest Avalanche Center',
    center_link: 'https://www.nwac.us/',
    timezone: 'America/Los_Angeles',
    center_id: 'NWAC',
    state: 'WA',
    off_season: false,
    travel_advice: 'Careful snowpack evaluation is essential.',
    danger: 'considerable',
    danger_level: 3,
    color: '#f7941e',
    stroke: '#104efb',
    font_color: '#ffffff',
    link: 'https://nwac.us/avalanche-forecast/#/west-slopes-central',
    start_date: '2026-01-14T01:30:00',
    end_date: '2026-01-15T01:30:00',
    warning: { product: null },
  },
}

const sampleZones: ZoneCollection = {
  type: 'FeatureCollection',
  features: decorateZoneFeatures([sampleFeature]),
}

describe('DangerMap', () => {
  const originalToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
  const originalFetch = global.fetch

  beforeEach(() => {
    shouldThrowWebGL = false
    mapRemove.mockClear()
    mapInstances.length = 0
    process.env.NEXT_PUBLIC_MAPBOX_TOKEN = 'test-token'
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => sampleZones,
    })
  })

  afterEach(() => {
    if (originalToken === undefined) delete process.env.NEXT_PUBLIC_MAPBOX_TOKEN
    else process.env.NEXT_PUBLIC_MAPBOX_TOKEN = originalToken
    global.fetch = originalFetch
  })

  it('shows an alert and visible zone links when WebGL fails to initialize', async () => {
    shouldThrowWebGL = true

    const { container } = render(
      <DangerMap centerSlug="nwac" centerId="NWAC" settings={{ allCenters: false }} />,
    )

    expect(
      await screen.findByText(
        "This browser can't display the map. Forecast zones are listed below.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeInTheDocument()

    const zoneLink = screen.getByRole('link', { name: 'West Slopes Central' })
    expect(zoneLink).toHaveAttribute('href', '/forecasts/avalanche/west-slopes-central')
    expect(zoneLink.closest('.sr-only')).toBeNull()
    expect(
      screen.getByRole('heading', { name: 'Avalanche danger by forecast zone' }).parentElement,
    ).not.toHaveClass('focus-within:max-h-64')

    expect(screen.queryByRole('button', { name: 'Re-center the map' })).not.toBeInTheDocument()
    expect(container.firstElementChild?.firstElementChild?.children).toHaveLength(0)
  })

  it('reports unavailable data instead of promising a zone list when WebGL fails and fetch fails', async () => {
    shouldThrowWebGL = true
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500 })

    render(<DangerMap centerSlug="nwac" centerId="NWAC" settings={{ allCenters: false }} />)

    expect(
      await screen.findByText('Avalanche danger is unavailable right now.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(
      screen.queryByText("This browser can't display the map. Forecast zones are listed below."),
    ).not.toBeInTheDocument()
  })

  it('renders map controls and keeps the zone list screen-reader-only when WebGL works', async () => {
    render(<DangerMap centerSlug="nwac" centerId="NWAC" settings={{ allCenters: false }} />)

    expect(await screen.findByRole('link', { name: 'West Slopes Central' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Re-center the map' })).toBeInTheDocument()
    expect(
      screen.queryByText("This browser can't display the map. Forecast zones are listed below."),
    ).not.toBeInTheDocument()

    const zoneLink = screen.getByRole('link', { name: 'West Slopes Central' })
    const srOnlyContainer = zoneLink.closest('.sr-only')
    expect(srOnlyContainer).not.toBeNull()
    expect(srOnlyContainer).toHaveClass('focus-within:max-h-64')
    expect(mapInstances).toHaveLength(1)
  })
})
