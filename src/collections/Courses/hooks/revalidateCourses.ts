import type { Course } from '@/payload-types'
import { COURSES_CACHE_TAG } from '@/utilities/queries/getCachedCourses'
import { revalidateTag } from 'next/cache'
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from 'payload'

// Courses have no tenant, so a change purges every page with a Courses block
export const revalidateCourses: CollectionAfterChangeHook<Course> = ({
  doc,
  previousDoc,
  req: { context },
}) => {
  if (context.disableRevalidate) return
  if (doc._status === 'published' || previousDoc?._status === 'published') {
    revalidateTag(COURSES_CACHE_TAG)
  }
}

export const revalidateCoursesDelete: CollectionAfterDeleteHook<Course> = ({
  req: { context },
}) => {
  if (context.disableRevalidate) return
  revalidateTag(COURSES_CACHE_TAG)
}
