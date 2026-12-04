'use client'

// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// The tracker's daily panels: the Big Sheet's row for a station, charted over the days in view,
// under the center's danger ratings and avalanche observations for the same days.
import type { EChartOption } from '@/components/charts/EChart'
import { dangerColor, dangerLevelFromRating, dangerName } from '@/services/nac/dangerScale'
import { useState } from 'react'
import type { DailyView } from './chartKit'
import {
  BLUE,
  dailyBase,
  EChart,
  Empty,
  GUTTER,
  LIGHT_BLUE,
  markDaySeries,
  ORANGE,
  Panel,
  Pick,
  RED,
  shortDay,
  SIZE_CLASSES,
  yAxis,
} from './chartKit'
import { degToCompass } from './summary'
import type { TrackerData, TrackerStation } from './tracker'

const GROUP = 'summary-prototype-snowpack'

function with_<K extends 'wind' | 'snow' | 'temp'>(stations: TrackerStation[], kind: K) {
  return stations.filter((s) => s.days.some((d) => d[kind] !== null))
}

function usePick(stations: TrackerStation[]): [TrackerStation | null, (key: string) => void] {
  const [key, setKey] = useState<string | null>(null)
  return [stations.find((s) => s.key === key) ?? stations[0] ?? null, setKey]
}

function rolling(values: (number | null)[], span: number): (number | null)[] {
  return values.map((_, i) => {
    const slice = values.slice(Math.max(0, i - span + 1), i + 1)
    if (slice.every((v) => v === null)) return null
    return Math.round(slice.reduce<number>((sum, v) => sum + (v ?? 0), 0) * 100) / 100
  })
}

const BANDS = ['upper', 'middle', 'lower'] as const

function DangerGrid({ data, view }: { data: TrackerData; view: DailyView }) {
  const [zone, setZone] = useState<string | null>(null)
  const current = data.danger.find((d) => d.zone === zone) ?? data.danger[0]
  if (!current) return <Empty>No avalanche forecasts for these days.</Empty>
  return (
    <Panel
      title={`${current.zone} Avalanche Danger`}
      picker={
        <Pick
          label="Zone"
          options={data.danger.map((d) => ({ key: d.zone, name: d.zone }))}
          value={current.zone}
          onChange={setZone}
        />
      }
    >
      <div className="relative" style={{ paddingLeft: GUTTER, paddingRight: GUTTER }}>
        {BANDS.map((band) => (
          <div key={band} className="relative flex">
            <span
              className="absolute right-full top-1/2 -translate-y-1/2 pr-2 text-xs capitalize text-muted-foreground"
              style={{ width: GUTTER, textAlign: 'right' }}
            >
              {band === 'middle' ? 'Mid' : band}
            </span>
            {current.days.slice(-view.span).map((day, i) => {
              const date = data.days.slice(-view.span)[i]
              const rating = day?.[band]
              const level = rating == null ? null : dangerLevelFromRating(rating)
              return (
                <div
                  key={date}
                  title={`${shortDay(date)} ${band}: ${level === null ? 'no forecast' : dangerName(level)}`}
                  className="h-6 flex-1 border border-background"
                  style={{
                    backgroundColor: level === null ? 'transparent' : dangerColor(level),
                    boxShadow: date === view.markDay ? 'inset 0 0 0 2px #111827' : undefined,
                  }}
                />
              )
            })}
          </div>
        ))}
      </div>
    </Panel>
  )
}

function eventsOption(data: TrackerData, view: DailyView): EChartOption {
  return {
    ...dailyBase(data.days, view),
    yAxis: yAxis('# of events', { minInterval: 1 }),
    series: SIZE_CLASSES.map((size) => ({
      name: size.label,
      type: 'bar',
      stack: 'events',
      itemStyle: { color: size.color },
      data: data.days.map((day) =>
        data.avalanches
          .filter((a) => a.date === day && size.test(a.dSize))
          .reduce((sum, a) => sum + a.count, 0),
      ),
    })),
  }
}

function windOption(data: TrackerData, station: TrackerStation, view: DailyView): EChartOption {
  const dirs = station.days.map((d) => d.wind?.avgDir ?? null)
  return {
    ...dailyBase(data.days, view),
    yAxis: yAxis(data.units.speed, { min: -12 }),
    series: [
      {
        name: 'max gust',
        type: 'line',
        symbol: 'none',
        lineStyle: { color: RED, opacity: 0.35, width: 1 },
        itemStyle: { color: RED },
        areaStyle: { color: RED, opacity: 0.15, origin: 0 },
        data: station.days.map((d) => d.wind?.maxGust ?? null),
      },
      {
        name: 'average',
        type: 'line',
        symbol: 'none',
        lineStyle: { color: BLUE },
        itemStyle: { color: BLUE },
        data: station.days.map((d) => d.wind?.avgSpd ?? null),
      },
      {
        name: 'direction',
        type: 'line',
        lineStyle: { width: 0 },
        itemStyle: { color: '#111827' },
        symbol: 'arrow',
        symbolSize: 11,
        // The arrow points the way the wind blows, so a west wind points east.
        data: dirs.map((dir) => (dir === null ? null : { value: -7, symbolRotate: -(dir + 180) })),
        tooltip: {
          valueFormatter: (_value: unknown, index: number) => {
            const dir = dirs[index]
            return dir == null ? '–' : `${degToCompass(dir)} (${dir}°)`
          },
        },
      },
    ],
  }
}

function snowOption(data: TrackerData, station: TrackerStation, view: DailyView): EChartOption {
  const snow = station.days.map((d) => d.snow)
  return {
    ...dailyBase(data.days, view),
    yAxis: [
      yAxis(`new snow / water x 10 (${data.units.snow})`),
      yAxis(`depth (${data.units.snow})`, { min: 0, splitLine: { show: false } }),
    ],
    series: [
      {
        name: 'snow depth (HS)',
        type: 'line',
        yAxisIndex: 1,
        symbol: 'none',
        lineStyle: { color: BLUE, width: 1.5 },
        itemStyle: { color: BLUE },
        data: snow.map((s) => s?.depth ?? null),
      },
      {
        name: 'new snow (HN24)',
        type: 'bar',
        itemStyle: { color: LIGHT_BLUE },
        data: snow.map((s) => s?.newSnow ?? null),
      },
      {
        name: 'water x 10',
        type: 'bar',
        itemStyle: { color: BLUE },
        data: snow.map((s) => (s?.water == null ? null : Math.round(s.water * 100) / 10)),
        tooltip: {
          valueFormatter: (v: unknown) => (typeof v === 'number' ? (v / 10).toFixed(2) : '–'),
        },
      },
      {
        name: 'settlement',
        type: 'bar',
        itemStyle: { color: ORANGE },
        data: snow.map((s) => (s?.depthChange != null && s.depthChange < 0 ? s.depthChange : null)),
      },
    ],
  }
}

function cumulativeOption(
  data: TrackerData,
  station: TrackerStation,
  view: DailyView,
): EChartOption {
  const water = station.days.map((d) => d.snow?.water ?? null)
  const line = (name: string, span: number, color: string, opacity: number) => ({
    name,
    type: 'line',
    symbol: 'none',
    lineStyle: { color, opacity },
    itemStyle: { color, opacity },
    data: rolling(water, span),
  })
  return {
    ...dailyBase(data.days, view),
    yAxis: yAxis(data.units.water),
    series: [
      line('10-day', 10, BLUE, 1),
      line('5-day', 5, BLUE, 0.65),
      line('3-day', 3, BLUE, 0.4),
      line('1-day', 1, '#111827', 1),
    ],
  }
}

function densityOption(data: TrackerData, station: TrackerStation, view: DailyView): EChartOption {
  return {
    ...dailyBase(data.days, view),
    legend: { show: false },
    yAxis: yAxis('%', { max: 40 }),
    series: [
      {
        name: 'new snow density',
        type: 'bar',
        itemStyle: { color: BLUE, opacity: 0.8 },
        data: station.days.map((d) => d.snow?.density ?? null),
      },
    ],
  }
}

function tempOption(data: TrackerData, station: TrackerStation, view: DailyView): EChartOption {
  const freezing = data.units.temp.includes('C') ? 0 : 32
  return {
    ...dailyBase(data.days, view),
    yAxis: yAxis(data.units.temp, { scale: true }),
    series: [
      {
        name: 'max',
        type: 'line',
        symbol: 'none',
        lineStyle: { color: RED },
        itemStyle: { color: RED },
        data: station.days.map((d) => d.temp?.max ?? null),
        markLine: {
          silent: true,
          symbol: 'none',
          label: { show: false },
          lineStyle: { color: '#6b7280', type: 'dashed' },
          data: [{ yAxis: freezing }],
        },
      },
      {
        name: 'min',
        type: 'line',
        symbol: 'none',
        lineStyle: { color: BLUE },
        itemStyle: { color: BLUE },
        data: station.days.map((d) => d.temp?.min ?? null),
      },
    ],
  }
}

function runOption(data: TrackerData, station: TrackerStation, view: DailyView): EChartOption {
  return {
    ...dailyBase(data.days, view),
    legend: { show: false },
    yAxis: yAxis(`${data.units.run} / day`, { min: 0 }),
    series: [
      {
        name: 'wind run',
        type: 'line',
        symbol: 'none',
        lineStyle: { color: '#111827' },
        itemStyle: { color: '#111827' },
        data: station.days.map((d) => d.wind?.run ?? null),
      },
    ],
  }
}

// Adds the open observation's day to a finished option, whatever its series are.
function marked(option: EChartOption, data: TrackerData, view: DailyView): EChartOption {
  const series = Array.isArray(option.series) ? option.series : []
  return { ...option, series: [...series, ...markDaySeries(data.days, view)] }
}

const options = (stations: TrackerStation[]) => stations.map((s) => ({ key: s.key, name: s.name }))

export function SnowpackPanels({ data, view }: { data: TrackerData; view: DailyView }) {
  const windStations = with_(data.stations, 'wind')
  const snowStations = with_(data.stations, 'snow')
  const tempStations = with_(data.stations, 'temp')
  const [wind, setWind] = usePick(windStations)
  const [snow, setSnow] = usePick(snowStations)
  const [temp, setTemp] = usePick(tempStations)
  const waterSum = snow
    ? snow.days
        .slice(-view.span)
        .reduce((sum, d) => sum + (d.snow?.water ?? 0), 0)
        .toFixed(2)
    : null
  const chart = (option: EChartOption, height: number) => (
    <EChart option={marked(option, data, view)} height={height} group={GROUP} />
  )

  return (
    <div className="flex flex-col gap-6">
      <DangerGrid data={data} view={view} />
      <Panel
        title="Avalanche Events"
        note={
          data.avalanchesUnavailable
            ? 'Avalanche observations are unavailable right now.'
            : 'Avalanche observations submitted to the center, by destructive size. Open one from the rose or the list.'
        }
      >
        {chart(eventsOption(data, view), 200)}
      </Panel>

      {wind ? (
        <Panel
          title={`Wind Speed & Direction: ${wind.name}`}
          picker={
            <Pick
              label="Wind station"
              options={options(windStations)}
              value={wind.key}
              onChange={setWind}
            />
          }
          note="Arrows point the way the wind was blowing."
        >
          {chart(windOption(data, wind, view), 250)}
        </Panel>
      ) : (
        <Empty>None of the tracked stations has an anemometer. Add one from the Big Sheet.</Empty>
      )}

      {snow ? (
        <>
          <Panel
            title={`New Snow, Water, Snow Depth and Settlement: ${snow.name}`}
            aside={`${view.span}-day water sum: ${waterSum} ${data.units.water}`}
            picker={
              <Pick
                label="Snow station"
                options={options(snowStations)}
                value={snow.key}
                onChange={setSnow}
              />
            }
            note="New snow is a day's rise in total depth and settlement a day's fall, so a day with both shows only the net."
          >
            {chart(snowOption(data, snow, view), 320)}
          </Panel>
          <Panel title={`Cumulative Water: ${snow.name}`}>
            {chart(cumulativeOption(data, snow, view), 220)}
          </Panel>
          <Panel title={`New Snow Density: ${snow.name}`}>
            {chart(densityOption(data, snow, view), 190)}
          </Panel>
        </>
      ) : (
        <Empty>None of the tracked stations measures snow depth or precipitation.</Empty>
      )}

      {temp && (
        <Panel
          title={`Air Temperature: ${temp.name}`}
          picker={
            <Pick
              label="Temperature station"
              options={options(tempStations)}
              value={temp.key}
              onChange={setTemp}
            />
          }
        >
          {chart(tempOption(data, temp, view), 220)}
        </Panel>
      )}

      {wind && (
        <Panel title={`24-Hour Wind Totals: ${wind.name}`}>
          {chart(runOption(data, wind, view), 210)}
        </Panel>
      )}
    </div>
  )
}
