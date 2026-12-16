import { byGlobalRoleOrTenantIds } from '@/collections/Tenants/access/byGlobalRoleOrTenantIds'
import { TextInput } from '@payloadcms/ui'
import { FieldServerComponent, PayloadRequest } from 'payload'
import { formatAdminURL } from 'payload/shared'

const canUpdateTenant = async (req: PayloadRequest, tenantId: number): Promise<boolean> => {
  const access = await byGlobalRoleOrTenantIds('update')({ req })
  if (typeof access === 'boolean') return access
  const { totalDocs } = await req.payload.count({
    collection: 'tenants',
    where: { and: [access, { id: { equals: tenantId } }] },
  })
  return totalDocs > 0
}

export const AvalancheCenterName: FieldServerComponent = async ({ data, payload, req }) => {
  const { tenant: tenantId } = data

  let tenantName: string = '--'
  let editHref: string | null = null

  if (tenantId && typeof tenantId === 'number') {
    const tenant = await payload.findByID({
      collection: 'tenants',
      id: tenantId,
      select: {
        name: true,
      },
    })

    if (tenant) {
      tenantName = tenant.name
    }

    if (await canUpdateTenant(req, tenantId)) {
      editHref = formatAdminURL({
        adminRoute: payload.config.routes.admin,
        path: `/collections/tenants/${tenantId}`,
      })
    }
  }

  return (
    <TextInput
      value={tenantName}
      path=""
      readOnly
      Label={<label className="field-label">Name</label>}
      Description={
        <p className="field-description field-description-description">
          {editHref ? (
            <>
              Change this name on the <a href={editHref}>Avalanche Center record</a>.
            </>
          ) : (
            'Please contact an admin if you need to change this name.'
          )}
        </p>
      }
    />
  )
}
