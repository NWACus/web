// Loaded by next.config.ts, which can't resolve `@/` aliases: keep imports relative (eslint.config.mjs enforces it)
import { ROOT_DOMAIN } from '../domain'
import { AVALANCHE_CENTERS, findCenterByDomain, type ValidTenantSlug } from './avalancheCenters'
import { TEMPLATE_TENANT_SLUG } from './isDirectoryCenter'
import { validateProductionTenants } from './tenants'

export const NOINDEX_HEADER_VALUE = 'noindex, nofollow'

export interface IndexableHostOptions {
  productionTenants?: readonly ValidTenantSlug[]
  rootDomain?: string
  /** True only on Vercel Production; preview/dev/local deployments never allow indexing. */
  isProductionEnv?: boolean
}

export interface NoindexHeaderRule {
  source: string
  missing?: Array<{ type: 'host'; value: string }>
  headers: Array<{ key: string; value: string }>
}

function normalizeHost(host: string): string {
  return host
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, '') // strip port number (e.g. :3000)
    .replace(/^www\./, '') // treat www. and apex custom domains identically
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function isPlaceholderDomain(storedDomain: string, normalizedRoot: string): boolean {
  return (
    Boolean(normalizedRoot) &&
    (storedDomain === normalizedRoot || storedDomain.endsWith(`.${normalizedRoot}`))
  )
}

function resolveOptions(options: IndexableHostOptions) {
  return {
    productionTenants: options.productionTenants ?? validateProductionTenants(),
    rootDomain: options.rootDomain ?? (process.env.NEXT_PUBLIC_ROOT_DOMAIN || ROOT_DOMAIN),
    isProductionEnv: options.isProductionEnv ?? process.env.VERCEL_ENV === 'production',
  }
}

/**
 * Whether search engines should index responses served from `host`.
 *
 * Only production custom domains of real centers (never `dvac` or placeholders under the root
 * domain) and the bare production root domain are indexable, and only when `VERCEL_ENV === 'production'`.
 */
export function isIndexableHost(
  host: string | null | undefined,
  options: IndexableHostOptions = {},
): boolean {
  if (!host) return false

  const { productionTenants, rootDomain, isProductionEnv } = resolveOptions(options)
  if (!isProductionEnv) return false

  const normalizedHost = normalizeHost(host)
  if (!normalizedHost) return false

  const normalizedRoot = normalizeHost(rootDomain)
  if (normalizedRoot && normalizedHost === normalizedRoot) {
    return true
  }
  if (normalizedRoot && normalizedHost.endsWith(`.${normalizedRoot}`)) {
    return false
  }

  const slug = findCenterByDomain(normalizedHost)
  if (!slug || slug === TEMPLATE_TENANT_SLUG) {
    return false
  }

  const storedDomain = normalizeHost(AVALANCHE_CENTERS[slug].customDomain)
  if (isPlaceholderDomain(storedDomain, normalizedRoot)) {
    return false
  }

  return productionTenants.includes(slug)
}

/**
 * Build the `next.config.ts` `headers()` rule applying `X-Robots-Tag: noindex, nofollow` across
 * `/:path*` (including `/api/documents/file/*`, `/api/media/file/*`, `/api/sharedMedia/file/*`,
 * `/api/[center]/og`, `/embeds/*`, 404s, and 410s) on every non-indexable host.
 *
 * Live centers' `<slug>.<rootDomain>` subdomains are also skipped so their `308` redirects to
 * custom domains stay untagged.
 */
export function noindexHeaders(options: IndexableHostOptions = {}): NoindexHeaderRule[] {
  const { productionTenants, rootDomain, isProductionEnv } = resolveOptions(options)
  const headers = [{ key: 'X-Robots-Tag', value: NOINDEX_HEADER_VALUE }]

  if (!isProductionEnv) {
    return [{ source: '/:path*', headers }]
  }

  const normalizedRoot = normalizeHost(rootDomain)
  const skipPatterns = new Set<string>()

  if (normalizedRoot) {
    skipPatterns.add(`(?:www\\.)?${escapeRegex(normalizedRoot)}`)
  }

  for (const slug of productionTenants) {
    if (slug === TEMPLATE_TENANT_SLUG) continue

    const storedDomain = normalizeHost(AVALANCHE_CENTERS[slug].customDomain)
    if (!storedDomain || isPlaceholderDomain(storedDomain, normalizedRoot)) continue

    skipPatterns.add(`(?:www\\.)?${escapeRegex(storedDomain)}`)

    if (normalizedRoot) {
      skipPatterns.add(`${escapeRegex(slug)}\\.${escapeRegex(normalizedRoot)}`)
    }
  }

  const patterns = Array.from(skipPatterns)
  if (patterns.length === 0) {
    return [{ source: '/:path*', headers }]
  }

  return [
    {
      source: '/:path*',
      missing: [{ type: 'host', value: `(?:${patterns.join('|')})` }],
      headers,
    },
  ]
}
