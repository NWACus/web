/**
 * Product metadata — issued, expires, author — side by side with a rule before each, matching the
 * legacy widget's `ProductHeader`. Stacks below md, as the widget's columns did. Like the widget,
 * the values carry the emphasis and the labels sit small and muted above them, in AvyWeb's title
 * case rather than the widget's uppercase.
 *
 * Rendered as a plain block (no Card) so it composes inside the all-zones listing and the weather
 * section. Times are in the avalanche center's timezone (from the NAC metadata), with its
 * abbreviation, and the viewer's local time follows when their timezone disagrees.
 */
import { ZonedDateTime } from '@/components/ZonedDateTime'
import type { Forecast, Summary } from '@/services/nac/model/forecast'
import { formatDateTime } from '@/utilities/formatDateTime'
import type { ReactNode } from 'react'

interface ForecastHeaderProps {
  forecast: Pick<Forecast | Summary, 'published_time' | 'expires_time' | 'author'>
  timezone: string | null | undefined
}

/** The widget's date with a spaced time, e.g. "Sunday, April 5, 2026 - 6:19 AM"; the zone is appended. */
const DATE_FORMAT = 'EEEE, MMMM d, yyyy - h:mm a'

function formatInZone(iso: string | null, timezone: string | null | undefined): ReactNode {
  if (!iso) return null
  const date = new Date(iso)
  if (isNaN(date.getTime())) return null
  if (!timezone) return formatDateTime(iso, timezone, DATE_FORMAT)
  return <ZonedDateTime dateTime={iso} timeZone={timezone} format={DATE_FORMAT} />
}

interface MetaItem {
  label: string
  value: ReactNode
}

function hasValue(item: MetaItem): item is { label: string; value: NonNullable<ReactNode> } {
  return Boolean(item.value)
}

export function ForecastHeader({ forecast, timezone }: ForecastHeaderProps) {
  const items = [
    { label: 'Issued', value: formatInZone(forecast.published_time, timezone) },
    { label: 'Expires', value: formatInZone(forecast.expires_time, timezone) },
    { label: 'Author', value: forecast.author },
  ].filter(hasValue)

  if (items.length === 0) return null

  return (
    <dl className="flex flex-col gap-2 md:flex-row md:gap-[30px] printWide:flex-row printWide:gap-[30px]">
      {items.map(({ label, value }) => (
        <div key={label} className="border-l-[1.5px] py-2 pl-8 md:flex-1 printWide:flex-1">
          <dt className="mb-1 text-[0.8rem] font-semibold text-muted-foreground">{label}</dt>
          <dd className="text-base text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
