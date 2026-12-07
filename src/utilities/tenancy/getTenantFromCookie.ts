import { isValidTenantSlug, ValidTenantSlug } from '@/utilities/tenancy/avalancheCenters'
import { parseCookies, type PayloadRequest } from 'payload'

/**
 * Returns the tenant slug from the 'payload-tenant' cookie.
 * The cookie stores a tenant slug string (e.g., 'nwac', 'sac').
 */
export function getTenantSlugFromCookie(headers: Headers): ValidTenantSlug | null {
  const cookies = parseCookies(headers)
  const selectedTenant = cookies.get('payload-tenant') || null

  if (selectedTenant && isValidTenantSlug(selectedTenant)) {
    return selectedTenant
  }

  return null
}

// Access checks and base filters share one req per request and run in parallel, so they share one lookup
const tenantIDLookups = new WeakMap<PayloadRequest, Promise<number | null>>()

/**
 * Returns the ID of the tenant selected by the 'payload-tenant' cookie, or null when no tenant is
 * selected or the slug has no tenant document.
 */
export function getTenantIDFromCookie(req: PayloadRequest): Promise<number | null> {
  const cached = tenantIDLookups.get(req)
  if (cached) {
    return cached
  }

  const lookup = lookUpTenantID(req)
  tenantIDLookups.set(req, lookup)
  // A failed lookup isn't kept, so the request's next check queries again
  lookup.catch(() => {
    if (tenantIDLookups.get(req) === lookup) tenantIDLookups.delete(req)
  })
  return lookup
}

async function lookUpTenantID(req: PayloadRequest): Promise<number | null> {
  const tenantSlug = getTenantSlugFromCookie(req.headers)
  if (!tenantSlug) {
    return null
  }

  const { docs } = await req.payload.find({
    collection: 'tenants',
    where: { slug: { equals: tenantSlug } },
    limit: 1,
    depth: 0,
    select: {},
    req,
  })

  return docs[0]?.id ?? null
}
