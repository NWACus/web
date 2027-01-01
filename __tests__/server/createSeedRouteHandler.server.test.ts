const mockAuth = jest.fn()
const mockLoggerError = jest.fn()
const mockPayload = {
  auth: mockAuth,
  logger: { error: mockLoggerError, info: jest.fn(), warn: jest.fn() },
}
const mockLocalReq = { user: { id: 1 } }
const mockCreateLocalReq = jest.fn()
const mockGetPayload = jest.fn()
const mockHeaders = jest.fn()
const mockSeed = jest.fn()

jest.mock('../../src/payload.config', () => ({ __esModule: true, default: {} }))
jest.mock('next/headers', () => ({
  headers: () => mockHeaders(),
}))
jest.mock('payload', () => ({
  getPayload: (...args: unknown[]) => mockGetPayload(...args),
  createLocalReq: (...args: unknown[]) => mockCreateLocalReq(...args),
}))
jest.mock('../../src/endpoints/seed', () => ({
  seed: (...args: unknown[]) => mockSeed(...args),
}))

import { createSeedRouteHandler } from '@/endpoints/seed/createSeedRouteHandler'
import { InvalidSeedTenantsError } from '@/endpoints/seed/seedTenants'

describe('createSeedRouteHandler', () => {
  const originalSeedTenants = process.env.SEED_TENANTS

  beforeEach(() => {
    jest.clearAllMocks()
    mockGetPayload.mockResolvedValue(mockPayload)
    mockHeaders.mockResolvedValue(new Headers())
    mockAuth.mockResolvedValue({ user: { id: 1 } })
    mockCreateLocalReq.mockResolvedValue(mockLocalReq)
    mockSeed.mockResolvedValue(undefined)
    delete process.env.SEED_TENANTS
  })

  afterAll(() => {
    if (originalSeedTenants === undefined) {
      delete process.env.SEED_TENANTS
    } else {
      process.env.SEED_TENANTS = originalSeedTenants
    }
  })

  it('returns HTTP 400 with e.message when seed() throws InvalidSeedTenantsError', async () => {
    mockSeed.mockRejectedValueOnce(new InvalidSeedTenantsError('Unknown SEED_TENANTS entry "typo"'))

    const POST = createSeedRouteHandler(false)
    const response = await POST()

    expect(response.status).toBe(400)
    await expect(response.text()).resolves.toBe('Unknown SEED_TENANTS entry "typo"')
    expect(mockLoggerError).not.toHaveBeenCalled()
  })

  it.each(['ewyaix', 'typo'])(
    'ignores SEED_TENANTS="%s" when incremental is true and calls seed({ ..., incremental: true })',
    async (envValue) => {
      process.env.SEED_TENANTS = envValue

      const POST = createSeedRouteHandler(true)
      const response = await POST()

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual({ success: true })
      expect(mockSeed).toHaveBeenCalledWith({
        payload: mockPayload,
        req: mockLocalReq,
        incremental: true,
      })
    },
  )
})
