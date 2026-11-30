// The same false positive the sibling `api/[center]` routes waive; see `forecast-archive`.
// fallow-ignore-file dynamic-segment-name-conflicts
import { publishedDateForProduct, validDateForProduct } from '@/services/nac/archiveDates'
import { todayInTimezone } from '@/services/nac/forecastArchive'
import { fetchProductArchive, getAvalancheCenterMetadata } from '@/services/nac/nac'
import { getNWACWeatherForForecast } from '@/services/nac/nwacWeatherForForecast'
import { NO_STORE, unknownCenterResponse } from '@/utilities/apiResponses'
import { addDays, format, parseISO, subDays } from 'date-fns'
import { NextRequest, NextResponse } from 'next/server'

/**
 * The issuance beside a widget forecast (`getNWACWeatherForForecast`, as the native pages choose
 * it): `{ day: null }` when none. Which 24 hours show turns on the reader's clock, in the page,
 * so no cached answer here can hold a window past its 6 am or 6 pm rollover.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ center: string }> },
) {
  if ((await params).center !== 'nwac') return unknownCenterResponse()

  const { timezone } = await getAvalancheCenterMetadata('nwac')
  const asked = parseQuery(request.nextUrl.searchParams, timezone)
  if (!asked) {
    return NextResponse.json(
      { error: 'Invalid zone/published parameters' },
      { status: 400, headers: NO_STORE },
    )
  }

  const pastValidDate = asked.validDate < todayInTimezone(timezone)
  // The widget's event carries no expiry, and a holiday forecast stays in force past its valid date.
  const expiresTime = pastValidDate ? await expiresTimeFor(asked, timezone) : null
  const zoneDay = await getNWACWeatherForForecast('nwac', asked.zone, asked.published, timezone, {
    expiresTime,
  })
  const historical =
    pastValidDate && (expiresTime === null || new Date(expiresTime).getTime() <= Date.now())

  return NextResponse.json(
    { day: zoneDay },
    // A past forecast (past its valid date and expired) keeps the issuance it was written against; one in force
    // picks up each new issuance. Nothing found is kept briefly either way: an issuance published
    // late, or an upstream hiccup, would otherwise hide a past day for a day.
    {
      headers: {
        'Cache-Control': historical && zoneDay ? HISTORICAL_CACHE : CURRENT_CACHE,
      },
    },
  )
}

const CURRENT_CACHE = 'public, s-maxage=300, stale-while-revalidate=600'
const HISTORICAL_CACHE = 'public, s-maxage=86400, stale-while-revalidate=604800'

/** The forecast's `expires_time`, from the center's product list; null when it can't be found. */
async function expiresTimeFor(
  { zone, published }: { zone: number; published: string },
  timezone: string | null | undefined,
): Promise<string | null> {
  const publishedDate = publishedDateForProduct(published, timezone)
  if (!publishedDate) return null
  const day = parseISO(publishedDate)
  // A day either side, whichever calendar the list's date filter uses.
  const products = await fetchProductArchive('nwac', {
    from: format(subDays(day, 1), 'yyyy-MM-dd'),
    to: format(addDays(day, 1), 'yyyy-MM-dd'),
  })
  const publishedAt = new Date(published).getTime()
  const product = products.find(
    (p) =>
      new Date(p.published_time).getTime() === publishedAt &&
      p.forecast_zone.some((z) => z.id === zone),
  )
  return product?.expires_time ?? null
}

/** The avalanche zone id, the forecast's publish time and its valid date, or null. */
function parseQuery(query: URLSearchParams, timezone: string | null | undefined) {
  const zone = Number(query.get('zone'))
  const published = query.get('published') ?? ''
  const validDate = validDateForProduct(published, timezone)
  return Number.isInteger(zone) && zone > 0 && validDate ? { zone, published, validDate } : null
}
