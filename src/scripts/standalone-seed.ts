import { resolveSeedTenants } from '../endpoints/seed/seedTenants'

// Validate before booting Payload so a typo fails fast without touching dev.db.
resolveSeedTenants(process.env.SEED_TENANTS)

const { default: configPromise } = await import('@payload-config')
const { createLocalReq, getPayload } = await import('payload')
const { seed } = await import('../endpoints/seed')

const payload = await getPayload({ config: configPromise })
const payloadReq = await createLocalReq({}, payload)

await seed({ payload, req: payloadReq, incremental: false })
