// Runs the brand-color check against the real colors.css, loaded the same way as in the build.

jest.mock('../../src/payload.config', () => ({}))

const mockFindByID = jest.fn()
const mockUpdate = jest.fn()
jest.mock('payload', () => ({
  getPayload: () => ({
    auth: () => ({ user: { id: 1 } }),
    findByID: mockFindByID,
    find: () => ({ docs: [] }),
    update: mockUpdate,
    logger: { warn: jest.fn() },
  }),
}))
jest.mock('next/headers', () => ({ headers: () => new Headers() }))
jest.mock('../../src/access/hasSuperAdminPermissions', () => ({
  hasSuperAdminPermissions: () => true,
}))
jest.mock('../../src/collections/Tenants/endpoints/provisionTenant', () => ({
  provision: jest.fn(),
  STALE_IN_PROGRESS_MS: 5 * 60 * 1000,
}))

import { checkProvisioningStatusAction } from '@/collections/Tenants/components/onboardingActions'

function mockTenant(slug: string, status: string) {
  mockFindByID.mockResolvedValue({ slug, provisioning: { status } })
  mockUpdate.mockResolvedValue({})
}

describe('checkProvisioningStatusAction brand colors', () => {
  it('finds a themed tenant in colors.css and restores a stale manual status', async () => {
    mockTenant('snfac', 'manual')

    const result = await checkProvisioningStatusAction(1)

    expect(result).toMatchObject({
      status: { status: 'complete', theme: { brandColors: true, ogColors: true } },
    })
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: { provisioning: { status: 'complete' } } }),
    )
  })

  it('reports an unthemed tenant as missing brand colors', async () => {
    mockTenant('bac', 'complete')

    const result = await checkProvisioningStatusAction(1)

    expect(result).toMatchObject({
      status: { status: 'manual', theme: { brandColors: false } },
    })
  })
})
