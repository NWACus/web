import { A3Banner } from '@/components/A3Banner'
import { BackgroundColorWrapper } from '@/components/BackgroundColorWrapper'
import { scopedFilters } from '@/components/courses/courseScope'
import type { CoursesBlock as CoursesBlockProps } from '@/payload-types'
import { toFilterQuery } from '@/utilities/filterQuery'
import { getCachedCourses } from '@/utilities/queries/getCachedCourses'
import { getCoursesStates } from '@/utilities/queries/getCoursesStates'
import { getProviders } from '@/utilities/queries/getProviders'
import { getCoursesStartDateBounds } from '@/utilities/queries/getStartDateBounds'
import { Suspense } from 'react'
import { CoursesBlockClient, CoursesFallback } from './Component.client'
import { resolveCourseScope } from './resolveCourseScope'

type Props = CoursesBlockProps & { isLayoutBlock: boolean }

async function getFilterOptions() {
  const [{ providers }, { states }, dateBounds] = await Promise.all([
    getProviders(),
    getCoursesStates(),
    getCoursesStartDateBounds(),
  ])
  return { providers, states, dateBounds }
}

/**
 * Lists A3 courses on a statically rendered page. The server renders the block's scope alone; the
 * reader's filters live in the URL, which only the browser reads (docs/revalidation.md#courses-block).
 */
/** The block's scope and the first page of it, or null when its scope can't be met. */
async function loadCoursesBlock(block: CoursesBlockProps) {
  const scope = await resolveCourseScope(block)
  if (!scope) return null
  const presets = scopedFilters(scope)
  const [initial, filterOptions] = await Promise.all([
    getCachedCourses(presets),
    block.showFilters ? getFilterOptions() : null,
  ])
  return { scope, initial, filterOptions, renderedQuery: toFilterQuery(presets) }
}

export async function CoursesBlockComponent({ isLayoutBlock, ...block }: Props) {
  const loaded = await loadCoursesBlock(block)
  if (!loaded) return null
  const clientProps = { prefix: block.paramPrefix ?? '', ...loaded }

  return (
    <BackgroundColorWrapper
      backgroundColor={block.backgroundColor ?? 'transparent'}
      isLayoutBlock={isLayoutBlock}
    >
      <div className="@container not-prose">
        <CoursesHeading heading={block.heading} />
        <A3Banner />
        {/* Next asks for a boundary around components that read the URL */}
        <Suspense fallback={<CoursesFallback {...clientProps} />}>
          <CoursesBlockClient {...clientProps} />
        </Suspense>
      </div>
    </BackgroundColorWrapper>
  )
}

const CoursesHeading = ({ heading }: { heading?: string | null }) =>
  heading ? <h2 className="text-2xl font-bold mb-4">{heading}</h2> : null
