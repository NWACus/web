'use client'

import {
  setFiltersDrawerOpen,
  useFiltersDrawerOpen,
} from '@/components/EventsMap/filtersDrawerOpen'
import { MobileFiltersDrawer } from '@/components/filters/MobileFiltersDrawer'
import { EventType } from '@/constants/eventTypes'
import { useFiltersTotalContext } from '@/contexts/FiltersTotalContext'
import type { StartDateBounds } from '@/utilities/queries/getStartDateBounds'
import { EventsFilters, FiltersEventGroup, FiltersEventTag } from './EventsFilters'

type Props = {
  types: EventType[]
  groups: FiltersEventGroup[]
  tags: FiltersEventTag[]
  hasActiveFilters: boolean
  startDate: string
  endDate: string
  dateBounds: StartDateBounds
}

export const EventsMobileFilters = ({
  types,
  groups,
  tags,
  hasActiveFilters,
  startDate,
  endDate,
  dateBounds,
}: Props) => {
  const { total } = useFiltersTotalContext()
  // Shared so the phone map view's floating Filters button opens this same drawer.
  const open = useFiltersDrawerOpen()

  return (
    <MobileFiltersDrawer
      docLabel="events"
      docCount={total}
      hasActiveFilters={hasActiveFilters}
      open={open}
      onOpenChange={setFiltersDrawerOpen}
      // With the search box's own pt-1, a 16px gap like the date buttons'
      bodyClassName="pt-3"
    >
      <EventsFilters
        startDate={startDate}
        endDate={endDate}
        dateBounds={dateBounds}
        types={types}
        groups={groups}
        tags={tags}
      />
    </MobileFiltersDrawer>
  )
}
