import { rebuildSoon } from '@/utilities/rebuildSoon'
import { unstable_cache } from 'next/cache'
import { getCourses, type GetCoursesParams, type GetCoursesResult } from './getCourses'

export const COURSES_CACHE_TAG = 'courses'

// `day` only keys the entry: with no dates, getCourses lists what hasn't ended as of now
const readCourses = unstable_cache(
  async (params: GetCoursesParams, _day: string) => {
    const result = await getCourses(params)
    // Throw rather than cache a failed read (docs/revalidation.md#never-cache-a-miss)
    if (result.error) throw new Error(result.error)
    return result
  },
  ['courses-block'],
  { tags: [COURSES_CACHE_TAG] },
)

/** The courses a statically rendered page lists, purged by any course or provider change. */
export async function getCachedCourses(params: GetCoursesParams): Promise<GetCoursesResult> {
  try {
    return await readCourses(params, new Date().toISOString().slice(0, 10))
  } catch (error) {
    await rebuildSoon(error)
    return {
      courses: [],
      hasMore: false,
      total: 0,
      error: 'Failed to load courses. Please reload the page or clear your filters.',
    }
  }
}
