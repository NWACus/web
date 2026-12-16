export type FilterOption = { label: string; value: string }

export const COURSE_FACETS = [
  'types',
  'providers',
  'states',
  'affinityGroups',
  'modesOfTravel',
] as const

export type CourseFacet = (typeof COURSE_FACETS)[number]

/** The options a Courses block limits each facet to. A facet it doesn't limit is left out. */
export type CourseScope = Partial<Record<CourseFacet, FilterOption[]>>

/**
 * The facet filters a Courses block always sends: the reader's picks within its scope, or the whole
 * scope when they picked nothing in it. A hand-edited URL can't widen the scope.
 */
export const scopedFilters = (
  scope: CourseScope,
  readerPicks: (facet: CourseFacet) => string | null = () => null,
): Record<string, string> =>
  Object.fromEntries(
    COURSE_FACETS.flatMap((facet) => {
      const options = scope[facet]
      if (!options?.length) return []
      const values = options.map((option) => option.value)
      const picked = (readerPicks(facet) ?? '').split(',').filter((v) => values.includes(v))
      return [[facet, (picked.length ? picked : values).join(',')]]
    }),
  )
