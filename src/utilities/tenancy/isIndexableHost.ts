// Loaded via middleware and tenancy helpers; keep imports relative to match tenants.ts.
import { ROOT_DOMAIN } from '../domain'
import {
  AVALANCHE_CENTERS,
  findCenterByDomain,
  isValidTenantSlug,
  type ValidTenantSlug,
} from './avalancheCenters'
import { TEMPLATE_TENANT_SLUG } from './isDirectoryCenter'
import { PRODUCTION_TENANTS } from './tenants'

export const NOINDEX_HEADER_VALUE = 'noindex, nofollow'

export interface IndexableHostOptions {
  productionTenants?: readonly ValidTenantSlug[]
  rootDomain?: string
  allowRootDomain?: boolean
}

function normalizeHost(host: string): string {
  return host
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, '') // strip port number (e.g. :3000)
    .replace(/^www\./, '') // treat www. and apex custom domains identically
}

/**
 * Whether search engines should index responses served from `host`.
 *
 * Only production custom domains of real centers (never `dvac` or placeholders under the root
 * domain) and the bare production root domain are indexable.
 */
export function isIndexableHost(
  host: string | null | undefined,
  options: IndexableHostOptions = {},
): boolean {
  if (!host) return false

  const {
    productionTenants = PRODUCTION_TENANTS,
    rootDomain = ROOT_DOMAIN,
    allowRootDomain = process.env.VERCEL_ENV === 'production',
  } = options

  const normalizedHost = normalizeHost(host)
  if (!normalizedHost) return false

  const normalizedRoot = normalizeHost(rootDomain)
  if (normalizedRoot && normalizedHost === normalizedRoot) {
    return allowRootDomain
  }
  if (normalizedRoot && normalizedHost.endsWith(`.${normalizedRoot}`)) {
    return false
  }

  const slug = findCenterByDomain(normalizedHost)
  if (!slug || slug === TEMPLATE_TENANT_SLUG) {
    return false
  }

  const storedDomain = normalizeHost(AVALANCHE_CENTERS[slug].customDomain)
  if (
    normalizedRoot &&
    (storedDomain === normalizedRoot || storedDomain.endsWith(`.${normalizedRoot}`))
  ) {
    return false
  }

  return productionTenants.includes(slug)
}

/** Whether a tenant itself may be indexed (never `dvac`, and only when in `productionTenants`). */
export function isIndexableTenant(
  slug: string,
  productionTenants: readonly ValidTenantSlug[] = PRODUCTION_TENANTS,
): boolean {
  return (
    slug !== TEMPLATE_TENANT_SLUG && isValidTenantSlug(slug) && productionTenants.includes(slug)
  )
}
