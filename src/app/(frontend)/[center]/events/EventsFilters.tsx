'use client'

import { CheckboxFilter } from '@/components/filters/CheckboxFilter'
import { DateRangeFilter } from '@/components/filters/DateRangeFilter'
import { ModesOfTravelFilter } from '@/components/filters/ModesOfTravelFilter'
import { SearchFilter } from '@/components/filters/SearchFilter'
import { EventType } from '@/constants/eventTypes'
import type { StartDateBounds } from '@/utilities/queries/getStartDateBounds'
import { useEventQuickDateFilters } from '@/utilities/useEventQuickDateFilters'

export type FiltersEventGroup = { label: string; value: string }
export type FiltersEventTag = { label: string; value: string }

export const EventsFilters = ({
  startDate,
  endDate,
  dateBounds,
  types,
  groups,
  tags,
}: {
  types: EventType[]
  groups: FiltersEventGroup[]
  tags: FiltersEventTag[]
  startDate: string
  endDate: string
  dateBounds: StartDateBounds
}) => {
  const quickFilters = useEventQuickDateFilters()
  return (
    <>
      {/* With the heading's py-3, a 16px gap like the date buttons' */}
      <SearchFilter placeholder="Search events" className="pb-1" />
      {/* Remounted on a date change, so dates picked in the map view's bar show here too. */}
      <DateRangeFilter
        key={`${startDate}|${endDate}`}
        startDate={startDate}
        endDate={endDate}
        dateBounds={dateBounds}
        quickFilters={quickFilters}
        title="Filter by date"
        defaultOpen={true}
      />
      <CheckboxFilter title="Filter by type" urlParam="types" options={types} defaultOpen={true} />
      <CheckboxFilter title="Groups" urlParam="groups" options={groups} defaultOpen={true} />
      <CheckboxFilter title="Tags" urlParam="tags" options={tags} defaultOpen={true} />
      <ModesOfTravelFilter showBottomBorder={false} />
    </>
  )
}
