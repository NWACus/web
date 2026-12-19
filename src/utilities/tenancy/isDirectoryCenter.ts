import { isValidTenantSlug } from './avalancheCenters'
import { PRODUCTION_TENANTS } from './tenants'

/** The template tenant, never a real center, so it stays off the directory even in PRODUCTION_TENANTS. */
export const TEMPLATE_TENANT_SLUG = 'dvac'

/**
 * Whether a tenant belongs in the root landing page's center directory. Local dev has no
 * PRODUCTION_TENANTS, so every seeded center stands in; anywhere it is set, it decides.
 */
export function isDirectoryCenter(
  slug: string,
  productionTenants: readonly string[] = PRODUCTION_TENANTS,
): boolean {
  if (slug === TEMPLATE_TENANT_SLUG || !isValidTenantSlug(slug)) {
    return false
  }
  return productionTenants.length === 0 || productionTenants.includes(slug)
}
