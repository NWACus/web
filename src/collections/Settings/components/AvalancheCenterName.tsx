import { TextInput } from '@payloadcms/ui'
import { FieldServerComponent } from 'payload'
import { formatAdminURL } from 'payload/shared'

export const AvalancheCenterName: FieldServerComponent = async ({ data, payload }) => {
  const { tenant: tenantId } = data

  let tenantName: string = '--'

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
  }

  return (
    <TextInput
      value={tenantName}
      path=""
      readOnly
      Label={<label className="field-label">Name</label>}
      Description={
        <p className="field-description field-description-description">
          Contact a super admin to change this under{' '}
          {typeof tenantId === 'number' ? (
            <a
              href={formatAdminURL({
                adminRoute: payload.config.routes.admin,
                path: `/collections/tenants/${tenantId}`,
              })}
            >
              Permissions → Avalanche Centers
            </a>
          ) : (
            'Permissions → Avalanche Centers'
          )}
          .
        </p>
      }
    />
  )
}
