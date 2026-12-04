import type { BasePayload, CollectionAfterChangeHook, CollectionAfterDeleteHook } from 'payload'

import { resolveTenant } from '@/utilities/tenancy/resolveTenant'
import { revalidatePath } from 'next/cache'

import type { Event } from '@/payload-types'
import { revalidateDocumentReferences } from '@/utilities/revalidateDocumentReferences'

const revalidate = async ({
  docId,
  slug,
  tenantSlug,
  payload,
}: {
  docId: number
  slug?: string | null
  tenantSlug: string
  payload: BasePayload
}) => {
  if (slug) {
    const preRewritePath = `/events/${slug}`
    const eventRewritePath = `/${tenantSlug}${preRewritePath}`
    const paths = [
      preRewritePath,
      eventRewritePath,
      `${preRewritePath}/event.ics`,
      `${eventRewritePath}/event.ics`,
    ]

    payload.logger.info(`Revalidating paths: ${paths.join(', ')}`)

    paths.forEach((path) => revalidatePath(path))
  }

  await revalidateDocumentReferences({ collection: 'events', id: docId })
}

export const revalidateEvent: CollectionAfterChangeHook<Event> = async ({
  doc,
  previousDoc,
  req: { payload, context },
}) => {
  if (context.disableRevalidate) return

  const tenant = await resolveTenant(doc.tenant)

  if (doc._status === 'published') {
    await revalidate({ docId: doc.id, slug: doc.slug, tenantSlug: tenant.slug, payload })
  }

  // If the event was previously published, and it is no longer published or the slug has changed
  // we need to revalidate the old path
  if (
    previousDoc._status === 'published' &&
    (doc._status !== 'published' || previousDoc.slug !== doc.slug)
  ) {
    payload.logger.info('Revalidating old event')
    await revalidate({ docId: doc.id, slug: previousDoc.slug, tenantSlug: tenant.slug, payload })
  }
}

export const revalidateEventDelete: CollectionAfterDeleteHook<Event> = async ({
  doc,
  req: { payload, context },
}) => {
  if (context.disableRevalidate) return

  const tenant = await resolveTenant(doc.tenant)

  await revalidate({ docId: doc.id, slug: doc.slug, tenantSlug: tenant.slug, payload })
}
