'use client'

// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// The Event Radial Plot layer: the center's avalanche observations on an aspect and elevation
// rose, highest ground at the middle, with the records listed underneath.
import { useState } from 'react'
import { Empty, Pick, SIZE_CLASSES, sizeClassOf } from './chartKit'
import type { TrackerAvalanche, TrackerData } from './tracker'

const ASPECTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const RANGES = [
  { key: '1', name: '24 hr', days: 1 },
  { key: '2', name: '48 hr', days: 2 },
  { key: '3', name: '72 hr', days: 3 },
  { key: '7', name: 'Week', days: 7 },
  { key: '30', name: 'Month', days: 30 },
]

const SIZE = 440
const C = SIZE / 2
const R_INNER = 22
const R_OUTER = 180
const STEP_FT = 1500

function polar(angleDeg: number, r: number): [number, number] {
  const rad = (angleDeg * Math.PI) / 180
  return [C + r * Math.sin(rad), C - r * Math.cos(rad)]
}

// A stable spread inside the aspect's 45-degree sector, so same-aspect events don't stack.
function jitter(id: string): number {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 997
  return (hash / 997 - 0.5) * 30
}

function Rose({ events }: { events: TrackerAvalanche[] }) {
  const elevations = events.flatMap((e) => (e.elevation === null ? [] : [e.elevation]))
  const hi = Math.ceil((elevations.length ? Math.max(...elevations) : 10500) / STEP_FT) * STEP_FT
  const lo = Math.min(
    hi - 2 * STEP_FT,
    Math.floor((elevations.length ? Math.min(...elevations) : 6000) / STEP_FT) * STEP_FT,
  )
  const radius = (elevation: number) =>
    R_INNER + ((hi - elevation) / (hi - lo)) * (R_OUTER - R_INNER)
  const rings = Array.from({ length: (hi - lo) / STEP_FT + 1 }, (_, i) => hi - i * STEP_FT)

  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label="Avalanches by aspect and elevation"
      className="w-full max-w-[30rem] text-foreground"
    >
      {rings.map((elevation) => (
        <g key={elevation}>
          <circle
            cx={C}
            cy={C}
            r={radius(elevation)}
            fill="none"
            stroke="currentColor"
            opacity={0.35}
          />
          <text
            x={C}
            y={C + radius(elevation) - 3}
            textAnchor="middle"
            fontSize={9}
            fill="currentColor"
            stroke="var(--background, #fff)"
            strokeWidth={3}
            paintOrder="stroke"
          >
            {elevation.toLocaleString('en-US')}′
          </text>
        </g>
      ))}
      {ASPECTS.map((aspect, i) => {
        const [x1, y1] = polar(i * 45 + 22.5, R_INNER)
        const [x2, y2] = polar(i * 45 + 22.5, R_OUTER)
        const [lx, ly] = polar(i * 45, R_OUTER + 18)
        return (
          <g key={aspect}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" opacity={0.5} />
            <text x={lx} y={ly + 4} textAnchor="middle" fontSize={13} fill="currentColor">
              {aspect}
            </text>
          </g>
        )
      })}
      {events.map((event) => {
        const sector = ASPECTS.indexOf(event.aspect ?? '')
        if (sector < 0 || event.elevation === null) return null
        const [x, y] = polar(sector * 45 + jitter(event.id), radius(event.elevation))
        return (
          <circle
            key={event.id}
            cx={x}
            cy={y}
            r={3 + (event.dSize ?? 1) * 2.5}
            fill={sizeClassOf(event.dSize).color}
            fillOpacity={0.7}
            stroke="#111827"
            strokeWidth={0.75}
          >
            <title>
              {`${event.date} ${event.location ?? ''} ${event.aspect} ${event.elevation}′ D${event.dSize ?? '?'}`}
            </title>
          </circle>
        )
      })}
    </svg>
  )
}

const cell = 'whitespace-nowrap px-2 py-1 text-left'

export function EventRadialView({ data }: { data: TrackerData }) {
  const [range, setRange] = useState('7')
  const span = RANGES.find((r) => r.key === range)?.days ?? 7
  const from = data.days[Math.max(0, data.days.length - span)]
  const events = data.avalanches.filter((a) => a.date >= from)
  const total = events.reduce((sum, e) => sum + e.count, 0)
  const unplotted = events.filter((e) => e.elevation === null || !ASPECTS.includes(e.aspect ?? ''))

  if (data.avalanchesUnavailable) {
    return <Empty>Avalanche observations are unavailable right now.</Empty>
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-bold">Last:</span>
        <Pick label="Range" options={RANGES} value={range} onChange={setRange} />
        <span className="text-sm text-muted-foreground">
          {events.length} records, {total} avalanches since {from}
        </span>
      </div>
      <div className="flex flex-wrap items-start gap-6">
        <Rose events={events} />
        <ul className="flex flex-col gap-1 text-sm">
          {SIZE_CLASSES.map((size) => (
            <li key={size.key} className="flex items-center gap-2">
              <span
                className="inline-block h-3 w-3 rounded-full"
                style={{ backgroundColor: size.color }}
              />
              {size.label}
            </li>
          ))}
          <li className="mt-2 max-w-xs text-xs italic text-muted-foreground">
            Circle size follows destructive size. The highest ground is at the center.
            {unplotted.length > 0 &&
              ` ${unplotted.length} records have no aspect or elevation and are only in the table.`}
          </li>
          <li className="max-w-xs text-xs text-muted-foreground">
            <strong>Warning:</strong> many avalanches happen in poor visibility or remote terrain
            and are never observed or reported.
          </li>
        </ul>
      </div>
      {events.length === 0 ? (
        <Empty>No avalanche observations in this range.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted">
              <tr>
                {[
                  'Date',
                  'Location',
                  'Zone',
                  'Aspect',
                  'Elevation',
                  'Type',
                  'Trigger',
                  'D',
                  'R',
                  'Depth',
                  '#',
                ].map((head) => (
                  <th key={head} className={`${cell} font-medium`}>
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id} className="border-t">
                  <td className={cell}>{e.date}</td>
                  <td className={cell}>{e.location ?? '–'}</td>
                  <td className={cell}>{e.zone ?? '–'}</td>
                  <td className={cell}>{e.aspect ?? '–'}</td>
                  <td className={cell}>{e.elevation?.toLocaleString('en-US') ?? '–'}</td>
                  <td className={cell}>{e.type ?? '–'}</td>
                  <td className={cell}>{e.trigger ?? '–'}</td>
                  <td className={cell}>{e.dSize ?? '–'}</td>
                  <td className={cell}>{e.rSize ?? '–'}</td>
                  <td className={cell}>{e.depth ?? '–'}</td>
                  <td className={cell}>{e.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
