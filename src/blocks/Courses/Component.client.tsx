'use client'

import { CoursesFilters } from '@/components/courses/CoursesFilters'
import {
  COURSE_FILTER_KEYS,
  CoursesList,
  StaticCoursesList,
} from '@/components/courses/CoursesList'
import { COURSE_FACETS, type CourseScope, scopedFilters } from '@/components/courses/courseScope'
import { FilterParamsProvider, useFilterParamKey } from '@/components/filters/FilterParamsContext'
import { MobileFiltersDrawer } from '@/components/filters/MobileFiltersDrawer'
import { SearchResultsSummary } from '@/components/filters/SearchResultsSummary'
import { SEARCH_PARAM } from '@/constants/search'
import { FiltersTotalProvider, useFiltersTotalContext } from '@/contexts/FiltersTotalContext'
import type { GetCoursesResult } from '@/utilities/queries/getCourses'
import type { StartDateBounds } from '@/utilities/queries/getStartDateBounds'
import { Loader2 } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useSyncExternalStore } from 'react'

type FilterOptions = {
  providers: { label: string; value: string }[]
  states: { label: string; value: string }[]
  dateBounds: StartDateBounds
}

type Props = {
  prefix: string
  scope: CourseScope
  initial: GetCoursesResult
  renderedQuery: string
  /** Null when the block's filters are off. */
  filterOptions: FilterOptions | null
}

const ACTIVE_FILTER_KEYS = [...COURSE_FACETS, 'startDate', 'endDate', SEARCH_PARAM]

const subscribe = () => () => {}

/**
 * False while hydrating: a static page renders with no URL params, so the list and filters, which
 * read them, only render once the browser can (docs/revalidation.md#courses-block).
 */
const useHydrated = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )

export const CoursesBlockClient = (props: Props) =>
  useHydrated() ? <CoursesBlockBody {...props} /> : <CoursesFallback {...props} />

// Before scripts load, a shared link with filters shows the loading state, not the scope's list.
// `<` is escaped so a stored prefix can't close the script tag.
const hideListScript = (keys: string[]) =>
  `(function(s){var p=new URLSearchParams(location.search);if(${JSON.stringify(keys).replace(/</g, '\\u003c')}.some(function(k){return p.get(k)}))s.parentElement.setAttribute('data-filtered','')})(document.currentScript)`

/** What the static render and hydration show: the scope's first page. */
export const CoursesFallback = ({ prefix, initial, filterOptions }: Props) => (
  <div className="flex gap-6">
    <div className="group flex-1 min-w-0" suppressHydrationWarning>
      {filterOptions && (
        <script
          dangerouslySetInnerHTML={{
            __html: hideListScript(COURSE_FILTER_KEYS.map((key) => `${prefix}${key}`)),
          }}
        />
      )}
      <div className="group-data-[filtered]:hidden">
        <StaticCoursesList courses={initial.courses} />
      </div>
      <div className="hidden group-data-[filtered]:flex justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    </div>
    {filterOptions && <div className="hidden @3xl:block w-80 shrink-0" />}
  </div>
)

const CoursesBlockBody = ({ prefix, initial, ...props }: Props) => (
  <FilterParamsProvider prefix={prefix}>
    <FiltersTotalProvider initialTotal={initial.total}>
      {props.filterOptions ? (
        <FilterableCourses initial={initial} {...props} filterOptions={props.filterOptions} />
      ) : (
        <ScopedCourses initial={initial} {...props} />
      )}
    </FiltersTotalProvider>
  </FilterParamsProvider>
)

type BodyProps = Omit<Props, 'prefix' | 'filterOptions'>

/** Filters off: the scope alone, whatever the URL says. */
const ScopedCourses = ({ scope, initial, renderedQuery }: BodyProps) => (
  <CoursesList
    initialCourses={initial.courses}
    initialHasMore={initial.hasMore}
    initialError={initial.error}
    filters={scopedFilters(scope)}
    renderedQuery={renderedQuery}
    urlFilters={false}
  />
)

const FilterableCourses = ({
  scope,
  initial,
  renderedQuery,
  filterOptions,
}: BodyProps & { filterOptions: FilterOptions }) => {
  const searchParams = useSearchParams()
  const paramKey = useFilterParamKey()
  const readParam = (key: string) => searchParams.get(paramKey(key))

  const filters = (
    <CoursesFilters
      startDate={readParam('startDate') ?? ''}
      endDate={readParam('endDate') ?? ''}
      dateBounds={filterOptions.dateBounds}
      providers={filterOptions.providers}
      states={filterOptions.states}
      scope={scope}
    />
  )

  return (
    <div className="flex gap-6">
      <div className="flex-1 min-w-0">
        <CoursesDrawer hasActiveFilters={ACTIVE_FILTER_KEYS.some(readParam)}>
          {filters}
        </CoursesDrawer>
        <SearchResultsSummary docLabel="courses" docLabelSingular="course" className="mb-4" />
        <CoursesList
          initialCourses={initial.courses}
          initialHasMore={initial.hasMore}
          initialError={initial.error}
          filters={scopedFilters(scope, readParam)}
          renderedQuery={renderedQuery}
        />
      </div>
      <aside className="hidden @3xl:block w-80 shrink-0">
        <div className="sticky top-2.5 max-h-[calc(100dvh-1.25rem)] overflow-y-auto [scrollbar-gutter:stable] -mx-1 px-1">
          {filters}
        </div>
      </aside>
    </div>
  )
}

/** Below the block's own `@3xl` width, where the sidebar would squeeze the list. */
const CoursesDrawer = ({
  hasActiveFilters,
  children,
}: {
  hasActiveFilters: boolean
  children: React.ReactNode
}) => {
  const { total } = useFiltersTotalContext()
  return (
    <div className="@3xl:hidden mb-4">
      <MobileFiltersDrawer
        docLabel="courses"
        docCount={total}
        hasActiveFilters={hasActiveFilters}
        bodyClassName="pt-3"
      >
        {children}
      </MobileFiltersDrawer>
    </div>
  )
}
