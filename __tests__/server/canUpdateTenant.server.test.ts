jest.mock('../../src/payload.config', () => ({}))

const mockAccess = jest.fn()
jest.mock('../../src/collections/Tenants/access/byGlobalRoleOrTenantIds', () => ({
  byGlobalRoleOrTenantIds: () => mockAccess,
}))

import { canUpdateTenant } from '@/collections/Tenants/access/canUpdateTenant'
import type { PayloadRequest } from 'payload'

const buildReq = (count: jest.Mock): PayloadRequest => {
  // @ts-expect-error - partial PayloadRequest; canUpdateTenant only uses payload.count
  return { user: { id: 1 }, payload: { count } }
}

describe('canUpdateTenant', () => {
  beforeEach(() => jest.clearAllMocks())

  it('follows a boolean access result without querying', async () => {
    const count = jest.fn()
    mockAccess.mockResolvedValueOnce(true)
    expect(await canUpdateTenant(buildReq(count), 2)).toBe(true)
    mockAccess.mockResolvedValueOnce(false)
    expect(await canUpdateTenant(buildReq(count), 2)).toBe(false)
    expect(count).not.toHaveBeenCalled()
  })

  it('checks that this tenant matches a where-clause access result', async () => {
    const where = { id: { in: [2] } }
    mockAccess.mockResolvedValue(where)
    const count = jest.fn().mockResolvedValueOnce({ totalDocs: 1 }).mockResolvedValueOnce({
      totalDocs: 0,
    })

    expect(await canUpdateTenant(buildReq(count), 2)).toBe(true)
    expect(count).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'tenants',
        where: { and: [where, { id: { equals: 2 } }] },
      }),
    )
    expect(await canUpdateTenant(buildReq(count), 3)).toBe(false)
  })
})
