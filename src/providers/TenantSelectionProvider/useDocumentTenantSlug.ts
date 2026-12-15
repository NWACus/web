'use client'

import { relationshipID } from '@/utilities/relationships'
import { useDocumentInfo } from '@payloadcms/ui'
import { useTenantSelection } from './index.client'

/**
 * The slug of the open document's center. A saved document's own center wins, because the
 * selector only catches up to it after a request; a new document has none, so the selector decides.
 */
export const useDocumentTenantSlug = (): string | undefined => {
  const { data } = useDocumentInfo()
  const { options, selectedTenantSlug } = useTenantSelection()
  const savedTenantId = relationshipID(data?.tenant)
  const savedTenant =
    savedTenantId === undefined ? undefined : options.find((option) => option.id === savedTenantId)

  return savedTenant?.value ?? selectedTenantSlug
}
