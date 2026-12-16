import { canUpdateTenant } from '@/collections/Tenants/access/canUpdateTenant'
import { isValidRelationship, relationshipID } from '@/utilities/relationships'
import type { TextField } from 'payload'

const tenantIdOf = (doc: unknown): number | null => {
  if (!doc || typeof doc !== 'object' || !('tenant' in doc)) return null
  const id = relationshipID(doc.tenant)
  return typeof id === 'number' ? id : null
}

// Not stored on Settings: reads and writes the center's own Tenant record, so both pages edit one name.
export const avalancheCenterNameField: TextField = {
  name: 'avalancheCenterName',
  label: 'Name',
  type: 'text',
  virtual: true,
  access: {
    update: async ({ req, doc, data }) => {
      const tenantId = tenantIdOf(doc) ?? tenantIdOf(data)
      return tenantId !== null && canUpdateTenant(req, tenantId)
    },
  },
  validate: (value: string | null | undefined) =>
    value === undefined || value === null || value.trim() !== '' || 'Name is required.',
  admin: {
    // Payload makes virtual fields read-only unless told otherwise; field access decides instead.
    readOnly: false,
    components: {
      Description:
        '@/collections/Settings/components/AvalancheCenterNameDescription#AvalancheCenterNameDescription',
    },
  },
  hooks: {
    afterRead: [
      async ({ data, req }) => {
        // Front-end reads populate the tenant, so this only queries in the admin.
        if (data && isValidRelationship(data.tenant)) return data.tenant.name
        const tenantId = tenantIdOf(data)
        if (tenantId === null) return undefined
        const tenant = await req.payload.findByID({
          collection: 'tenants',
          id: tenantId,
          select: { name: true },
          depth: 0,
          req,
        })
        return tenant?.name
      },
    ],
    // beforeChange, since a virtual field's value is gone from the saved doc by afterChange.
    beforeChange: [
      async ({ value, originalDoc, data, req }) => {
        const tenantId = tenantIdOf(originalDoc) ?? tenantIdOf(data)
        const name = typeof value === 'string' ? value.trim() : ''
        if (tenantId === null || name === '') return value

        const tenant = await req.payload.findByID({
          collection: 'tenants',
          id: tenantId,
          select: { name: true },
          depth: 0,
          req,
        })
        if (tenant?.name === name) return value

        await req.payload.update({
          collection: 'tenants',
          id: tenantId,
          data: { name },
          req,
          user: req.user,
          overrideAccess: false,
        })
        return name
      },
    ],
  },
}
