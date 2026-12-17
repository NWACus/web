'use client'

import { useTenant } from '@/providers/TenantProvider'
import { createQuickDateFilters } from '@/utilities/createQuickDateFilters'
import { centerTimezone } from '@/utilities/tenancy/avalancheCenters'
import { useMemo } from 'react'

/** Events quick date filters, with "today" in the center's timezone to match the events query. */
export function useEventQuickDateFilters() {
  const { tenant } = useTenant()
  const timeZone = centerTimezone(tenant?.slug ?? '')
  return useMemo(() => createQuickDateFilters('Past Events', timeZone), [timeZone])
}
