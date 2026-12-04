'use client'

// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// The tracker's avalanche side: the center's avalanche observations on an aspect and elevation
// rose (highest ground at the middle), the one that is open, and the list they come from.
import { cn } from '@/utilities/ui'
import { useEffect, useMemo, useRef } from 'react'
import { Empty, SIZE_CLASSES, sizeClassOf } from './chartKit'
import type { TrackerAvalanche } from './tracker'

const ASPECTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const SIZE = 440
const C = SIZE / 2
const R_INNER = 22
const R_OUTER = 180
const STEP_FT = 1500
// Dots whose centers sit this close (in drawing units) open together as one pile.
const PILE_DISTANCE = 14

// SWAG codes as NAC stores them. An unknown code is shown as it came.
const TRIGGERS: Record<string, string> = {
  N: 'Natural',
  NC: 'Cornice fall',
  AS: 'Skier',
  AR: 'Snowboarder',
  AM: 'Snowmobile',
  AI: 'Snowshoer',
  AF: 'Foot',
  AE: 'Explosive',
  AC: 'Cornice, artificially triggered',
  AV: 'Vehicle',
  AU: 'Unknown artificial',
  U: 'Unknown',
}
const TYPES: Record<string, string> = {
  SS: 'Soft slab',
  HS: 'Hard slab',
  L: 'Loose',
  WL: 'Wet loose',
  WS: 'Wet slab',
  G: 'Glide',
  C: 'Cornice',
  U: 'Unknown',
}
const BED_SURFACES: Record<string, string> = {
  O: 'Old snow',
  I: 'New / old interface',
  S: 'Storm snow',
  G: 'Ground',
  U: 'Unknown',
}
const WEAK_LAYERS: Record<string, string> = {
  FC: 'Facets',
  SH: 'Surface hoar',
  DH: 'Depth hoar',
  PP: 'Precipitation particles',
  DF: 'Decomposing fragments',
  RG: 'Rounded grains',
  MF: 'Melt forms',
  IF: 'Ice formations',
}

const decode = (codes: Record<string, string>, code: string | null) =>
  code === null ? null : (codes[code] ?? code)

function polar(angleDeg: number, r: number): [number, number] {
  const rad = (angleDeg * Math.PI) / 180
  // Rounded: server and browser trig differ in the last digit, which fails hydration.
  const round = (n: number) => Math.round(n * 100) / 100
  return [round(C + r * Math.sin(rad)), round(C - r * Math.cos(rad))]
}

// A stable spread inside the aspect's 45-degree sector, so same-aspect events don't stack.
function jitter(id: string): number {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 997
  return (hash / 997 - 0.5) * 30
}

type Dot = { event: TrackerAvalanche; x: number; y: number; r: number }

function layout(events: TrackerAvalanche[]) {
  const elevations = events.flatMap((e) => (e.elevation === null ? [] : [e.elevation]))
  const hi = Math.ceil((elevations.length ? Math.max(...elevations) : 10500) / STEP_FT) * STEP_FT
  const lo = Math.min(
    hi - 2 * STEP_FT,
    Math.floor((elevations.length ? Math.min(...elevations) : 6000) / STEP_FT) * STEP_FT,
  )
  const radius = (elevation: number) =>
    Math.round((R_INNER + ((hi - elevation) / (hi - lo)) * (R_OUTER - R_INNER)) * 100) / 100
  const dots: Dot[] = events.flatMap((event) => {
    const sector = ASPECTS.indexOf(event.aspect ?? '')
    if (sector < 0 || event.elevation === null) return []
    const [x, y] = polar(sector * 45 + jitter(event.id), radius(event.elevation))
    return [{ event, x, y, r: 3 + (event.dSize ?? 1) * 2.5 }]
  })
  const rings = Array.from({ length: (hi - lo) / STEP_FT + 1 }, (_, i) => hi - i * STEP_FT)
  return { dots, rings, radius }
}

export function Rose({
  events,
  selectedId,
  pile,
  onPick,
}: {
  events: TrackerAvalanche[]
  selectedId: string | null
  pile: string[]
  /** Every observation under the click, nearest first. */
  onPick: (ids: string[]) => void
}) {
  const { dots, rings, radius } = useMemo(() => layout(events), [events])
  const pick = (dot: Dot) =>
    onPick(
      dots
        .map((other) => ({ other, distance: Math.hypot(other.x - dot.x, other.y - dot.y) }))
        .filter(({ distance }) => distance <= PILE_DISTANCE)
        .sort((a, b) => a.distance - b.distance)
        .map(({ other }) => other.event.id),
    )
  // The open observation is drawn last so it is never under a neighbour.
  const ordered = [...dots].sort(
    (a, b) => Number(a.event.id === selectedId) - Number(b.event.id === selectedId),
  )

  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="group"
      aria-label="Avalanches by aspect and elevation"
      className="w-full max-w-[28rem] shrink-0 text-foreground"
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
            stroke="#fff"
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
      {ordered.map((dot) => {
        const { event } = dot
        const open = event.id === selectedId
        const piled = pile.includes(event.id)
        return (
          <circle
            key={event.id}
            cx={dot.x}
            cy={dot.y}
            r={dot.r}
            role="button"
            tabIndex={0}
            aria-pressed={open}
            aria-label={`${event.date} ${event.location ?? 'Avalanche'}, ${event.aspect} ${event.elevation} feet, D${event.dSize ?? '?'}`}
            onClick={() => pick(dot)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                pick(dot)
              }
            }}
            fill={sizeClassOf(event.dSize).color}
            fillOpacity={open ? 1 : 0.7}
            stroke="#111827"
            strokeWidth={open ? 3 : piled ? 2 : 0.75}
            className="cursor-pointer outline-none focus-visible:stroke-[3]"
          >
            <title>{`${event.date} ${event.location ?? ''} ${event.aspect} ${event.elevation}′ D${event.dSize ?? '?'}`}</title>
          </circle>
        )
      })}
    </svg>
  )
}

export function RoseLegend({ unplotted }: { unplotted: number }) {
  return (
    <div className="flex flex-col gap-1 text-xs text-muted-foreground">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-foreground">
        {SIZE_CLASSES.map((size) => (
          <li key={size.key} className="flex items-center gap-1.5">
            <span
              className="inline-block h-3 w-3 rounded-full"
              style={{ backgroundColor: size.color }}
            />
            {size.label}
          </li>
        ))}
      </ul>
      <p className="italic">
        Click a dot to open that observation. Circle size follows destructive size; the highest
        ground is at the center.
        {unplotted > 0 &&
          ` ${unplotted} with no aspect or elevation ${unplotted === 1 ? 'is' : 'are'} only in the list.`}
      </p>
    </div>
  )
}

function summary(event: TrackerAvalanche): string {
  return [
    event.aspect,
    event.elevation === null ? null : `${event.elevation.toLocaleString('en-US')}′`,
    event.dSize === null ? null : `D${event.dSize}`,
    decode(TYPES, event.type),
  ]
    .filter(Boolean)
    .join(' · ')
}

/** The observations under one click, when there is more than one to choose from. */
export function PileChooser({
  events,
  onOpen,
}: {
  events: TrackerAvalanche[]
  onOpen: (id: string) => void
}) {
  return (
    <div className="rounded-md border bg-card p-3">
      <p className="mb-2 text-sm font-bold">{events.length} observations here</p>
      <ul className="flex flex-col gap-1">
        {events.map((event) => (
          <li key={event.id}>
            <button
              type="button"
              onClick={() => onOpen(event.id)}
              className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-sm hover:bg-muted"
            >
              <span
                className="inline-block h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: sizeClassOf(event.dSize).color }}
              />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{event.location ?? 'Avalanche'}</span>{' '}
                <span className="text-muted-foreground">
                  {event.date} · {summary(event)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string | number | null }) {
  if (value === null || value === '') return null
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  )
}

export function ObservationCard({
  event,
  href,
  onClose,
}: {
  event: TrackerAvalanche
  /** The observation's own page, or null when it lives on another center's site. */
  href: string | null
  onClose: () => void
}) {
  const by = [event.observer, event.organization, event.observerType].filter(Boolean).join(' · ')
  // The card opens under the rose, which can be below the fold of the side column.
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [event.id])
  return (
    <article
      ref={ref}
      className="flex flex-col gap-3 rounded-md border-2 border-foreground bg-card p-3"
    >
      <header className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-bold leading-tight">{event.location ?? 'Avalanche'}</h3>
          <p className="text-sm text-muted-foreground">
            {event.date}
            {event.zone ? ` · ${event.zone}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close observation"
          className="rounded px-2 text-lg leading-none hover:bg-muted"
        >
          ×
        </button>
      </header>
      {event.media.length > 0 && (
        <div className="flex gap-2 overflow-x-auto">
          {event.media.map((item) => (
            <a
              key={item.full}
              href={item.full}
              target="_blank"
              rel="noreferrer"
              className="shrink-0"
            >
              {/* NAC media hosts aren't in next/image's remote patterns. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.thumbnail}
                alt={item.caption}
                title={item.caption}
                loading="lazy"
                className="h-24 w-32 rounded object-cover"
              />
            </a>
          ))}
        </div>
      )}
      <dl className="grid grid-cols-3 gap-x-3 gap-y-2 text-sm">
        <Fact label="Aspect" value={event.aspect} />
        <Fact
          label="Elevation"
          value={event.elevation === null ? null : `${event.elevation.toLocaleString('en-US')}′`}
        />
        <Fact label="Number" value={event.count} />
        <Fact label="D size" value={event.dSize === null ? null : `D${event.dSize}`} />
        <Fact label="R size" value={event.rSize === null ? null : `R${event.rSize}`} />
        <Fact label="Trigger" value={decode(TRIGGERS, event.trigger)} />
        <Fact label="Type" value={decode(TYPES, event.type)} />
        <Fact label="Problem" value={event.problem} />
        <Fact label="Crown" value={event.depth === null ? null : `${event.depth} cm`} />
        <Fact label="Weak layer" value={decode(WEAK_LAYERS, event.weakLayer)} />
        <Fact label="Bed surface" value={decode(BED_SURFACES, event.bedSurface)} />
        <Fact
          label="Slope"
          value={event.slopeAngle === null ? null : `${Math.round(event.slopeAngle)}°`}
        />
      </dl>
      {event.comments && <p className="whitespace-pre-line text-sm">{event.comments}</p>}
      <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{by}</span>
        {href ? (
          <a href={href} className="font-medium text-primary underline">
            Open the full observation
          </a>
        ) : (
          <span className="italic">Full page lives on this center&apos;s own site</span>
        )}
      </footer>
    </article>
  )
}

export function AvalancheList({
  events,
  selectedId,
  onOpen,
}: {
  events: TrackerAvalanche[]
  selectedId: string | null
  onOpen: (id: string) => void
}) {
  if (events.length === 0) return <Empty>No avalanche observations in this range.</Empty>
  return (
    <ul className="max-h-[28rem] divide-y overflow-y-auto rounded-md border">
      {events.map((event) => (
        <li key={event.id}>
          <button
            type="button"
            aria-pressed={event.id === selectedId}
            onClick={() => onOpen(event.id)}
            className={cn(
              'flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted',
              event.id === selectedId && 'bg-secondary',
            )}
          >
            <span
              className="inline-block h-3 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: sizeClassOf(event.dSize).color }}
            />
            <span className="w-20 shrink-0 tabular-nums text-muted-foreground">
              {event.date.slice(5)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{event.location ?? 'Avalanche'}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {summary(event)}
                {event.zone ? ` · ${event.zone}` : ''}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
