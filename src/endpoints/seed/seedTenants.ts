import {
  isValidTenantSlug,
  VALID_TENANT_SLUGS,
  type ValidTenantSlug,
} from '@/utilities/tenancy/avalancheCenters'

export const DEFAULT_SEED_TENANTS = ['dvac', 'nwac', 'sac', 'snfac'] as const

export class InvalidSeedTenantsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidSeedTenantsError'
  }
}

/**
 * Resolve a `SEED_TENANTS` spec (comma-separated slugs and/or `"default"`) into an ordered,
 * deduplicated list of valid tenant slugs from `AVALANCHE_CENTERS`.
 *
 * When omitted or blank, returns the default 4-tenant CI/E2E matrix (`dvac`, `nwac`, `sac`, `snfac`).
 */
export function resolveSeedTenants(spec?: string | null): ValidTenantSlug[] {
  if (spec == null || spec.trim() === '') {
    return [...DEFAULT_SEED_TENANTS]
  }

  const tokens = spec
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean)

  if (tokens.length === 0) {
    throw new InvalidSeedTenantsError(
      `Invalid SEED_TENANTS value "${spec}". Use "default" or any center slug from AVALANCHE_CENTERS (${VALID_TENANT_SLUGS.join(', ')}).`,
    )
  }

  const seen = new Set<ValidTenantSlug>()
  const resolved: ValidTenantSlug[] = []

  const add = (slug: ValidTenantSlug) => {
    if (!seen.has(slug)) {
      seen.add(slug)
      resolved.push(slug)
    }
  }

  for (const token of tokens) {
    if (token === 'default') {
      for (const slug of DEFAULT_SEED_TENANTS) {
        add(slug)
      }
    } else if (isValidTenantSlug(token)) {
      add(token)
    } else {
      throw new InvalidSeedTenantsError(
        `Unknown SEED_TENANTS entry "${token}". Use "default" or any center slug from AVALANCHE_CENTERS (${VALID_TENANT_SLUGS.join(', ')}).`,
      )
    }
  }

  return resolved
}
