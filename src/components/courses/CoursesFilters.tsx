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
import { affinityGroupOptions } from '@/fields/affinityGroupField'
import { modeOfTravelOptions } from '@/fields/modeOfTravelField'
import type { StartDateBounds } from '@/utilities/queries/getStartDateBounds'
import type { CourseFacet, CourseScope, FilterOption } from './courseScope'

export type FilterProvider = FilterOption
export type FilterState = FilterOption

/** A scoped facet offers only its scope's options, and none at all when there's one to pick. */
const facetOptions = (scope: CourseScope, facet: CourseFacet, all: FilterOption[]) => {
  const scoped = scope[facet]
  if (!scoped) return all
  return scoped.length > 1 ? scoped : []
}

export const CoursesFilters = ({
  startDate,
  endDate,
  dateBounds,
  states,
  providers,
  scope = {},
}: {
  providers: FilterProvider[]
  states: FilterState[]
  startDate: string
  endDate: string
  dateBounds: StartDateBounds
  /** Options a Courses block is limited to, by facet. */
  scope?: CourseScope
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
      <ModesOfTravelFilter
        options={facetOptions(scope, 'modesOfTravel', modeOfTravelOptions)}
        titleClassName="text-lg"
      />
      <CheckboxFilter
        title="Course Type"
        urlParam="types"
        options={facetOptions(scope, 'types', courseTypesData)}
        titleClassName="text-lg"
      />
      <ProvidersFilter
        providers={facetOptions(scope, 'providers', providers)}
        titleClassName="text-lg"
      />
      <StatesFilter states={facetOptions(scope, 'states', states)} titleClassName="text-lg" />
      <AffinityGroupsFilter
        options={facetOptions(scope, 'affinityGroups', affinityGroupOptions)}
        showBottomBorder={false}
        titleClassName="text-lg"
      />
    </>
  )
}
