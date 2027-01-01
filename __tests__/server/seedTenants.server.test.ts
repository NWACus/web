import { InvalidSeedTenantsError, resolveSeedTenants } from '@/endpoints/seed/seedTenants'

describe('resolveSeedTenants', () => {
  it('returns the default 4-tenant matrix when unset, blank, or "default"', () => {
    expect(resolveSeedTenants(undefined)).toEqual(['dvac', 'nwac', 'sac', 'snfac'])
    expect(resolveSeedTenants(null)).toEqual(['dvac', 'nwac', 'sac', 'snfac'])
    expect(resolveSeedTenants('')).toEqual(['dvac', 'nwac', 'sac', 'snfac'])
    expect(resolveSeedTenants('   ')).toEqual(['dvac', 'nwac', 'sac', 'snfac'])
    expect(resolveSeedTenants('default')).toEqual(['dvac', 'nwac', 'sac', 'snfac'])
  })

  it('accepts any valid center slug from AVALANCHE_CENTERS, including newer centers and info exchanges', () => {
    expect(resolveSeedTenants('ewyaix')).toEqual(['ewyaix'])
    expect(resolveSeedTenants('nysac')).toEqual(['nysac'])
    expect(resolveSeedTenants('soaix')).toEqual(['soaix'])
  })

  it('trims, lowercases, expands "default", and deduplicates preserving order', () => {
    expect(resolveSeedTenants('NWAC, ewyaix, nwac')).toEqual(['nwac', 'ewyaix'])
    expect(resolveSeedTenants('default,ewyaix')).toEqual(['dvac', 'nwac', 'sac', 'snfac', 'ewyaix'])
  })

  it('throws InvalidSeedTenantsError for unknown entries and comma-only input', () => {
    expect(() => resolveSeedTenants('foo')).toThrow(InvalidSeedTenantsError)
    expect(() => resolveSeedTenants('ewyaix,bogus')).toThrow(/Unknown SEED_TENANTS entry "bogus"/)
    expect(() => resolveSeedTenants(',,,')).toThrow(InvalidSeedTenantsError)
  })
})
