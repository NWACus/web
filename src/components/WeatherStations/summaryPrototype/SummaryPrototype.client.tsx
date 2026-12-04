'use client'

// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// Three variants of a per-center 24-hour station summary, switchable via `?variant=`, on the
// throwaway route /weather/stations/summary-prototype.
import type { PrototypeVariant } from '@/components/PrototypeSwitcher'
import { PrototypeSwitcher } from '@/components/PrototypeSwitcher'
import { sourceLabel } from '@/services/snowobs/stationMap/format'
import { cn } from '@/utilities/ui'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { ReactNode } from 'react'
import { useTransition } from 'react'
import { LayeredVariantA } from './LayeredVariantA'
import type { SummaryData, SummaryResult } from './loadSummary'
import type { TrackerData } from './tracker'
import type { RangeKey, View } from './tracking'
import { defaultNetwork, inNetwork } from './tracking'
import { name as nameA } from './VariantA'
import { VariantB, name as nameB } from './VariantB'
import { VariantC, name as nameC } from './VariantC'

export const VARIANTS: PrototypeVariant[] = [
  { key: 'A', name: nameA },
  { key: 'B', name: nameB },
  { key: 'C', name: nameC },
]

export type CenterOption = { slug: string; name: string }

type Props = {
  result: SummaryResult
  routeCenter: string
  centers: CenterOption[]
  variant: string
  network: string | undefined
  view: View
  tracked: string[]
  /** Loaded only for variant A's tracker tabs; null there means the load failed. */
  tracker: TrackerData | null
  range: RangeKey
  observation: string | null
}

function useParamSetter(): [(changes: Record<string, string | null>) => void, boolean] {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()
  const set = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) params.delete(key)
      else params.set(key, value)
    }
    startTransition(() => router.replace(`${pathname}?${params.toString()}`, { scroll: false }))
  }
  return [set, pending]
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'rounded-md border px-3 py-1.5 text-sm',
        active ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted',
      )}
    >
      {children}
    </button>
  )
}

function windowLabel(data: SummaryData): string {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: data.timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
  return `${fmt.format(new Date(data.start))} to ${fmt.format(new Date(data.end))} ${data.timezoneLabel}`
}

function PrototypeStrip({
  result,
  routeCenter,
  centers,
  setParams,
}: {
  result: SummaryResult
  routeCenter: string
  centers: CenterOption[]
  setParams: (changes: Record<string, string | null>) => void
}) {
  return (
    <div className="flex flex-col gap-2 rounded-md border-2 border-dashed border-yellow-500 p-3 font-mono text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold">PROTOTYPE</span>
        <label className="flex items-center gap-2">
          Data from
          <select
            value={result.center}
            onChange={(e) =>
              setParams({
                as: e.target.value === routeCenter ? null : e.target.value,
                network: null,
              })
            }
            className="rounded border bg-background px-2 py-1"
          >
            {centers.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.slug.toUpperCase()} · {c.name}
              </option>
            ))}
          </select>
        </label>
        <span className="text-muted-foreground">
          (any AvyWeb center, inside this site&apos;s shell)
        </span>
      </div>
      {result.status === 'ready' && (
        <div className="text-muted-foreground">
          {result.stations.length} of {result.tracked} tracked stations reported ·{' '}
          {result.silent.length} silent · grouped by {result.groupedBy} · SnowObs {result.fetchMs}{' '}
          ms, {result.responseKb} KB · window {result.start} → {result.end}
        </div>
      )}
    </div>
  )
}

export function SummaryPrototype({
  result,
  routeCenter,
  centers,
  variant,
  network,
  view,
  tracked,
  tracker,
  range,
  observation,
}: Props) {
  const [setParams, pending] = useParamSetter()
  const current = VARIANTS.some((v) => v.key === variant) ? variant : 'A'
  const strip = (
    <PrototypeStrip
      result={result}
      routeCenter={routeCenter}
      centers={centers}
      setParams={setParams}
    />
  )

  if (result.status === 'unavailable') {
    return (
      <div className="container flex flex-col gap-4 pb-24">
        {strip}
        <h1 className="text-3xl font-bold sm:text-4xl">24-Hour Weather Station Summary</h1>
        <p className="text-muted-foreground">
          No station data for {result.center.toUpperCase()}: {result.reason}. In production this
          route would 404 for a center without the stations platform.
        </p>
        <PrototypeSwitcher variants={VARIANTS} current={current} />
      </div>
    )
  }

  const data = result
  const activeNetwork = network ?? defaultNetwork(data)
  const stations = inNetwork(data, network)
  const count = (source: string) => data.stations.filter((s) => s.source === source).length
  const props = { data, stations, linkStations: data.center === routeCenter }

  return (
    <div className="container flex flex-col gap-4 pb-24">
      {strip}
      <div className="prose dark:prose-invert max-w-none">
        <h1 className="mb-1 text-3xl font-bold sm:text-4xl">24-Hour Weather Station Summary</h1>
        <p className="my-0 text-lg">{windowLabel(data)}</p>
      </div>
      <p className="text-sm text-muted-foreground">
        These data are preliminary, automated and not quality controlled. Decisions about travel in
        avalanche terrain should be based on field observations, knowledge and experience.
      </p>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2" role="group" aria-label="Window">
          <Chip active={data.mode === '5am'} onClick={() => setParams({ window: null })}>
            5 AM to 5 AM
          </Chip>
          <Chip
            active={data.mode === 'now'}
            onClick={() => setParams({ window: 'now', date: null })}
          >
            Last 24 hours
          </Chip>
        </div>
        {data.mode === '5am' && (
          <div className="flex items-center gap-2">
            <Chip active={false} onClick={() => setParams({ date: data.prevDate })}>
              ← Previous
            </Chip>
            <input
              type="date"
              aria-label="Day ending"
              value={data.date}
              onChange={(e) => e.target.value && setParams({ date: e.target.value })}
              className="rounded-md border bg-card px-2 py-1.5 text-sm"
            />
            <button
              type="button"
              disabled={!data.nextDate}
              onClick={() => data.nextDate && setParams({ date: data.nextDate })}
              className="rounded-md border bg-card px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-40"
            >
              Next →
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Network">
          <Chip active={activeNetwork === 'all'} onClick={() => setParams({ network: 'all' })}>
            All networks ({data.stations.length})
          </Chip>
          {data.sources.map((source) => (
            <Chip
              key={source}
              active={activeNetwork === source}
              onClick={() => setParams({ network: source })}
            >
              {sourceLabel(source === 'mesowest' ? 'synoptic-data' : source)} ({count(source)})
            </Chip>
          ))}
        </div>
      </div>

      <div aria-busy={pending} className={cn('transition-opacity', pending && 'opacity-50')}>
        {stations.length === 0 ? (
          <p className="text-muted-foreground">
            No station on this network reported in this window.
          </p>
        ) : (
          <>
            {current === 'A' && (
              <LayeredVariantA
                {...props}
                view={view}
                tracked={tracked}
                tracker={tracker}
                range={range}
                observation={observation}
                setParams={setParams}
              />
            )}
            {current === 'B' && <VariantB {...props} />}
            {current === 'C' && <VariantC {...props} />}
          </>
        )}
      </div>

      {data.silent.length > 0 && (
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">
            {data.silent.length} tracked stations sent nothing in this window
          </summary>
          <p className="mt-2">{data.silent.map((s) => s.name).join(' · ')}</p>
        </details>
      )}
      <PrototypeSwitcher variants={VARIANTS} current={current} />
    </div>
  )
}
