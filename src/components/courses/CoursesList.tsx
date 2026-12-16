'use client'

import { CoursePreviewSmallRow } from '@/components/CoursePreviewSmallRow'
import { useFilterParamKey } from '@/components/filters/FilterParamsContext'
import { InfiniteList } from '@/components/InfiniteList'
import { SEARCH_PARAM } from '@/constants/search'
import type { Course } from '@/payload-types'
import type { GetCoursesResult } from '@/utilities/queries/getCourses'
import { useSearchParams } from 'next/navigation'

export const COURSE_FILTER_KEYS = [
  'types',
  'providers',
  'states',
  'affinityGroups',
  'modesOfTravel',
  'startDate',
  'endDate',
  SEARCH_PARAM,
] as const

const coursesOf = (result: GetCoursesResult) => result.courses

const CourseRow = ({ course, highlight }: { course: Course; highlight?: string | null }) => (
  <div className="py-4">
    <CoursePreviewSmallRow doc={course} titleClassName="text-xl" highlight={highlight} />
  </div>
)

const LIST_CLASS_NAME = 'flex flex-col divide-y'

/** The first page as plain rows, for a static render that can't read the URL's filters. */
export const StaticCoursesList = ({ courses }: { courses: Course[] }) => (
  <div className={LIST_CLASS_NAME}>
    {courses.map((course) => (
      <CourseRow key={course.id} course={course} />
    ))}
  </div>
)

interface CoursesListProps {
  initialCourses: Course[]
  initialHasMore: boolean
  initialError?: string
  /** Filters set by the page rather than read from its URL, such as a block's scope. */
  filters?: Record<string, string>
  /** See `InfiniteList`'s `renderedQuery`. */
  renderedQuery?: string
  /** Whether the reader's filters in the URL apply; off for a block without filters. */
  urlFilters?: boolean
}

export const CoursesList = ({
  initialCourses,
  initialHasMore,
  initialError,
  filters,
  renderedQuery,
  urlFilters = true,
}: CoursesListProps) => {
  const paramKey = useFilterParamKey()
  const search = useSearchParams().get(paramKey(SEARCH_PARAM))
  return (
    <InfiniteList
      initialItems={initialCourses}
      initialHasMore={initialHasMore}
      initialError={initialError}
      endpoint="/api/courses/list"
      filterKeys={urlFilters ? COURSE_FILTER_KEYS : []}
      filters={filters}
      renderedQuery={renderedQuery}
      itemsOf={coursesOf}
      itemsLabel="courses"
      className={LIST_CLASS_NAME}
      renderItem={(course) => <CourseRow key={course.id} course={course} highlight={search} />}
    />
  )
}
