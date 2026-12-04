// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// Pure reduction of one station's SnowObs timeseries to the summary's columns.

const HOUR_MS = 3_600_000
// "Cur" means a reading from the window's final hours, not the last thing a dead station said.
const CURRENT_WITHIN_HOURS = 3

export type Series = Record<string, (number | string | null)[]>

export type TempSummary = { cur: number | null; max: number; min: number }

export type WindSummary = {
  curSpd: number | null
  curDir: number | null
  avgSpd: number
  avgDir: number | null
  /** Sum of the hourly mean speeds: miles when speed is mph. */
  run: number
  /** Hours with a wind reading, out of the window's 24. */
  hours: number
  hhrTime: string
  hhrSpd: number
  hhrDir: number | null
  maxGust: number | null
}

export type WaterSource = 'hourly' | 'gauge' | 'pillow'

export type SnowSummary = {
  newSnow: number | null
  /** Always true for now: new snow is the change in total depth, never a measured board. */
  newSnowEstimated: boolean
  water: number | null
  waterSource: WaterSource | null
  density: number | null
  depth: number | null
  depthChange: number | null
}

export type StationSummary = {
  key: string
  stid: string
  source: string
  name: string
  elevation: number | null
  zone: string
  href: string
  readings: number
  lastAt: string | null
  temp: TempSummary | null
  wind: WindSummary | null
  snow: SnowSummary | null
  rh: number | null
}

export type Reduced = Pick<StationSummary, 'readings' | 'lastAt' | 'temp' | 'wind' | 'snow' | 'rh'>

type Point = { t: number; v: number }

function points(series: Series, variable: string, times: number[]): Point[] {
  const values = series[variable] ?? []
  return times.flatMap((t, i) => {
    const v = values[i]
    return typeof v === 'number' && Number.isFinite(t) ? [{ t, v }] : []
  })
}

function current(pts: Point[], end: number): number | null {
  const last = pts.at(-1)
  return last && end - last.t <= CURRENT_WITHIN_HOURS * HOUR_MS ? last.v : null
}

function round(value: number, decimals = 0): number {
  const f = 10 ** decimals
  return Math.round(value * f) / f
}

/** Speed-weighted vector mean of compass directions, or null when the vectors cancel out. */
function meanDirection(samples: { spd: number; dir: number }[]): number | null {
  let u = 0
  let v = 0
  for (const { spd, dir } of samples) {
    const rad = (dir * Math.PI) / 180
    u += spd * Math.sin(rad)
    v += spd * Math.cos(rad)
  }
  if (Math.hypot(u, v) < 1e-6) return null
  return round(((Math.atan2(u, v) * 180) / Math.PI + 360) % 360)
}

function summarizeTemp(series: Series, times: number[], end: number): TempSummary | null {
  const pts = points(series, 'air_temp', times)
  if (pts.length === 0) return null
  const values = pts.map((p) => p.v)
  return { cur: current(pts, end), max: Math.max(...values), min: Math.min(...values) }
}

function summarizeWind(
  series: Series,
  times: number[],
  start: number,
  end: number,
): WindSummary | null {
  const speeds = points(series, 'wind_speed', times).filter((p) => p.t > start)
  if (speeds.length === 0) return null
  const dirAt = new Map(points(series, 'wind_direction', times).map((p) => [p.t, p.v]))

  // A reading is filed under the hour it ends, as the station tables do (13:53 reads as 14:00).
  const buckets = new Map<number, { spd: number; dir: number | null }[]>()
  for (const p of speeds) {
    const hour = Math.ceil(p.t / HOUR_MS) * HOUR_MS
    const bucket = buckets.get(hour) ?? []
    bucket.push({ spd: p.v, dir: dirAt.get(p.t) ?? null })
    buckets.set(hour, bucket)
  }
  const hourly = Array.from(buckets, ([hour, samples]) => ({
    hour,
    spd: samples.reduce((sum, s) => sum + s.spd, 0) / samples.length,
    dir: meanDirection(
      samples.flatMap((s) => (s.dir === null ? [] : [{ spd: s.spd, dir: s.dir }])),
    ),
  }))
  const highest = hourly.reduce((best, h) => (h.spd > best.spd ? h : best))
  const run = hourly.reduce((sum, h) => sum + h.spd, 0)
  const gusts = points(series, 'wind_gust', times)
    .filter((p) => p.t > start)
    .map((p) => p.v)
  const dirPts = points(series, 'wind_direction', times)

  return {
    curSpd: current(speeds, end),
    curDir: current(dirPts, end),
    avgSpd: round(run / hourly.length),
    avgDir: meanDirection(
      speeds.flatMap((p) => {
        const dir = dirAt.get(p.t)
        return dir === undefined ? [] : [{ spd: p.v, dir }]
      }),
    ),
    run: round(run),
    hours: hourly.length,
    hhrTime: new Date(highest.hour).toISOString(),
    hhrSpd: round(highest.spd),
    hhrDir: highest.dir,
    maxGust: gusts.length > 0 ? Math.max(...gusts) : null,
  }
}

function median(values: number[]): number {
  const sorted = [...values].sort((x, y) => x - y)
  return sorted[Math.floor(sorted.length / 2)]
}

// Last minus first, each the median of three readings so one sensor spike can't be the answer.
function netGain(pts: Point[]): number | null {
  if (pts.length < 2) return null
  const edge = pts.length >= 6 ? 3 : 1
  const first = median(pts.slice(0, edge).map((p) => p.v))
  const last = median(pts.slice(-edge).map((p) => p.v))
  return last - first
}

// Hourly precip resets after an airport's routine report, so an hour counts its highest reading.
function hourlyWater(pts: Point[], start: number): number | null {
  const inWindow = pts.filter((p) => p.t > start)
  if (inWindow.length === 0) return null
  const byHour = new Map<number, number>()
  for (const p of inWindow) {
    const hour = Math.ceil(p.t / HOUR_MS) * HOUR_MS
    byHour.set(hour, Math.max(byHour.get(hour) ?? 0, p.v))
  }
  return Array.from(byHour.values()).reduce((sum, v) => sum + v, 0)
}

function summarizeWater(
  series: Series,
  times: number[],
  start: number,
): { water: number | null; waterSource: WaterSource | null } {
  const hourly = hourlyWater(points(series, 'precip_accum_one_hour', times), start)
  if (hourly !== null) return { water: round(hourly, 2), waterSource: 'hourly' }
  const gauge = netGain(points(series, 'precip_accum', times))
  if (gauge !== null) return { water: round(Math.max(0, gauge), 2), waterSource: 'gauge' }
  const pillow = netGain(points(series, 'snow_water_equiv', times))
  if (pillow !== null) return { water: round(Math.max(0, pillow), 2), waterSource: 'pillow' }
  return { water: null, waterSource: null }
}

/** `toSameUnit` scales water to the snow depth's unit, so density is a true ratio. */
function summarizeSnow(
  series: Series,
  times: number[],
  start: number,
  waterToSnowUnit: number,
): SnowSummary | null {
  const depthPts = points(series, 'snow_depth', times).filter((p) => p.v >= 0)
  const { water, waterSource } = summarizeWater(series, times, start)
  if (depthPts.length === 0 && water === null) return null

  // `snow_depth_24h` boards are ignored: unattended they read nonsense (see README, finding 2).
  const depthChange = netGain(depthPts)
  const newSnow = depthChange === null ? null : Math.max(0, depthChange)
  const ratio =
    newSnow !== null && newSnow > 0 && water !== null && water > 0
      ? ((water * waterToSnowUnit) / newSnow) * 100
      : null

  return {
    newSnow: newSnow === null ? null : round(newSnow, 1),
    newSnowEstimated: true,
    water,
    waterSource,
    // Above ~40% it was rain or sensor noise, not a snow density.
    density: ratio !== null && ratio <= 40 ? round(ratio) : null,
    depth: depthPts.at(-1)?.v ?? null,
    depthChange: depthChange === null ? null : round(depthChange, 1),
  }
}

export function reduceStation(
  series: Series,
  window: { start: number; end: number },
  waterToSnowUnit: number,
): Reduced {
  const times = (series.date_time ?? []).map((t) => (typeof t === 'string' ? Date.parse(t) : NaN))
  const { start, end } = window
  const reported = times.filter((t, i) =>
    Object.entries(series).some(
      ([variable, values]) =>
        variable !== 'date_time' &&
        variable !== 'battery_voltage' &&
        typeof values[i] === 'number' &&
        Number.isFinite(t),
    ),
  )
  const lastAt = reported.length > 0 ? new Date(Math.max(...reported)).toISOString() : null

  return {
    readings: reported.length,
    lastAt,
    temp: summarizeTemp(series, times, end),
    wind: summarizeWind(series, times, start, end),
    snow: summarizeSnow(series, times, start, waterToSnowUnit),
    rh: current(points(series, 'relative_humidity', times), end),
  }
}

const COMPASS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
]

export function degToCompass(deg: number | null): string {
  if (deg === null) return ''
  return COMPASS[Math.round(deg / 22.5) % 16]
}
