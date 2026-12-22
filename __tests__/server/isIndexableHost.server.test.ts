import {
  isIndexableHost,
  NOINDEX_HEADER_VALUE,
  noindexHeaders,
  type NoindexHeaderRule,
} from '@/utilities/tenancy/isIndexableHost'

function shouldTagHost(rules: NoindexHeaderRule[], host: string): boolean {
  // Mirrors Next.js matchHas() in prepare-destination.ts: strip port, lowercase, full-string regex.
  const hostname = host.split(':', 1)[0].toLowerCase()
  return rules.some((rule) => {
    const missing = rule.missing ?? []
    const skipped = missing.some(
      (item) => item.type === 'host' && new RegExp(`^${item.value}$`).test(hostname),
    )
    return !skipped
  })
}

describe('isIndexableHost', () => {
  const baseOptions = {
    productionTenants: ['nwac', 'sac', 'dvac', 'nysac'] as const,
    rootDomain: 'avy-fx.org',
    isProductionEnv: true,
  }

  it.each(['nwac.us', 'www.nwac.us', 'NWAC.US:443', 'www.sierraavalanchecenter.org'])(
    'allows production custom domain %s',
    (host) => {
      expect(isIndexableHost(host, baseOptions)).toBe(true)
    },
  )

  it('rejects all hosts when isProductionEnv is false, even production custom domains and root', () => {
    for (const host of ['nwac.us', 'www.nwac.us', 'avy-fx.org', 'www.avy-fx.org']) {
      expect(isIndexableHost(host, { ...baseOptions, isProductionEnv: false })).toBe(false)
    }
  })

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

  it('allows the bare or www root domain only when isProductionEnv is true', () => {
    expect(isIndexableHost('avy-fx.org', { ...baseOptions, isProductionEnv: true })).toBe(true)
    expect(isIndexableHost('www.avy-fx.org', { ...baseOptions, isProductionEnv: true })).toBe(true)
    expect(isIndexableHost('avy-fx.org', { ...baseOptions, isProductionEnv: false })).toBe(false)
    expect(
      isIndexableHost('dev.avy-fx.org', {
        ...baseOptions,
        rootDomain: 'dev.avy-fx.org',
        isProductionEnv: false,
      }),
    ).toBe(false)
    expect(
      isIndexableHost('localhost:3000', {
        ...baseOptions,
        rootDomain: 'localhost:3000',
        isProductionEnv: false,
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

describe('noindexHeaders', () => {
  const baseOptions = {
    productionTenants: ['nwac', 'sac', 'dvac', 'nysac', 'soaix'] as const,
    rootDomain: 'avy-fx.org',
    isProductionEnv: true,
  }

  it('emits a single /:path* X-Robots-Tag rule skipping only live custom domains, live subdomains, and prod root', () => {
    const rules = noindexHeaders(baseOptions)
    expect(rules).toHaveLength(1)
    expect(rules[0].source).toBe('/:path*')
    expect(rules[0].headers).toEqual([{ key: 'X-Robots-Tag', value: NOINDEX_HEADER_VALUE }])

    // Untagged (skipped) hosts
    for (const host of [
      'nwac.us',
      'www.nwac.us',
      'NWAC.US:443',
      'sierraavalanchecenter.org',
      'www.sierraavalanchecenter.org',
      'nwac.avy-fx.org',
      'sac.avy-fx.org',
      'avy-fx.org',
      'www.avy-fx.org',
    ]) {
      expect({ host, tagged: shouldTagHost(rules, host) }).toEqual({ host, tagged: false })
    }

    // Tagged hosts
    for (const host of [
      'bac.avy-fx.org',
      'ewyaix.avy-fx.org',
      'dvac.avy-fx.org',
      'www.avy-fx-demo.org',
      'avy-fx-demo.org',
      'nysac.avy-fx.org',
      'soaix.avy-fx.org',
      'dev.avy-fx.org',
      'nwac.dev.avy-fx.org',
      'avy-preview.vercel.app',
      'localhost:3000',
      'nwacXus',
      'evilnwac.us',
      'nwac.us.evil.com',
      'sub.nwac.avy-fx.org',
    ]) {
      expect({ host, tagged: shouldTagHost(rules, host) }).toEqual({ host, tagged: true })
    }
  })

  it('tags every host when isProductionEnv is false (no missing clause)', () => {
    const rules = noindexHeaders({ ...baseOptions, isProductionEnv: false })
    expect(rules).toEqual([
      {
        source: '/:path*',
        headers: [{ key: 'X-Robots-Tag', value: NOINDEX_HEADER_VALUE }],
      },
    ])

    for (const host of ['nwac.us', 'www.nwac.us', 'avy-fx.org', 'bac.avy-fx.org']) {
      expect(shouldTagHost(rules, host)).toBe(true)
    }
  })

  it('deduplicates shared custom domains (e.g. hac and vac sharing alaskasnow.org)', () => {
    const rules = noindexHeaders({
      productionTenants: ['hac', 'vac'],
      rootDomain: 'avy-fx.org',
      isProductionEnv: true,
    })
    const pattern = rules[0].missing?.[0]?.value ?? ''
    const matches = pattern.match(/alaskasnow\\\.org/g) ?? []
    expect(matches).toHaveLength(1)
    expect(shouldTagHost(rules, 'alaskasnow.org')).toBe(false)
    expect(shouldTagHost(rules, 'hac.avy-fx.org')).toBe(false)
    expect(shouldTagHost(rules, 'vac.avy-fx.org')).toBe(false)
  })

  it('tags everything when productionTenants and rootDomain are both empty', () => {
    const rules = noindexHeaders({
      productionTenants: [],
      rootDomain: '',
      isProductionEnv: true,
    })
    expect(rules[0].missing).toBeUndefined()
    expect(shouldTagHost(rules, 'nwac.us')).toBe(true)
  })
})
