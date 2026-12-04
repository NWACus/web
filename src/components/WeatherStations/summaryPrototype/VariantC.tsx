'use client'

// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// Variant C: three questions instead of one sheet. Did it snow, did it blow, how warm was it:
// each a ranked list across the whole center, with zones as a filter rather than a grouping.
import { cn } from '@/utilities/ui'
import type { ReactNode } from 'react'
import { useState } from 'react'
import type { VariantProps } from './shared'
import { StationName, WindArrow, byElevation, hourLabel, num } from './shared'
import type { StationSummary } from './summary'
import { degToCompass } from './summary'

export const name = 'Three questions'

const TOP_N = 12

function Bar({ fraction, className }: { fraction: number; className?: string }) {
  return (
    <div className="h-2 w-full rounded-full bg-muted">
      <div
        className={cn('h-2 rounded-full bg-primary', className)}
        style={{ width: `${Math.max(0, Math.min(1, fraction)) * 100}%` }}
      />
    </div>
  )
}

function Panel({
  title,
  subtitle,
  empty,
  rows,
}: {
  title: string
  subtitle: string
  empty: string
  rows: { key: string; node: ReactNode }[]
}) {
  const [all, setAll] = useState(false)
  const shown = all ? rows : rows.slice(0, TOP_N)
  return (
    <section className="flex flex-col rounded-lg border bg-card">
      <header className="border-b p-4">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </header>
      {rows.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ol className="divide-y">
          {shown.map((row, i) => (
            <li key={row.key} className="flex gap-3 px-4 py-2 text-sm">
              <span className="w-5 shrink-0 text-right tabular-nums text-muted-foreground">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">{row.node}</div>
            </li>
          ))}
        </ol>
      )}
      {rows.length > TOP_N && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="border-t p-2 text-sm font-medium text-primary hover:underline"
        >
          {all ? `Show top ${TOP_N}` : `Show all ${rows.length}`}
        </button>
      )}
    </section>
  )
}

function Row({
  station,
  link,
  value,
  detail,
  children,
}: {
  station: StationSummary
  link: boolean
  value: ReactNode
  detail?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <StationName station={station} link={link} className="truncate font-medium" />
        <span className="shrink-0 font-bold tabular-nums">{value}</span>
      </div>
      {children}
      <div className="flex justify-between gap-2 text-xs text-muted-foreground">
        <span className="truncate">{station.zone}</span>
        <span className="shrink-0 tabular-nums">{detail}</span>
      </div>
    </div>
  )
}

export function VariantC({ data, stations, linkStations }: VariantProps) {
  const [zone, setZone] = useState<string | null>(null)
  const zones = data.zoneNames.filter((z) => stations.some((s) => s.zone === z))
  const inZone = zone ? stations.filter((s) => s.zone === zone) : stations
  const { units, timeZone } = data

  const snow = inZone
    .filter((s) => s.snow && (s.snow.newSnow !== null || s.snow.water !== null))
    .sort(
      (a, b) =>
        (b.snow?.newSnow ?? 0) - (a.snow?.newSnow ?? 0) ||
        (b.snow?.water ?? 0) - (a.snow?.water ?? 0) ||
        byElevation(a, b),
    )
  const maxSnow = Math.max(1, ...snow.map((s) => s.snow?.newSnow ?? 0))

  const windScore = (s: StationSummary) => s.wind?.maxGust ?? s.wind?.hhrSpd ?? 0
  const wind = inZone.filter((s) => s.wind).sort((a, b) => windScore(b) - windScore(a))
  const maxWind = Math.max(1, ...wind.map(windScore))

  const temps = inZone.filter((s) => s.temp).sort(byElevation)
  const allTemps = temps.flatMap((s) => (s.temp ? [s.temp.min, s.temp.max] : []))
  const lo = Math.min(...allTemps)
  const span = Math.max(1, Math.max(...allTemps) - lo)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Zone">
        {[null, ...zones].map((z) => (
          <button
            key={z ?? 'all'}
            type="button"
            aria-pressed={zone === z}
            onClick={() => setZone(z)}
            className={cn(
              'rounded-full border px-3 py-1 text-sm',
              zone === z ? 'border-primary bg-primary text-primary-foreground' : 'bg-card',
            )}
          >
            {z ?? 'All zones'}
          </button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title="Did it snow?"
          subtitle={`New snow (${units.snow}), most first`}
          empty="No snow or precipitation sensors here."
          rows={snow.map((s) => ({
            key: s.key,
            node: (
              <Row
                station={s}
                link={linkStations}
                value={
                  <>
                    {num(s.snow?.newSnow, 1)}
                    {s.snow?.newSnowEstimated && s.snow.newSnow !== null ? '*' : ''}
                  </>
                }
                detail={
                  <>
                    {num(s.snow?.water, 2)} {units.water} water
                    {s.snow?.density != null ? ` · ${s.snow.density}%` : ''}
                    {s.snow?.depth != null ? ` · ${num(s.snow.depth)} deep` : ''}
                  </>
                }
              >
                <Bar fraction={(s.snow?.newSnow ?? 0) / maxSnow} />
              </Row>
            ),
          }))}
        />
        <Panel
          title="Did it blow?"
          subtitle={`Peak gust (${units.speed}), strongest first`}
          empty="No anemometers here."
          rows={wind.map((s) => ({
            key: s.key,
            node: (
              <Row
                station={s}
                link={linkStations}
                value={
                  <>
                    <WindArrow deg={s.wind?.hhrDir ?? null} className="mr-1 text-primary" />
                    {degToCompass(s.wind?.hhrDir ?? null)} {num(windScore(s))}
                  </>
                }
                detail={
                  s.wind && (
                    <>
                      avg {num(s.wind.avgSpd)} · peak hour {hourLabel(s.wind.hhrTime, timeZone)} ·{' '}
                      {num(s.wind.run)} {units.run}
                    </>
                  )
                }
              >
                <div className="relative">
                  <Bar fraction={windScore(s) / maxWind} className="bg-secondary" />
                  <div className="absolute inset-0">
                    <Bar fraction={(s.wind?.avgSpd ?? 0) / maxWind} className="bg-primary" />
                  </div>
                </div>
              </Row>
            ),
          }))}
        />
        <Panel
          title="How warm was it?"
          subtitle={`24-hour range (${units.temp}), highest station first`}
          empty="No thermometers here."
          rows={temps.map((s) => ({
            key: s.key,
            node: s.temp && (
              <Row
                station={s}
                link={linkStations}
                value={`${num(s.temp.min)} to ${num(s.temp.max)}`}
                detail={s.temp.cur !== null ? `now ${num(s.temp.cur)}${units.temp}` : undefined}
              >
                <div className="relative h-2 w-full rounded-full bg-muted">
                  <div
                    className="absolute inset-y-0 rounded-full bg-primary"
                    style={{
                      left: `${((s.temp.min - lo) / span) * 100}%`,
                      width: `${Math.max(2, ((s.temp.max - s.temp.min) / span) * 100)}%`,
                    }}
                  />
                </div>
              </Row>
            ),
          }))}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        * New snow estimated from the change in snow depth. Wind bars show the 24-hour average
        inside the peak gust. Temperatures run down the elevation profile, so an inversion shows as
        bars shifting right further down the list.
      </p>
    </div>
  )
}
