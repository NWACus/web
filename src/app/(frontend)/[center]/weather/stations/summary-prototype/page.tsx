// PROTOTYPE route: /weather/stations/summary-prototype. Throwaway; not linked from anywhere.
// See src/components/WeatherStations/summaryPrototype/README.md.
import { Breadcrumbs } from '@/components/Breadcrumbs/Breadcrumbs'
import { loadSummary } from '@/components/WeatherStations/summaryPrototype/loadSummary'
import { SummaryPrototype } from '@/components/WeatherStations/summaryPrototype/SummaryPrototype.client'
import type { TrackerData } from '@/components/WeatherStations/summaryPrototype/tracker'
import { loadTracker } from '@/components/WeatherStations/summaryPrototype/tracker'
import {
  defaultTracked,
  inNetwork,
  MAX_TRACKED,
  parseRange,
  parseView,
} from '@/components/WeatherStations/summaryPrototype/tracking'
import { parseStationKey } from '@/services/snowobs/stationKey'
import {
  AVALANCHE_CENTERS,
  isValidTenantSlug,
  VALID_TENANT_SLUGS,
} from '@/utilities/tenancy/avalancheCenters'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

type Args = {
  params: Promise<{ center: string }>
  searchParams: Promise<{
    variant?: string
    date?: string
    window?: string
    network?: string
    as?: string
    view?: string
    track?: string
    range?: string
    obs?: string
  }>
}

export const metadata: Metadata = {
  title: '24-Hour Weather Station Summary (prototype)',
  robots: { index: false, follow: false },
}

export default async function Page({ params, searchParams }: Args) {
  const { center } = await params
  const query = await searchParams
  if (!isValidTenantSlug(center)) notFound()

  // `?as=` borrows another center's data so every center can be judged from one local tenant.
  const dataCenter = query.as && isValidTenantSlug(query.as) ? query.as : center
  const result = await loadSummary(dataCenter, query.window === 'now' ? 'now' : '5am', query.date)

  const variant = query.variant ?? 'A'
  const view = parseView(query.view)
  let tracked: string[] = []
  let tracker: TrackerData | null = null
  if (result.status === 'ready') {
    // Absent means the defaults; present but empty means the reader cleared them.
    const known = new Set([...result.stations, ...result.silent].map((s) => s.key))
    tracked =
      query.track === undefined
        ? defaultTracked(inNetwork(result, query.network))
        : query.track
            .split(',')
            .filter((key) => known.has(key))
            .slice(0, MAX_TRACKED)
    if (variant === 'A' && view !== 'sheet') {
      tracker = await loadTracker(
        dataCenter,
        query.date,
        tracked.flatMap((key) => parseStationKey(key) ?? []),
        result.units,
        result.waterToSnowUnit,
      ).catch(() => null)
    }
  }

  return (
    <>
      <Breadcrumbs
        center={center}
        path="/weather/stations/summary-prototype"
        title="24-Hour Summary (prototype)"
      />
      <SummaryPrototype
        result={result}
        routeCenter={center}
        centers={VALID_TENANT_SLUGS.map((slug) => ({ slug, name: AVALANCHE_CENTERS[slug].name }))}
        variant={variant}
        network={query.network}
        view={view}
        tracked={tracked}
        tracker={tracker}
        range={parseRange(query.range)}
        observation={query.obs ?? null}
      />
    </>
  )
}
