'use client'

import { AffinityGroupsFilter } from '@/components/filters/AffinityGroupsFilter'
import { CheckboxFilter } from '@/components/filters/CheckboxFilter'
import { DateRangeFilter } from '@/components/filters/DateRangeFilter'
import { ModesOfTravelFilter } from '@/components/filters/ModesOfTravelFilter'
import { ProvidersFilter } from '@/components/filters/ProvidersFilter'
import { SearchFilter } from '@/components/filters/SearchFilter'
import { StatesFilter } from '@/components/filters/StatesFilter'
import { courseTypesData } from '@/constants/courseTypes'
import { QUICK_DATE_FILTERS_COURSES } from '@/constants/quickDateFilters'
import type { StartDateBounds } from '@/utilities/queries/getStartDateBounds'

export type FilterProvider = { label: string; value: string }
export type FilterState = { label: string; value: string }

export const CoursesFilters = ({
  startDate,
  endDate,
  dateBounds,
  states,
  providers,
}: {
  providers: FilterProvider[]
  states: FilterState[]
  startDate: string
  endDate: string
  dateBounds: StartDateBounds
}) => {
  return (
    <>
      <SearchFilter placeholder="Search courses" className="pb-3" />
      <DateRangeFilter
        startDate={startDate}
        endDate={endDate}
        dateBounds={dateBounds}
        quickFilters={QUICK_DATE_FILTERS_COURSES}
        title="Date Range"
        defaultOpen={true}
        titleClassName="text-lg"
      />
      <ModesOfTravelFilter titleClassName="text-lg" />
      <CheckboxFilter
        title="Course Type"
        urlParam="types"
        options={courseTypesData}
        titleClassName="text-lg"
      />
      <ProvidersFilter providers={providers} titleClassName="text-lg" />
      <StatesFilter states={states} titleClassName="text-lg" />
      <AffinityGroupsFilter showBottomBorder={false} titleClassName="text-lg" />
    </>
  )
}
