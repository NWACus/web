import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { buildIcs, icsFilename, icsResponse } from '@/utilities/calendar/buildIcs'
import { eventToCalendarEntry } from '@/utilities/calendar/calendarEntry'
import { getURL } from '@/utilities/getURL'
import { getHostnameFromTenant } from '@/utilities/tenancy/getHostnameFromTenant'

export const dynamic = 'force-static'
export const dynamicParams = true
export const revalidate = 3600 // Next.js requires a static literal here; revalidateEvent purges on edit

type Args = { params: Promise<{ center: string; slug: string }> }

export async function GET(_request: Request, { params }: Args) {
  const { center, slug } = await params
  const payload = await getPayload({ config: configPromise })

  const { docs } = await payload.find({
    collection: 'events',
    depth: 1,
    limit: 1,
    pagination: false,
    where: {
      and: [
        { 'tenant.slug': { equals: center } },
        { slug: { equals: slug } },
        { _status: { equals: 'published' } },
      ],
    },
  })
  const event = docs[0]
  if (!event || typeof event.tenant !== 'object') {
    return new Response('Not found', { status: 404 })
  }

  const body = buildIcs(eventToCalendarEntry(event), {
    origin: getURL(getHostnameFromTenant(event.tenant)),
    prodId: event.tenant.slug.toUpperCase(),
  })

  return icsResponse(body, icsFilename(slug))
}
