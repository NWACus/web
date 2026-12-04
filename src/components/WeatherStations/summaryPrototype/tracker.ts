// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// The Snowpack Tracker layer's data: 30 days of daily summaries and 48 hours of hourly readings
// for the tracked stations, plus the center's danger ratings and avalanche observations.
import { buildZoneArchiveDates, type ElevationDanger } from '@/services/nac/archiveDates'
import { ALLOWLISTED_ORIGIN, nacApiHost } from '@/services/nac/hosts'
import { fetchProductArchive, getAvalancheCenterMetadata } from '@/services/nac/nac'
import { AvalancheForecastZoneStatus } from '@/services/nac/types/schemas'
import { fetchStationTimeseries } from '@/services/snowobs/snowobs'
import type { StationRef } from '@/services/snowobs/stationKey'
import { stationKey } from '@/services/snowobs/stationKey'
import type { SnowObsTimeseriesResponse } from '@/services/snowobs/types/schemas'
import { centerTimezone, type AVALANCHE_CENTERS } from '@/utilities/tenancy/avalancheCenters'
import { TZDate } from '@date-fns/tz'
import { addDays, format, subHours } from 'date-fns'
import { z } from 'zod'
import type { SummaryUnits } from './loadSummary'
import { resolveWindow } from './loadSummary'
import type { Reduced, Series } from './summary'
import { reduceStation } from './summary'

export const TRACKER_DAYS = 30
const EMPTY: SnowObsTimeseriesResponse = { UNITS: {}, VARIABLES: [], STATION: [] }
const HOURLY_HOURS = 48
const HOURLY_VARIABLES = [
  'air_temp',
  'relative_humidity',
  'wind_speed',
  'wind_gust',
  'wind_direction',
  'precip_accum_one_hour',
  'snow_depth',
  'pressure',
] as const

export type TrackerStation = {
  key: string
  name: string
  elevation: number | null
  /** One per tracker day, oldest first. */
  days: Reduced[]
  hourly: { times: number[]; values: Record<string, (number | null)[]> }
}

export type TrackerAvalanche = {
  id: string
  date: string
  location: string | null
  zone: string | null
  aspect: string | null
  elevation: number | null
  dSize: number | null
  rSize: number | null
  trigger: string | null
  type: string | null
  /** Average crown depth, centimetres. */
  depth: number | null
  count: number
  problem: string | null
  bedSurface: string | null
  weakLayer: string | null
  slopeAngle: number | null
  width: number | null
  verticalFall: number | null
  comments: string | null
  /** Shown only when the observer agreed to be named. */
  observer: string | null
  organization: string | null
  observerType: string | null
  media: { thumbnail: string; full: string; caption: string }[]
}

export type TrackerData = {
  /** The day each daily summary ends on (`yyyy-MM-dd`, 5 AM), oldest first. */
  days: string[]
  stations: TrackerStation[]
  danger: { zone: string; days: (ElevationDanger | null)[] }[]
  avalanches: TrackerAvalanche[]
  avalanchesUnavailable: boolean
  units: SummaryUnits
  timeZone: string
  pressureUnit: string
}

function sliceSeries(series: Series, times: number[], start: number, end: number): Series {
  const keep = times.flatMap((t, i) => (t >= start && t <= end ? [i] : []))
  return Object.fromEntries(
    Object.entries(series).map(([variable, values]) => [variable, keep.map((i) => values[i])]),
  )
}

function hourlyOf(series: Series, times: number[], start: number): TrackerStation['hourly'] {
  const keep = times.flatMap((t, i) => (t >= start ? [i] : []))
  return {
    times: keep.map((i) => times[i]),
    values: Object.fromEntries(
      HOURLY_VARIABLES.flatMap((variable) => {
        const values = series[variable]
        if (!values) return []
        const column = keep.map((i) => {
          const v = values[i]
          return typeof v === 'number' ? v : null
        })
        return column.some((v) => v !== null) ? [[variable, column]] : []
      }),
    ),
  }
}

const avalancheSchema = z.object({
  id: z.string(),
  date: z.string(),
  location_name: z.string().nullish(),
  zone_name: z.string().nullish(),
  aspect: z.string().nullish(),
  elevation: z.number().nullish(),
  d_size: z.union([z.string(), z.number()]).nullish(),
  r_size: z.union([z.string(), z.number()]).nullish(),
  trigger: z.string().nullish(),
  avalanche_type: z.string().nullish(),
  avalanche_problem: z.string().nullish(),
  avg_crown_depth: z.number().nullish(),
  number: z.number().nullish(),
  bed_sfc: z.string().nullish(),
  weak_layer_type: z.string().nullish(),
  slope_angle: z.number().nullish(),
  width: z.number().nullish(),
  vertical_fall: z.number().nullish(),
  comments: z.string().nullish(),
  name: z.string().nullish(),
  show_name: z.boolean().nullish(),
  organization: z.string().nullish(),
  observer_type: z.string().nullish(),
  media: z
    .array(
      z
        .object({
          type: z.string().nullish(),
          caption: z.string().nullish(),
          url: z
            .object({
              thumbnail: z.string().nullish(),
              medium: z.string().nullish(),
              large: z.string().nullish(),
            })
            .nullish(),
        })
        .catch({}),
    )
    .nullish()
    .catch([]),
})

type AvalancheRecord = z.infer<typeof avalancheSchema>

function toMedia(media: AvalancheRecord['media']): TrackerAvalanche['media'] {
  return (media ?? []).flatMap((item) => {
    const thumbnail = item.url?.thumbnail ?? item.url?.medium
    const full = item.url?.large ?? item.url?.medium ?? thumbnail
    if (item.type !== 'image' || !thumbnail || !full) return []
    // Captions arrive as HTML; the card shows them as plain text.
    return [{ thumbnail, full, caption: (item.caption ?? '').replace(/<[^>]+>/g, ' ').trim() }]
  })
}
const avalancheListSchema = z.object({
  results: z.array(avalancheSchema),
  next_url: z.string().nullish(),
})

function toNumber(value: string | number | null | undefined): number | null {
  const n = typeof value === 'string' ? Number.parseFloat(value) : value
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

// The center's avalanche observations for the range, every zone, following up to 5 pages of 100.
async function fetchAvalanches(center: string, from: string, to: string) {
  const params = new URLSearchParams({
    'center_id[eq]': center,
    'date[gte]': from,
    'date[lte]': to,
    page_size: '100',
    sort_by: 'date',
    sort_order: 'DESC',
  })
  let url: string | null = `${nacApiHost}/obs/v1/public/avalanche_observation/list/?${params}`
  const rows: TrackerAvalanche[] = []
  for (let page = 0; url && page < 5; page++) {
    const res: Response = await fetch(url, {
      headers: { origin: ALLOWLISTED_ORIGIN },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) throw new Error(`Avalanche observations request failed with ${res.status}`)
    const body = avalancheListSchema.parse(await res.json())
    rows.push(
      ...body.results.map((r) => ({
        id: r.id,
        date: r.date,
        location: r.location_name?.trim() || null,
        zone: r.zone_name ?? null,
        aspect: r.aspect ?? null,
        elevation: r.elevation ?? null,
        dSize: toNumber(r.d_size),
        rSize: toNumber(r.r_size),
        trigger: r.trigger ?? null,
        type: r.avalanche_type ?? null,
        depth: r.avg_crown_depth ?? null,
        count: r.number ?? 1,
        problem: r.avalanche_problem ?? null,
        bedSurface: r.bed_sfc ?? null,
        weakLayer: r.weak_layer_type ?? null,
        slopeAngle: r.slope_angle ?? null,
        width: r.width ?? null,
        verticalFall: r.vertical_fall ?? null,
        comments: r.comments?.trim() || null,
        observer: r.show_name ? r.name?.trim() || null : null,
        organization: r.organization?.trim() || null,
        observerType: r.observer_type ?? null,
        media: toMedia(r.media),
      })),
    )
    url = body.next_url ?? null
  }
  return rows
}

async function loadDanger(center: string, days: string[], timeZone: string) {
  const [metadata, archive] = await Promise.all([
    getAvalancheCenterMetadata(center),
    fetchProductArchive(center, { from: days[0], to: days[days.length - 1] }),
  ])
  return metadata.zones
    .filter((zone) => zone.status === AvalancheForecastZoneStatus.Active)
    .map((zone) => {
      const byDate = new Map(
        buildZoneArchiveDates(archive, zone.id, timeZone).map((d) => [d.date, d.danger]),
      )
      return { zone: zone.name, days: days.map((day) => byDate.get(day) ?? null) }
    })
}

export async function loadTracker(
  center: keyof typeof AVALANCHE_CENTERS,
  dateParam: string | undefined,
  refs: StationRef[],
  units: SummaryUnits,
  waterToSnowUnit: number,
): Promise<TrackerData> {
  const timeZone = centerTimezone(center)
  const { end, date, latestDate } = resolveWindow('5am', dateParam, timeZone)
  const dayEnds = Array.from({ length: TRACKER_DAYS }, (_, i) =>
    addDays(new TZDate(end.getTime(), timeZone), i - (TRACKER_DAYS - 1)),
  )
  const days = dayEnds.map((d) => format(d, 'yyyy-MM-dd'))
  const start = subHours(dayEnds[0], 24)
  // The hourly view runs up to now when the sheet is on its newest day.
  const fetchEnd =
    date === latestDate ? new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000) : end

  const [timeseries, danger, avalanches] = await Promise.all([
    refs.length > 0
      ? fetchStationTimeseries(center, refs, { start, end: fetchEnd, revalidate: 900 })
      : EMPTY,
    loadDanger(center, days, timeZone).catch(() => []),
    fetchAvalanches(center, days[0], days[days.length - 1]).catch(() => null),
  ])

  const order = new Map(refs.map((ref, i) => [stationKey(ref), i]))
  const stations = timeseries.STATION.map((station): TrackerStation => {
    const series = station.observations
    const times = (series.date_time ?? []).map((t) => (typeof t === 'string' ? Date.parse(t) : NaN))
    return {
      key: stationKey(station),
      name: station.name ?? station.stid,
      elevation: station.elevation ?? null,
      days: dayEnds.map((dayEnd) => {
        const window = { start: subHours(dayEnd, 24).getTime(), end: dayEnd.getTime() }
        return reduceStation(
          sliceSeries(series, times, window.start, window.end),
          window,
          waterToSnowUnit,
        )
      }),
      hourly: hourlyOf(series, times, subHours(fetchEnd, HOURLY_HOURS).getTime()),
    }
  }).sort((a, b) => (order.get(a.key) ?? 0) - (order.get(b.key) ?? 0))

  return {
    days,
    stations,
    danger,
    avalanches: avalanches ?? [],
    avalanchesUnavailable: avalanches === null,
    units,
    timeZone,
    pressureUnit: timeseries.UNITS.pressure ?? '',
  }
}
