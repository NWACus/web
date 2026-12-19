import {
  isIndexableHost,
  isIndexableTenant,
  NOINDEX_HEADER_VALUE,
} from '@/utilities/tenancy/isIndexableHost'
import { NextRequest } from 'next/server'

describe('isIndexableHost', () => {
  const baseOptions = {
    productionTenants: ['nwac', 'sac', 'dvac', 'nysac'] as const,
    rootDomain: 'avy-fx.org',
    allowRootDomain: true,
  }

  it.each(['nwac.us', 'www.nwac.us', 'NWAC.US:443', 'www.sierraavalanchecenter.org'])(
    'allows production custom domain %s',
    (host) => {
      expect(isIndexableHost(host, baseOptions)).toBe(true)
    },
  )

  it('rejects a custom domain when its tenant is not in productionTenants', () => {
    expect(isIndexableHost('nwac.us', { ...baseOptions, productionTenants: ['sac'] })).toBe(false)
  })

  it.each(['sac.avy-fx.org', 'ewyaix.avy-fx.org', 'sac.localhost:3000'])(
    'rejects non-production subdomain %s',
    (host) => {
      expect(isIndexableHost(host, { ...baseOptions, rootDomain: 'avy-fx.org' })).toBe(false)
      expect(isIndexableHost(host, { ...baseOptions, rootDomain: 'localhost:3000' })).toBe(false)
    },
  )

  it('rejects a production tenant subdomain', () => {
    expect(isIndexableHost('nwac.avy-fx.org', baseOptions)).toBe(false)
  })

  it('rejects a placeholder customDomain under the root domain even if listed in productionTenants', () => {
    expect(isIndexableHost('nysac.avy-fx.org', baseOptions)).toBe(false)
  })

  it('rejects the dvac template tenant even when listed in productionTenants', () => {
    expect(isIndexableHost('www.avy-fx-demo.org', baseOptions)).toBe(false)
    expect(isIndexableHost('avy-fx-demo.org', baseOptions)).toBe(false)
  })

  it('allows the bare root domain only when allowRootDomain is true', () => {
    expect(isIndexableHost('avy-fx.org', { ...baseOptions, allowRootDomain: true })).toBe(true)
    expect(isIndexableHost('www.avy-fx.org', { ...baseOptions, allowRootDomain: true })).toBe(true)
    expect(isIndexableHost('avy-fx.org', { ...baseOptions, allowRootDomain: false })).toBe(false)
    expect(
      isIndexableHost('dev.avy-fx.org', {
        ...baseOptions,
        rootDomain: 'dev.avy-fx.org',
        allowRootDomain: false,
      }),
    ).toBe(false)
    expect(
      isIndexableHost('localhost:3000', {
        ...baseOptions,
        rootDomain: 'localhost:3000',
        allowRootDomain: false,
      }),
    ).toBe(false)
  })

  it.each([
    'web-abc123.vercel.app',
    'unknown.example.com',
    'preview-foo.preview.avy-fx.org',
    '',
    null,
    undefined,
  ])('rejects non-production or unknown host %s', (host) => {
    expect(isIndexableHost(host, baseOptions)).toBe(false)
  })
})

describe('isIndexableTenant', () => {
  it('returns true only for real tenants listed in productionTenants', () => {
    expect(isIndexableTenant('nwac', ['nwac', 'dvac'])).toBe(true)
    expect(isIndexableTenant('sac', ['nwac', 'dvac'])).toBe(false)
    expect(isIndexableTenant('dvac', ['nwac', 'dvac'])).toBe(false)
    expect(isIndexableTenant('not-a-center', ['nwac'])).toBe(false)
  })
})

describe('middleware X-Robots-Tag header', () => {
  const originalEnv = { ...process.env }

  afterEach(() => {
    process.env = { ...originalEnv }
    jest.resetModules()
  })

  async function loadMiddleware(env: Record<string, string>) {
    process.env = { ...originalEnv, ...env }
    jest.resetModules()
    const mod = await import('@/middleware')
    return mod.default
  }

  function requestFor(url: string) {
    return new NextRequest(url, { headers: { host: new URL(url).host } })
  }

  it('sets no X-Robots-Tag on production custom domains and production root, and noindexes everything else', async () => {
    const middleware = await loadMiddleware({
      PRODUCTION_TENANTS: 'nwac,dvac',
      NEXT_PUBLIC_ROOT_DOMAIN: 'avy-fx.org',
      VERCEL_ENV: 'production',
      NODE_ENV: 'production',
    })

    for (const url of ['https://nwac.us/', 'https://nwac.us/robots.txt', 'https://avy-fx.org/']) {
      const response = middleware(requestFor(url))
      expect(response?.headers.get('X-Robots-Tag')).toBeNull()
    }

    for (const url of [
      'https://sac.avy-fx.org/',
      'https://sac.avy-fx.org/robots.txt',
      'https://sac.avy-fx.org/sitemap.xml',
      'https://www.avy-fx-demo.org/',
      'https://web-abc.vercel.app/',
      'https://unknown.example.com/',
    ]) {
      const response = middleware(requestFor(url))
      expect(response?.headers.get('X-Robots-Tag')).toBe(NOINDEX_HEADER_VALUE)
    }

    const redirect = middleware(requestFor('https://nwac.avy-fx.org/'))
    expect(redirect?.status).toBe(308)
    expect(redirect?.headers.get('location')).toBe('https://nwac.us/')
    expect(redirect?.headers.get('X-Robots-Tag')).toBeNull()
  })

  it('noindexes the bare root domain outside production', async () => {
    const middleware = await loadMiddleware({
      PRODUCTION_TENANTS: '',
      NEXT_PUBLIC_ROOT_DOMAIN: 'dev.avy-fx.org',
      VERCEL_ENV: 'preview',
      NODE_ENV: 'production',
    })

    const response = middleware(requestFor('https://dev.avy-fx.org/'))
    expect(response?.headers.get('X-Robots-Tag')).toBe(NOINDEX_HEADER_VALUE)
  })
})
