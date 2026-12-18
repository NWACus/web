import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from 'payload'

import type { Provider } from '@/payload-types'
import { COURSES_CACHE_TAG } from '@/utilities/queries/getCachedCourses'
import { revalidatePath, revalidateTag } from 'next/cache'

async function revalidate() {
  revalidatePath('/embeds/providers')
}

export const revalidateProvider: CollectionAfterChangeHook<Provider> = async ({
  doc,
  previousDoc,
  req: { context },
}) => {
  if (context.disableRevalidate) return

  if (doc._status === 'published') await revalidate()
  // Course rows show the provider, and a Courses block can be limited to it
  if (doc._status === 'published' || previousDoc?._status === 'published') {
    revalidateTag(COURSES_CACHE_TAG)
  }
}

export const revalidateProviderDelete: CollectionAfterDeleteHook<Provider> = async ({
  req: { context },
}) => {
  if (context.disableRevalidate) return

  await revalidate()
  revalidateTag(COURSES_CACHE_TAG)
}
