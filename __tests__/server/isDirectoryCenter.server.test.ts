/**
 * @jest-environment node
 */

import { isDirectoryCenter } from '@/utilities/tenancy/isDirectoryCenter'

describe('isDirectoryCenter', () => {
  it('lists only production centers when PRODUCTION_TENANTS is set', () => {
    expect(isDirectoryCenter('nwac', ['nwac', 'sac'])).toBe(true)
    expect(isDirectoryCenter('snfac', ['nwac', 'sac'])).toBe(false)
  })

  it('never lists the dvac template, even when it is a production tenant', () => {
    expect(isDirectoryCenter('dvac', ['nwac', 'dvac'])).toBe(false)
  })

  it('lists every valid center except dvac when PRODUCTION_TENANTS is empty', () => {
    expect(isDirectoryCenter('nwac', [])).toBe(true)
    expect(isDirectoryCenter('dvac', [])).toBe(false)
  })

  it('rejects slugs that are not known centers', () => {
    expect(isDirectoryCenter('not-a-center', [])).toBe(false)
    expect(isDirectoryCenter('not-a-center', ['not-a-center'])).toBe(false)
  })
})
