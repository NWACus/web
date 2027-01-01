import { seed } from '@/endpoints/seed'
import { InvalidSeedTenantsError } from '@/endpoints/seed/seedTenants'
import config from '@payload-config'
import { headers } from 'next/headers'
import { createLocalReq, getPayload } from 'payload'

export function createSeedRouteHandler(incremental: boolean) {
  return async function POST(): Promise<Response> {
    if (process.env.NODE_ENV === 'production') {
      return new Response('Not allowed.', { status: 403 })
    }

    const payload = await getPayload({ config })
    const requestHeaders = await headers()
    const { user } = await payload.auth({ headers: requestHeaders })

    if (!user) {
      return new Response('Action forbidden.', { status: 403 })
    }

    try {
      const payloadReq = await createLocalReq({ user }, payload)
      await seed({
        payload,
        req: payloadReq,
        incremental,
      })
      return Response.json({ success: true })
    } catch (e) {
      if (e instanceof InvalidSeedTenantsError) {
        return new Response(e.message, { status: 400 })
      }
      payload.logger.error(e)
      return new Response('Error seeding data.', { status: 500 })
    }
  }
}
