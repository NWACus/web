'use client'

import { useDocumentInfo } from '@payloadcms/ui'

export const AvalancheCenterNameDescription = () => {
  const { docPermissions } = useDocumentInfo()
  const fields = docPermissions?.fields
  const permission = fields === true ? true : fields?.avalancheCenterName
  const canEdit = permission === true || permission?.update === true

  return (
    <p className="field-description field-description-description">
      {canEdit
        ? 'Changing this renames your center everywhere on the website, including the footer and page titles.'
        : 'Please contact an admin if you need to change this name.'}
    </p>
  )
}
