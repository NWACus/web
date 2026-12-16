import { byGlobalRoleOrTenantIds } from '@/collections/Tenants/access/byGlobalRoleOrTenantIds'
import type { PayloadRequest } from 'payload'

/** Whether the request's user may update this one tenant, by the Tenants collection's own rule. */
export const canUpdateTenant = async (req: PayloadRequest, tenantId: number): Promise<boolean> => {
  const access = await byGlobalRoleOrTenantIds('update')({ req })
  if (typeof access === 'boolean') return access
  const { totalDocs } = await req.payload.count({
    collection: 'tenants',
    where: { and: [access, { id: { equals: tenantId } }] },
    req,
  })
  return totalDocs > 0
}
