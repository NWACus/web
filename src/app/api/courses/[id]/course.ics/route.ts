import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { buildIcs, icsFilename, icsResponse } from '@/utilities/calendar/buildIcs'
import { courseToCalendarEntry } from '@/utilities/calendar/calendarEntry'
import { getURL } from '@/utilities/getURL'

type Args = { params: Promise<{ id: string }> }

export async function GET(request: Request, { params }: Args) {
  const { id } = await params
  // Digits only: course ids are integers, so anything else is a 404 before querying
  if (!/^\d+$/.test(id)) return new Response('Not found', { status: 404 })

  const payload = await getPayload({ config: configPromise })
  const { docs } = await payload.find({
    collection: 'courses',
    depth: 1,
    limit: 1,
    pagination: false,
    where: { and: [{ id: { equals: Number(id) } }, { _status: { equals: 'published' } }] },
  })
  const course = docs[0]
  if (!course) return new Response('Not found', { status: 404 })

  const body = buildIcs(courseToCalendarEntry(course), {
    origin: getURL(new URL(request.url).host),
    prodId: 'Courses',
  })

  return icsResponse(
    body,
    icsFilename(course.slug || course.title),
    'public, s-maxage=300, stale-while-revalidate=3600',
  )
}
