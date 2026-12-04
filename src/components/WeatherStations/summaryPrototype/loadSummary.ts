// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// Server-side: one center's tracked stations, their 24-hour SnowObs timeseries, and their zones.
import { getZoneMapLayer } from '@/services/nac/dangerMap/mapLayer'
import { getAvalancheCenterMetadata } from '@/services/nac/nac'
import { AvalancheForecastZoneStatus } from '@/services/nac/types/schemas'
import { resolveSnowObsAccess } from '@/services/snowobs/access'
import { timezoneAbbreviation } from '@/services/snowobs/constants'
import { fetchStationTimeseries } from '@/services/snowobs/snowobs'
import { stationDetailPath, stationKey } from '@/services/snowobs/stationKey'
import { fetchAlternateZones } from '@/services/snowobs/stationMap/alternateZones'
import { shortUnit } from '@/services/snowobs/stationMap/format'
import {
  alternateZoneNames,
  classifyZone,
  orderZoneNames,
  OTHER_ZONE,
  zonesFromMapLayer,
} from '@/services/snowobs/stationMap/mappers'
import type { StationMapZone } from '@/services/snowobs/stationMap/model'
import { resolveStationMapSettings } from '@/services/snowobs/stationMap/settings'
import { fetchCenterTrackedStations } from '@/services/snowobs/trackedStations'
import type { SnowObsTimeseriesResponse } from '@/services/snowobs/types/schemas'
import { AVALANCHE_CENTERS, centerTimezone } from '@/utilities/tenancy/avalancheCenters'
import { TZDate } from '@date-fns/tz'
import { addDays, format, subHours } from 'date-fns'
import type { StationSummary } from './summary'
import { reduceStation } from './summary'

export type WindowMode = '5am' | 'now'

// The hour a "day" ends, in the center's zone. BTAC's sheet is 5 AM to 5 AM.
const DAY_ENDS_AT_HOUR = 5
// One bad station 500s its whole batch and is then retried alone, so a batch caps that fan-out.
const BATCH_SIZE = 60

export type SummaryUnits = {
  temp: string
  speed: string
  /** Unit of the wind run column: speed x hours. */
  run: string
  snow: string
  water: string
}

export type SummaryData = {
  status: 'ready'
  center: string
  centerName: string
  mode: WindowMode
  /** The center-local day the window ends on, `yyyy-MM-dd`. */
  date: string
  prevDate: string
  nextDate: string | null
  start: string
  end: string
  timeZone: string
  timezoneLabel: string
  units: SummaryUnits
  /** Scales water to the snow depth's unit, for densities. */
  waterToSnowUnit: number
  zoneNames: string[]
  groupedBy: 'alternate zones' | 'forecast zones'
  stations: StationSummary[]
  /** Tracked stations with no reading in the window. */
  silent: { key: string; name: string; source: string }[]
  tracked: number
  sources: string[]
  ownSources: string[]
  fetchMs: number
  responseKb: number
}

export type SummaryResult = SummaryData | { status: 'unavailable'; center: string; reason: string }

// A whole-string yyyy-MM-dd date.
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

function dayEnd(date: string, timeZone: string): TZDate | null {
  const match = ISO_DATE.exec(date)
  if (!match) return null
  const end = new TZDate(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    DAY_ENDS_AT_HOUR,
    0,
    0,
    timeZone,
  )
  return Number.isNaN(end.getTime()) ? null : end
}

export function resolveWindow(mode: WindowMode, dateParam: string | undefined, timeZone: string) {
  const now = new TZDate(Date.now(), timeZone)
  const today = format(now, 'yyyy-MM-dd')
  const todayEnd = dayEnd(today, timeZone) ?? now
  // Before 5 AM the newest finished day ended yesterday morning.
  const latestEnd = todayEnd.getTime() <= now.getTime() ? todayEnd : addDays(todayEnd, -1)

  if (mode === 'now') {
    const end = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000)
    return { end, date: today, latestDate: today }
  }
  const requested = dateParam ? dayEnd(dateParam, timeZone) : null
  const end = requested && requested.getTime() <= latestEnd.getTime() ? requested : latestEnd
  return { end, date: format(end, 'yyyy-MM-dd'), latestDate: format(latestEnd, 'yyyy-MM-dd') }
}

async function loadZones(center: string) {
  const metadata = await getAvalancheCenterMetadata(center)
  const settings = resolveStationMapSettings(metadata.widget_config.stations)
  const alternate = settings.alternateZones
    ? await fetchAlternateZones(settings.alternateZones)
    : null
  if (alternate) {
    return {
      zones: alternate,
      zoneNames: alternateZoneNames(alternate),
      groupedBy: 'alternate zones' as const,
    }
  }
  let outlines: StationMapZone[] = []
  try {
    outlines = zonesFromMapLayer(await getZoneMapLayer(center))
  } catch {
    outlines = []
  }
  const active = metadata.zones.flatMap((zone) =>
    zone.status === AvalancheForecastZoneStatus.Active ? [zone.name] : [],
  )
  return {
    zones: outlines,
    zoneNames: [...orderZoneNames(active, outlines), OTHER_ZONE],
    groupedBy: 'forecast zones' as const,
  }
}

// Length units to millimeters, so a water/snow ratio is unit-free.
const TO_MM: Record<string, number> = { inches: 25.4, centimeters: 10, millimeters: 1 }

function waterToSnowUnit(units: Record<string, string>): number {
  const water = TO_MM[units.precip_accum_one_hour ?? units.precip_accum ?? ''] ?? 1
  const snow = TO_MM[units.snow_depth ?? ''] ?? 1
  return water / snow
}

// Wind run is speed x hours: miles for mph, kilometers for km/h.
function runUnit(speedUnit: string): string {
  if (speedUnit === 'mph') return 'mi'
  if (speedUnit === 'km/h') return 'km'
  return `${speedUnit}·h`
}

function toUnits(units: Record<string, string>): SummaryUnits {
  const speed = shortUnit(units.wind_speed) || 'mph'
  return {
    temp: shortUnit(units.air_temp) || '°F',
    speed,
    run: runUnit(speed),
    snow: shortUnit(units.snow_depth) || 'in',
    water: shortUnit(units.precip_accum_one_hour ?? units.precip_accum) || 'in',
  }
}

function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  )
}

export async function loadSummary(
  center: keyof typeof AVALANCHE_CENTERS,
  mode: WindowMode,
  dateParam: string | undefined,
): Promise<SummaryResult> {
  const timeZone = centerTimezone(center)
  const { end, date, latestDate } = resolveWindow(mode, dateParam, timeZone)
  const start = subHours(end, 24)

  try {
    const [{ ownSources }, tracked, grouping] = await Promise.all([
      resolveSnowObsAccess(center),
      fetchCenterTrackedStations(center),
      loadZones(center),
    ])

    const startedAt = Date.now()
    const responses: SnowObsTimeseriesResponse[] = await Promise.all(
      chunk(tracked, BATCH_SIZE).map((batch) =>
        fetchStationTimeseries(
          center,
          batch.map((s) => ({ source: s.source, stid: s.stid })),
          // A finished day never changes; the trailing window follows SnowObs's own minute.
          { start, end, revalidate: mode === 'now' ? 60 : 3600 },
        ),
      ),
    )
    const fetchMs = Date.now() - startedAt
    const units = Object.assign({}, ...responses.map((r) => r.UNITS))
    const ratio = waterToSnowUnit(units)
    const window = { start: start.getTime(), end: end.getTime() }

    const all: StationSummary[] = responses
      .flatMap((r) => r.STATION)
      .map((station) => {
        const ref = { source: station.source, stid: station.stid }
        const hasPoint = station.longitude != null && station.latitude != null
        return {
          key: stationKey(ref),
          ...ref,
          name: station.name ?? station.stid,
          elevation: station.elevation ?? null,
          zone:
            hasPoint && station.longitude != null && station.latitude != null
              ? classifyZone([station.longitude, station.latitude], grouping.zones)
              : OTHER_ZONE,
          href: stationDetailPath(ref),
          ...reduceStation(station.observations, window, ratio),
        }
      })

    const reporting = all.filter((s) => s.readings > 0)
    const returned = new Set(reporting.map((s) => s.key))
    const silent = tracked
      .filter((s) => !returned.has(stationKey(s)))
      .map((s) => ({ key: stationKey(s), name: s.name ?? s.stid, source: s.source }))

    return {
      status: 'ready',
      center,
      centerName: AVALANCHE_CENTERS[center].name,
      mode,
      date,
      prevDate: format(addDays(new TZDate(end.getTime(), timeZone), -1), 'yyyy-MM-dd'),
      nextDate:
        date < latestDate
          ? format(addDays(new TZDate(end.getTime(), timeZone), 1), 'yyyy-MM-dd')
          : null,
      start: start.toISOString(),
      end: end.toISOString(),
      timeZone,
      timezoneLabel: timezoneAbbreviation(end, timeZone),
      units: toUnits(units),
      waterToSnowUnit: ratio,
      zoneNames: grouping.zoneNames,
      groupedBy: grouping.groupedBy,
      stations: reporting,
      silent,
      tracked: tracked.length,
      sources: Array.from(new Set(tracked.map((s) => s.source))).sort(),
      ownSources,
      fetchMs,
      responseKb: Math.round(JSON.stringify(responses).length / 1024),
    }
  } catch (error) {
    return {
      status: 'unavailable',
      center,
      reason: error instanceof Error ? error.message : 'SnowObs request failed',
    }
  }
}
