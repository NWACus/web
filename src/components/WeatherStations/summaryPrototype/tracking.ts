// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// Which stations the page shows and tracks when the URL doesn't say. Pure, so server and client agree.
import type { SummaryData } from './loadSummary'
import type { StationSummary } from './summary'

export const MAX_TRACKED = 6

export type View = 'sheet' | 'tracker'

export function parseView(value: string | undefined): View {
  return value === undefined || value === 'sheet' ? 'sheet' : 'tracker'
}

export const RANGES = [
  { key: '48h', name: '48 hours', days: 2 },
  { key: '7d', name: '7 days', days: 7 },
  { key: '30d', name: '30 days', days: 30 },
] as const
export type RangeKey = (typeof RANGES)[number]['key']

export function parseRange(value: string | undefined): RangeKey {
  return RANGES.find((range) => range.key === value)?.key ?? '30d'
}

/** The network shown when the URL names none: the center's own loggers when any reported. */
export function defaultNetwork(data: SummaryData): string {
  const own = data.ownSources.find((source) => data.stations.some((s) => s.source === source))
  return own ?? 'all'
}

export function inNetwork(data: SummaryData, network: string | undefined): StationSummary[] {
  const active = network ?? defaultNetwork(data)
  return active === 'all' ? data.stations : data.stations.filter((s) => s.source === active)
}

const elevationOf = (s: StationSummary) => s.elevation ?? -Infinity

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

/**
 * Stations tracked before the reader picks any: the two highest anemometers that reported most of
 * the day and the two highest snow stations with a gauge, as Snowpack Tracker defaults to
 * ridge-top wind and mid-mountain study plots. A depth far off the center's median is a broken
 * sensor (Raymer read 215 in on 2026-12-03), so it is never a default.
 */
export function defaultTracked(all: StationSummary[]): string[] {
  // Stations inside a forecast zone first: the highest SNOTEL a center tracks can be a range away.
  const zoned = all.filter((s) => s.zone !== 'Other')
  const stations = zoned.length > 0 ? zoned : all
  const wind = stations
    .filter((s) => s.wind && s.wind.hours >= 12 && s.wind.run > 0)
    .sort((a, b) => elevationOf(b) - elevationOf(a))
    .slice(0, 2)
  const depths = stations.flatMap((s) => (s.snow?.depth != null ? [s.snow.depth] : []))
  const plausible = Math.max(24, median(depths) * 3)
  const snow = stations
    .filter((s) => s.snow?.depth != null && s.snow.depth <= plausible && s.snow.water !== null)
    .sort((a, b) => elevationOf(b) - elevationOf(a))
    .slice(0, 2)
  return Array.from(new Set([...wind, ...snow].map((s) => s.key)))
}
