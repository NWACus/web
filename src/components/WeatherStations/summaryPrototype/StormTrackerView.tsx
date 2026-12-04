'use client'

// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// The tracker's hourly panels: the tracked stations' raw readings over the last 48 hours, one
// panel per sensor, every station overlaid.
import type { EChartOption } from '@/components/charts/EChart'
import { EChart, Empty, GRID, Panel, STATION_COLORS, yAxis } from './chartKit'
import { degToCompass } from './summary'
import type { TrackerData, TrackerStation } from './tracker'

const GROUP = 'summary-prototype-storm'
const HOUR_MS = 3_600_000

// ECharts draws time axes in the browser's zone; shifting by the center's offset and drawing in
// UTC shows the center's clock wherever the reader is.
function zoneOffsetMs(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(new Date(at))
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  )
  return asUtc - Math.floor(at / 1000) * 1000
}

type Shifted = { station: TrackerStation; color: string; times: number[] }

function base(): EChartOption {
  return {
    animation: false,
    useUTC: true,
    grid: { ...GRID, top: 40 },
    tooltip: { trigger: 'axis', confine: true },
    legend: { top: 0, left: GRID.left, type: 'scroll', textStyle: { fontSize: 11 } },
    xAxis: { type: 'time', axisLabel: { fontSize: 11, hideOverlap: true } },
  }
}

function pairs(times: number[], values: (number | null)[] | undefined): [number, number | null][] {
  return (values ?? []).map((v, i) => [times[i], v])
}

function lines(
  shifted: Shifted[],
  variable: string,
  unit: string,
  scale = true,
): EChartOption | null {
  const having = shifted.filter((s) => s.station.hourly.values[variable])
  if (having.length === 0) return null
  return {
    ...base(),
    yAxis: yAxis(unit, { scale }),
    series: having.map((s) => ({
      name: s.station.name,
      type: 'line',
      symbol: 'none',
      connectNulls: false,
      lineStyle: { color: s.color, width: 1.5 },
      itemStyle: { color: s.color },
      data: pairs(s.times, s.station.hourly.values[variable]),
    })),
  }
}

function windOption(shifted: Shifted[], unit: string): EChartOption | null {
  const having = shifted.filter((s) => s.station.hourly.values.wind_speed)
  if (having.length === 0) return null
  return {
    ...base(),
    yAxis: yAxis(unit, { min: 0 }),
    series: having.flatMap((s) => [
      {
        name: s.station.name,
        type: 'line',
        symbol: 'none',
        lineStyle: { color: s.color, width: 1.5 },
        itemStyle: { color: s.color },
        data: pairs(s.times, s.station.hourly.values.wind_speed),
      },
      {
        // Same legend entry as the average, so one click hides both.
        name: s.station.name,
        type: 'line',
        symbol: 'none',
        lineStyle: { color: s.color, width: 1, type: 'dotted' },
        itemStyle: { color: s.color },
        data: pairs(s.times, s.station.hourly.values.wind_gust),
        tooltip: { show: false },
      },
    ]),
  }
}

// One arrow an hour per station, each station on its own row, as the reference draws them.
function directionOption(shifted: Shifted[]): EChartOption | null {
  const having = shifted.filter((s) => s.station.hourly.values.wind_direction)
  if (having.length === 0) return null
  return {
    ...base(),
    tooltip: { trigger: 'item', confine: true },
    // Row 0 sits on y = 0, where the axis line would otherwise run through its arrows.
    xAxis: {
      type: 'time',
      axisLabel: { fontSize: 11, hideOverlap: true },
      axisLine: { onZero: false },
    },
    yAxis: {
      type: 'value',
      min: -0.5,
      max: having.length - 0.5,
      interval: 1,
      inverse: true,
      axisLabel: { show: false },
      splitLine: { show: false },
    },
    series: having.map((s, row) => {
      const dirs = s.station.hourly.values.wind_direction ?? []
      const seen = new Set<number>()
      const data = dirs.flatMap((dir, i) => {
        const hour = Math.floor(s.times[i] / HOUR_MS)
        if (dir === null || seen.has(hour)) return []
        seen.add(hour)
        return [{ value: [s.times[i], row], symbolRotate: -(dir + 180), dir }]
      })
      return {
        name: s.station.name,
        type: 'line',
        lineStyle: { width: 0 },
        itemStyle: { color: s.color },
        symbol: 'arrow',
        symbolSize: 10,
        data,
        tooltip: {
          formatter: (p: { data?: { dir?: number } }) =>
            `${s.station.name}: ${degToCompass(p.data?.dir ?? null)} (${p.data?.dir ?? '–'}°)`,
        },
      }
    }),
  }
}

function precipOption(shifted: Shifted[], unit: string): EChartOption | null {
  const having = shifted.filter((s) => s.station.hourly.values.precip_accum_one_hour)
  if (having.length === 0) return null
  return {
    ...base(),
    yAxis: yAxis(`${unit} / hr`, { min: 0 }),
    series: having.map((s) => ({
      name: s.station.name,
      type: 'bar',
      barGap: '-100%',
      itemStyle: { color: s.color, opacity: 0.55 },
      data: pairs(s.times, s.station.hourly.values.precip_accum_one_hour),
    })),
  }
}

export function StormPanels({ data }: { data: TrackerData }) {
  const stations = data.stations.filter((s) => s.hourly.times.length > 0)
  if (stations.length === 0) {
    return <Empty>None of the tracked stations reported in the last 48 hours.</Empty>
  }
  const shifted: Shifted[] = stations.map((station, i) => ({
    station,
    color: STATION_COLORS[i % STATION_COLORS.length],
    times: station.hourly.times.map((t) => t + zoneOffsetMs(t, data.timeZone)),
  }))
  const panels: { title: string; option: EChartOption | null; height?: number; note?: string }[] = [
    { title: 'Air Temperature', option: lines(shifted, 'air_temp', data.units.temp) },
    { title: 'Relative Humidity', option: lines(shifted, 'relative_humidity', '%') },
    {
      title: 'Wind Speed',
      option: windOption(shifted, data.units.speed),
      note: 'Solid lines are the average, dotted lines the gust.',
    },
    {
      title: 'Wind Direction',
      option: directionOption(shifted),
      height: 70 + 34 * shifted.filter((s) => s.station.hourly.values.wind_direction).length,
      note: 'One arrow an hour, pointing the way the wind was blowing.',
    },
    { title: 'Precipitation', option: precipOption(shifted, data.units.water) },
    { title: 'Snow Depth', option: lines(shifted, 'snow_depth', data.units.snow) },
    { title: 'Barometric Pressure', option: lines(shifted, 'pressure', data.pressureUnit) },
  ]

  return (
    <div className="flex flex-col gap-6">
      {panels.map(
        (panel) =>
          panel.option && (
            <Panel key={panel.title} title={panel.title} note={panel.note}>
              <EChart option={panel.option} height={panel.height ?? 240} group={GROUP} />
            </Panel>
          ),
      )}
    </div>
  )
}
