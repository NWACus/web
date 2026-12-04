'use client'

// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// Variant B: a briefing per zone. Headline extremes first, then stations down the elevation
// profile with a temperature range bar. No horizontal scroll, so it reads on a phone.
import type { VariantProps } from './shared'
import { DASH, StationName, WindArrow, groupByZone, hourLabel, num } from './shared'
import type { StationSummary } from './summary'
import { degToCompass } from './summary'

export const name = 'Zone briefing'

type Scale = { min: number; max: number; freezing: number }

function tempScale(stations: StationSummary[], tempUnit: string): Scale {
  const temps = stations.flatMap((s) => (s.temp ? [s.temp.min, s.temp.max] : []))
  const freezing = tempUnit === '°C' ? 0 : 32
  if (temps.length === 0) return { min: freezing - 10, max: freezing + 10, freezing }
  return { min: Math.min(...temps, freezing) - 1, max: Math.max(...temps, freezing) + 1, freezing }
}

function pct(value: number, scale: Scale): number {
  return ((value - scale.min) / (scale.max - scale.min)) * 100
}

function TempBar({ station, scale }: { station: StationSummary; scale: Scale }) {
  const temp = station.temp
  if (!temp) return <span className="text-xs text-muted-foreground">no thermometer</span>
  return (
    <div className="flex items-center gap-2">
      <span className="w-6 text-right text-xs tabular-nums text-muted-foreground">
        {num(temp.min)}
      </span>
      <div className="relative h-3 min-w-16 flex-1 rounded-full bg-muted">
        <div
          className="absolute inset-y-0 w-px bg-foreground"
          style={{ left: `${pct(scale.freezing, scale)}%` }}
          title="Freezing"
        />
        <div
          className="absolute inset-y-0.5 rounded-full bg-primary"
          style={{
            left: `${pct(temp.min, scale)}%`,
            width: `${Math.max(2, pct(temp.max, scale) - pct(temp.min, scale))}%`,
          }}
        />
        {temp.cur !== null && (
          <div
            className="absolute top-1/2 h-3.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-background bg-foreground"
            style={{ left: `${pct(temp.cur, scale)}%` }}
            title={`Now ${temp.cur}`}
          />
        )}
      </div>
      <span className="w-6 text-xs tabular-nums text-muted-foreground">{num(temp.max)}</span>
    </div>
  )
}

function Headline({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="text-xl font-bold tabular-nums leading-tight">{value}</dd>
      {detail && <dd className="truncate text-xs text-muted-foreground">{detail}</dd>}
    </div>
  )
}

function top<T>(items: T[], score: (item: T) => number | null | undefined): T | null {
  const scored = items.filter((item) => score(item) != null)
  if (scored.length === 0) return null
  return scored.reduce((best, item) => ((score(item) ?? 0) > (score(best) ?? 0) ? item : best))
}

function ZoneHeadlines({ stations, units }: { stations: StationSummary[]; units: Units }) {
  const temps = stations.flatMap((s) => (s.temp ? [s.temp] : []))
  const gust = top(stations, (s) => s.wind?.maxGust ?? s.wind?.hhrSpd)
  const snow = top(stations, (s) => s.snow?.newSnow)
  const water = top(stations, (s) => s.snow?.water)
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
      <Headline
        label="Temperature"
        value={
          temps.length > 0
            ? `${Math.min(...temps.map((t) => t.min))} to ${Math.max(...temps.map((t) => t.max))}${units.temp}`
            : DASH
        }
        detail={temps.length > 0 ? `${temps.length} thermometers` : undefined}
      />
      <Headline
        label="Strongest wind"
        value={gust?.wind ? `${num(gust.wind.maxGust ?? gust.wind.hhrSpd)} ${units.speed}` : DASH}
        detail={
          gust?.wind ? `${degToCompass(gust.wind.hhrDir)} at ${gust.name}`.trim() : 'no anemometers'
        }
      />
      <Headline
        label="Most new snow"
        value={
          snow?.snow?.newSnow ? `${num(snow.snow.newSnow, 1)} ${units.snow}` : `0 ${units.snow}`
        }
        detail={snow?.snow?.newSnow ? snow.name : undefined}
      />
      <Headline
        label="Most water"
        value={
          water?.snow?.water ? `${num(water.snow.water, 2)} ${units.water}` : `0 ${units.water}`
        }
        detail={water?.snow?.water ? water.name : undefined}
      />
    </dl>
  )
}

type Units = VariantProps['data']['units']

function WindLine({ station, units, tz }: { station: StationSummary; units: Units; tz: string }) {
  const wind = station.wind
  if (!wind) return <span className="text-muted-foreground">{DASH}</span>
  return (
    <span className="tabular-nums" title={`Peak hour ${hourLabel(wind.hhrTime, tz)}`}>
      <WindArrow deg={wind.avgDir} className="mr-1 text-primary" />
      {degToCompass(wind.avgDir)} {num(wind.avgSpd)}
      {wind.maxGust !== null && (
        <>
          {' '}
          <span className="font-semibold">G{num(wind.maxGust)}</span>
        </>
      )}{' '}
      <span className="text-xs text-muted-foreground">{units.speed}</span>
    </span>
  )
}

function SnowLine({ station, units }: { station: StationSummary; units: Units }) {
  const snow = station.snow
  if (!snow) return <span className="text-muted-foreground">{DASH}</span>
  return (
    <span className="tabular-nums">
      {snow.newSnow !== null && (
        <span className={snow.newSnow > 0 ? 'font-semibold' : 'text-muted-foreground'}>
          +{num(snow.newSnow, 1)}
          {snow.newSnowEstimated ? '*' : ''}
        </span>
      )}
      {snow.water !== null && snow.water > 0 && (
        <span className="text-muted-foreground"> / {num(snow.water, 2)} w</span>
      )}
      {snow.depth !== null && (
        <span className="text-muted-foreground">
          {' '}
          · {num(snow.depth)} {units.snow} deep
        </span>
      )}
    </span>
  )
}

export function VariantB({ data, stations, linkStations }: VariantProps) {
  const scale = tempScale(stations, data.units.temp)
  const groups = groupByZone(stations, data.zoneNames)

  return (
    <div className="flex flex-col gap-6">
      {groups.map((group) => (
        <section key={group.zone} className="rounded-lg border bg-card">
          <header className="flex flex-col gap-3 border-b p-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-xl font-bold">{group.zone}</h2>
              <span className="text-sm text-muted-foreground">
                {group.stations.length} stations
              </span>
            </div>
            <ZoneHeadlines stations={group.stations} units={data.units} />
          </header>
          <ul className="divide-y">
            {group.stations.map((station) => (
              <li
                key={station.key}
                className="grid grid-cols-2 items-center gap-x-4 gap-y-1 px-4 py-2 text-sm lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.2fr)]"
              >
                <StationName
                  station={station}
                  link={linkStations}
                  className="col-span-2 truncate font-medium lg:col-span-1"
                />
                <div className="col-span-2 lg:col-span-1">
                  <TempBar station={station} scale={scale} />
                </div>
                <WindLine station={station} units={data.units} tz={data.timeZone} />
                <SnowLine station={station} units={data.units} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-xs text-muted-foreground">
        Bars span the 24-hour low to high on one scale for the whole center; the line is freezing
        and the marker is the latest reading. Wind is the 24-hour average with the peak gust. * New
        snow estimated from the change in snow depth.
      </p>
    </div>
  )
}
