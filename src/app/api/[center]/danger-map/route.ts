// False positive: fallow reads `(payload)/api/[...slug]` and `api/[center]` as one dynamic path
// and predicts a runtime crash. Route groups keep the two trees separate — verified against a
// production build, where these routes answer and the Payload catch-all still resolves. The
// sibling freshness routes, in production since #1129, trip the same check.
// fallow-ignore-file dynamic-segment-name-conflicts
import { decorateZoneFeatures } from '@/services/nac/dangerMap/dangerMapZones'
import {
  getPlatformsByCenterId,
  infoExchangeCenterIds,
} from '@/services/nac/dangerMap/infoExchangeCenters'
import { getZoneMapLayer } from '@/services/nac/dangerMap/mapLayer'
import { NO_STORE, productDisabledResponse, unknownCenterResponse } from '@/utilities/apiResponses'
import { getNativeProductFlag } from '@/utilities/getNativeProductFlag'
import { isValidTenantSlug } from '@/utilities/tenancy/avalancheCenters'
import { NextRequest, NextResponse } from 'next/server'

// Reads query params, so it must not be cached at the route level — the upstream fetch is where
// caching happens (5 minutes live, 24 hours for a past day).
export const dynamic = 'force-dynamic'

/** `YYYY-MM-DD`. Anything else is ignored rather than passed upstream. */
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

/** The requested archive day, or undefined for "today" — an unparseable value is not forwarded. */
function requestedDay(request: NextRequest): string | undefined {
  const day = request.nextUrl.searchParams.get('day')
  return day && ISO_DAY.test(day) ? day : undefined
}

/**
 * Matches the upstream cache window so a burst of viewers shares one upstream request, while still
 * being far fresher than the host page's revalidate window. A map that lost its info exchanges to
 * a platforms-feed failure is cached briefly instead, so it recovers soon after the feed does.
 */
function cacheControl(platformsLoaded: boolean): string {
  return `public, max-age=0, s-maxage=${platformsLoaded ? 300 : 60}`
}

/** The native danger map draws this layer, and the native observation viewer outlines its zones. */
async function hasNativeReader(center: string): Promise<boolean> {
  const flags = await Promise.all([
    getNativeProductFlag(center, 'dangerMap'),
    getNativeProductFlag(center, 'observations'),
  ])
  return flags.includes(true)
}

/**
 * The danger map's data endpoint.
 *
 * Mapbox GL is browser-only, so the map is a client component and fetches its zones on mount
 * rather than receiving them as props from a statically generated page. That is deliberate: the
 * home page renders on a one-hour revalidate window, and a map painted from hour-old danger
 * ratings is exactly the staleness the legacy widget avoided by refetching on every page load.
 * Fetching here restores that, and keeps the browser off the NAC API — the source adapter, the
 * zod validation and the styling rules all stay server-side.
 *
 * Zones come back pre-styled (`decorateZoneFeatures`), so the client hands the FeatureCollection
 * straight to Mapbox and the paint expressions just read the computed properties.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ center: string }> },
) {
  const { center } = await params
  if (!isValidTenantSlug(center)) return unknownCenterResponse()
  // The root landing page lists every production center with a live map, whether or not the
  // center's own site has switched to the native map yet — so the directory skips the rollout flag.
  const directory = request.nextUrl.searchParams.get('directory') === 'true'
  if (!directory && !(await hasNativeReader(center))) {
    return productDisabledResponse()
  }

  const allCenters = request.nextUrl.searchParams.get('allCenters') === 'true'

  try {
    const [mapLayer, platformsById] = await Promise.all([
      getZoneMapLayer(center, { day: requestedDay(request), allCenters }),
      getPlatformsByCenterId(),
    ])
    const centerIds = mapLayer.features.map((feature) => feature.properties.center_id)
    const infoExchangeIds = infoExchangeCenterIds(centerIds, platformsById)

    return NextResponse.json(
      {
        type: 'FeatureCollection',
        features: decorateZoneFeatures(mapLayer.features, infoExchangeIds),
      },
      { headers: { 'Cache-Control': cacheControl(platformsById !== null) } },
    )
  } catch {
    // The map renders its own error state; there is nothing useful to say beyond "not available".
    return NextResponse.json({ error: 'Map layer unavailable' }, { status: 502, headers: NO_STORE })
  }
}
