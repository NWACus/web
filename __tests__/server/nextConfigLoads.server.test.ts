/**
 * @jest-environment node
 */

import { execFileSync } from 'node:child_process'

import { AVALANCHE_CENTERS, isValidTenantSlug } from '@/utilities/tenancy/avalancheCenters'
import type { NoindexHeaderRule } from '@/utilities/tenancy/isIndexableHost'

// Loads the config the way `next build` does, so an `@/` import anywhere in its import chain
// (which Next's config loader can't resolve) fails here instead of in the build. It runs in a
// child process because Next's .ts require hook doesn't reliably apply inside Jest's sandbox.
const LOAD_CONFIG = `
  require('next/dist/server/config')
    .default(require('next/constants').PHASE_PRODUCTION_BUILD, process.cwd())
    .then(async (config) => {
      const headers = typeof config.headers === 'function' ? await config.headers() : []
      console.log(JSON.stringify({
        hostnames: config.images.remotePatterns.map((p) => p.hostname),
        headers,
      }))
    })
`

// Its domain is unique and outside the root domain, so only its own pattern could allow it
const NON_PRODUCTION_SLUG = 'bac'

function shouldTagHost(rules: NoindexHeaderRule[], host: string): boolean {
  const hostname = host.split(':', 1)[0].toLowerCase()
  return rules.some((rule) => {
    const skipped = (rule.missing ?? []).some(
      (item) => item.type === 'host' && new RegExp(`^${item.value}$`).test(hostname),
    )
    return !skipped
  })
}

function loadConfigWithEnv(env: Record<string, string>) {
  const output = execFileSync(process.execPath, ['-e', LOAD_CONFIG], {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })
  // The loader may log before the result, so read the last line
  return JSON.parse(output.trim().split('\n').pop() ?? '{}')
}

describe('next.config.ts', () => {
  it('loads and configures remotePatterns and production X-Robots-Tag headers', () => {
    const productionSlugs = Object.keys(AVALANCHE_CENTERS)
      .filter(isValidTenantSlug)
      .filter((slug) => slug !== NON_PRODUCTION_SLUG)

    const result = loadConfigWithEnv({
      NODE_ENV: 'production',
      VERCEL_ENV: 'production',
      NEXT_PUBLIC_ROOT_DOMAIN: 'avy-fx.org',
      PRODUCTION_TENANTS: productionSlugs.join(','),
    })
    const hostnames = new Set<unknown>(result.hostnames)
    const headers: NoindexHeaderRule[] = result.headers
    // withPayload() appends its own /:path* header rule (Accept-CH / X-Powered-By).
    const robotsHeaders = headers.filter((rule) =>
      rule.headers.some((h) => h.key === 'X-Robots-Tag'),
    )

    for (const slug of productionSlugs) {
      const { customDomain } = AVALANCHE_CENTERS[slug]
      expect({ slug, allowed: hostnames.has(customDomain) }).toEqual({ slug, allowed: true })
    }
    expect(hostnames.has(AVALANCHE_CENTERS[NON_PRODUCTION_SLUG].customDomain)).toBe(false)

    expect(robotsHeaders).toHaveLength(1)
    expect(robotsHeaders[0].source).toBe('/:path*')
    expect(shouldTagHost(robotsHeaders, 'nwac.us')).toBe(false)
    expect(shouldTagHost(robotsHeaders, 'nwac.avy-fx.org')).toBe(false)
    expect(shouldTagHost(robotsHeaders, 'avy-fx.org')).toBe(false)
    expect(shouldTagHost(robotsHeaders, 'bac.avy-fx.org')).toBe(true)
    expect(shouldTagHost(robotsHeaders, 'dvac.avy-fx.org')).toBe(true)
    expect(shouldTagHost(robotsHeaders, 'www.avy-fx-demo.org')).toBe(true)
    expect(shouldTagHost(robotsHeaders, 'nysac.avy-fx.org')).toBe(true)
  }, 60_000)

  it('tags every host in headers() when VERCEL_ENV is not production', () => {
    const result = loadConfigWithEnv({
      NODE_ENV: 'production',
      VERCEL_ENV: 'preview',
      NEXT_PUBLIC_ROOT_DOMAIN: 'avy-fx.org',
      PRODUCTION_TENANTS: 'nwac,sac',
    })
    const headers: NoindexHeaderRule[] = result.headers
    const robotsHeaders = headers.filter((rule) =>
      rule.headers.some((h) => h.key === 'X-Robots-Tag'),
    )

    expect(robotsHeaders).toEqual([
      {
        source: '/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
    ])
  }, 60_000)
})
