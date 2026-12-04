'use client'

// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// The combined tracker: one time range drives the weather panels (hourly at 48 hours, daily
// beyond) and the avalanche rose beside them. Opening an observation marks its day on the charts.
import { useState } from 'react'
import { AvalancheList, ObservationCard, PileChooser, Rose, RoseLegend } from './AvalanchePanel'
import { Empty, Pick } from './chartKit'
import { SnowpackPanels } from './SnowpackTrackerView'
import { StormPanels } from './StormTrackerView'
import type { TrackerData } from './tracker'
import type { RangeKey } from './tracking'
import { RANGES } from './tracking'

// Shareable without a server round trip: everything these change is already on the page.
function writeUrl(changes: Record<string, string | null>) {
  const url = new URL(window.location.href)
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) url.searchParams.delete(key)
    else url.searchParams.set(key, value)
  }
  window.history.replaceState(null, '', url)
}

export function TrackerView({
  data,
  initialRange,
  initialObservation,
  linkObservations,
}: {
  data: TrackerData
  initialRange: RangeKey
  initialObservation: string | null
  /** False when the data is another center's, so observation pages would 404 here. */
  linkObservations: boolean
}) {
  const [rangeKey, setRangeKey] = useState<RangeKey>(initialRange)
  const [selectedId, setSelectedId] = useState<string | null>(
    data.avalanches.some((a) => a.id === initialObservation) ? initialObservation : null,
  )
  const [pile, setPile] = useState<string[]>([])

  const range = RANGES.find((r) => r.key === rangeKey) ?? RANGES[2]
  const from = data.days[Math.max(0, data.days.length - range.days)]
  const events = data.avalanches.filter((a) => a.date >= from)
  const selected = data.avalanches.find((a) => a.id === selectedId) ?? null
  const piled = pile.flatMap((id) => events.find((e) => e.id === id) ?? [])
  const total = events.reduce((sum, e) => sum + e.count, 0)
  const unplotted = events.filter((e) => e.elevation === null || !e.aspect).length

  const open = (id: string | null) => {
    setSelectedId(id)
    setPile([])
    writeUrl({ obs: id })
  }
  const pick = (ids: string[]) => {
    if (ids.length === 1) return open(ids[0])
    setSelectedId(null)
    setPile(ids)
    writeUrl({ obs: null })
  }
  const changeRange = (key: string) => {
    const next = RANGES.find((r) => r.key === key)
    if (!next) return
    setRangeKey(next.key)
    setPile([])
    writeUrl({ range: next.key === '30d' ? null : next.key })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-bold">Range</span>
        <Pick
          label="Range"
          options={RANGES.map((r) => ({ key: r.key, name: r.name }))}
          value={rangeKey}
          onChange={changeRange}
        />
        <span className="text-sm text-muted-foreground">
          {rangeKey === '48h'
            ? 'Hourly readings, every tracked station overlaid.'
            : 'One 5 AM to 5 AM summary per day, one station per panel.'}
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {rangeKey === '48h' ? (
            <StormPanels data={data} />
          ) : (
            <SnowpackPanels
              data={data}
              view={{ span: range.days, markDay: selected?.date ?? null }}
            />
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-3 [&>*]:shrink-0 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto">
          <div>
            <h3 className="text-sm font-bold">Avalanches, last {range.name}</h3>
            <p className="text-xs text-muted-foreground">
              {data.avalanchesUnavailable
                ? 'Avalanche observations are unavailable right now.'
                : `${events.length} ${events.length === 1 ? 'observation' : 'observations'}, ${total} ${total === 1 ? 'avalanche' : 'avalanches'} since ${from}`}
            </p>
          </div>
          {!data.avalanchesUnavailable && (
            <>
              <Rose events={events} selectedId={selectedId} pile={pile} onPick={pick} />
              <RoseLegend unplotted={unplotted} />
              {piled.length > 1 && <PileChooser events={piled} onOpen={open} />}
              {selected && (
                <ObservationCard
                  event={selected}
                  href={linkObservations ? `/observations/avalanches/${selected.id}` : null}
                  onClose={() => open(null)}
                />
              )}
              {selected && rangeKey !== '48h' && selected.date >= from && (
                <p className="text-xs italic text-muted-foreground">
                  The dark rule on each chart is {selected.date}, the day of this avalanche.
                </p>
              )}
              <AvalancheList events={events} selectedId={selectedId} onOpen={open} />
              <p className="text-xs text-muted-foreground">
                <strong>Warning:</strong> many avalanches happen in poor visibility or remote
                terrain and are never observed or reported.
              </p>
            </>
          )}
          {data.avalanchesUnavailable && <Empty>Try again shortly.</Empty>}
        </aside>
      </div>
    </div>
  )
}
