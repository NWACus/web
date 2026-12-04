'use client'

// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// Variant A with snowpacktracker.com layered on: the sheet picks the stations, and one Tracker
// tab charts them over 48 hours to 30 days beside the center's avalanche observations.
import { cn } from '@/utilities/ui'
import { useEffect, useState } from 'react'
import { Empty } from './chartKit'
import type { VariantProps } from './shared'
import type { TrackerData } from './tracker'
import { TrackerView } from './TrackerView'
import type { RangeKey, View } from './tracking'
import { MAX_TRACKED } from './tracking'
import { VariantA } from './VariantA'

const TABS: { view: View; label: string; detail: string }[] = [
  { view: 'sheet', label: 'Big Sheet', detail: '24 hours' },
  { view: 'tracker', label: 'Tracker', detail: 'weather and avalanches, 48 hours to 30 days' },
]

type Props = VariantProps & {
  view: View
  tracked: string[]
  tracker: TrackerData | null
  range: RangeKey
  observation: string | null
  setParams: (changes: Record<string, string | null>) => void
}

export function LayeredVariantA({
  view,
  tracked,
  tracker,
  range,
  observation,
  setParams,
  ...variantProps
}: Props) {
  // Held locally so a row lights up on click, before the URL round trip returns.
  const [local, setLocal] = useState(tracked)
  const trackedKey = tracked.join(',')
  useEffect(() => setLocal(trackedKey ? trackedKey.split(',') : []), [trackedKey])

  const { data } = variantProps
  const names = new Map([...data.stations, ...data.silent].map((s) => [s.key, s.name]))
  const commit = (next: string[]) => {
    setLocal(next)
    setParams({ track: next.join(',') })
  }
  const toggle = (key: string) => {
    if (local.includes(key)) commit(local.filter((k) => k !== key))
    else if (local.length < MAX_TRACKED) commit([...local, key])
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-bold">Tracking</span>
        {local.length === 0 && (
          <span className="text-muted-foreground">nothing yet. Click rows in the Big Sheet.</span>
        )}
        {local.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => toggle(key)}
            title="Stop tracking"
            className="rounded-full border bg-secondary px-3 py-0.5 hover:bg-muted"
          >
            {names.get(key) ?? key} <span aria-hidden>×</span>
          </button>
        ))}
        <span className="text-xs text-muted-foreground">
          {local.length} of {MAX_TRACKED}
        </span>
        <button
          type="button"
          onClick={() => setParams({ track: null })}
          className="text-xs text-primary underline"
        >
          Reset to suggested
        </button>
      </div>

      <div role="tablist" className="flex flex-wrap gap-1 border-b">
        {TABS.map((tab) => (
          <button
            key={tab.view}
            type="button"
            role="tab"
            aria-selected={view === tab.view}
            onClick={() =>
              setParams({ view: tab.view === 'sheet' ? null : tab.view, range: null, obs: null })
            }
            className={cn(
              '-mb-px rounded-t-md border border-b-0 px-4 py-2 text-sm',
              view === tab.view
                ? 'bg-primary font-semibold text-primary-foreground'
                : 'bg-card hover:bg-muted',
            )}
          >
            {tab.label} <span className="text-xs opacity-70">{tab.detail}</span>
          </button>
        ))}
      </div>

      {view === 'sheet' && <VariantA {...variantProps} tracked={local} onToggle={toggle} />}
      {view !== 'sheet' && !tracker && (
        <Empty>The tracker data could not be loaded. Try again shortly.</Empty>
      )}
      {view === 'tracker' && tracker && (
        <TrackerView
          data={tracker}
          initialRange={range}
          initialObservation={observation}
          linkObservations={variantProps.linkStations}
        />
      )}
    </div>
  )
}
