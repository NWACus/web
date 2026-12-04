// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// The few formatters every variant shares. Layout is deliberately not shared.
import { cn } from '@/utilities/ui'
import type { SummaryData } from './loadSummary'
import type { StationSummary } from './summary'

export type VariantProps = {
  data: SummaryData
  /** The stations left after the network filter, unsorted. */
  stations: StationSummary[]
  /** False when the data center isn't the site's own, so station links would 404. */
  linkStations: boolean
}

export const DASH = '–'

export function num(value: number | null | undefined, decimals = 0): string {
  if (value == null) return DASH
  return decimals > 0 ? value.toFixed(decimals) : String(Math.round(value))
}

export function elevation(feet: number | null): string {
  return feet == null ? '' : `${Math.round(feet).toLocaleString('en-US')}′`
}

export function hourLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hour12: true })
    .format(new Date(iso))
    .replace(' ', ' ')
}

export function byElevation(a: StationSummary, b: StationSummary): number {
  return (b.elevation ?? -Infinity) - (a.elevation ?? -Infinity) || a.name.localeCompare(b.name)
}

/** Stations under the zones they sit in, zones in the center's own order, empty zones dropped. */
export function groupByZone(
  stations: StationSummary[],
  zoneNames: string[],
): { zone: string; stations: StationSummary[] }[] {
  const names = [...zoneNames, ...stations.map((s) => s.zone)]
  return Array.from(new Set(names))
    .map((zone) => ({
      zone,
      stations: stations.filter((s) => s.zone === zone).sort(byElevation),
    }))
    .filter((group) => group.stations.length > 0)
}

/** Points the way the wind is blowing, so a west wind points east. */
export function WindArrow({ deg, className }: { deg: number | null; className?: string }) {
  if (deg === null) return null
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={cn('inline-block h-3.5 w-3.5 shrink-0', className)}
      style={{ transform: `rotate(${deg + 180}deg)` }}
    >
      <path d="M8 1 L12.5 9 H9.25 V15 H6.75 V9 H3.5 Z" fill="currentColor" />
    </svg>
  )
}

export function StationName({
  station,
  link,
  className,
}: {
  station: StationSummary
  link: boolean
  className?: string
}) {
  const label = (
    <>
      {station.name}{' '}
      <span className="font-normal text-muted-foreground">{elevation(station.elevation)}</span>
    </>
  )
  if (!link) return <span className={className}>{label}</span>
  return (
    <a href={station.href} className={cn('hover:underline', className)}>
      {label}
    </a>
  )
}
