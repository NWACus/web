jest.mock('../../src/payload.config', () => ({}))

const mockCanUpdateTenant = jest.fn()
jest.mock('../../src/collections/Tenants/access/canUpdateTenant', () => ({
  canUpdateTenant: (...args: unknown[]) => mockCanUpdateTenant(...args),
}))

import { avalancheCenterNameField } from '@/collections/Settings/fields/avalancheCenterNameField'

const first = <T>(hooks: T[] | undefined): T => {
  const hook = hooks?.[0]
  if (!hook) throw new Error('hook missing')
  return hook
}

// Hooks and access take Payload's full arg objects; these tests pass only what the field reads.
const run = (fn: unknown, args: object) => {
  if (typeof fn !== 'function') throw new Error('not a function')
  return Reflect.apply(fn, undefined, [args])
}

const buildReq = () => {
  const findByID = jest.fn()
  const update = jest.fn()
  const user = { id: 7 }
  return { req: { user, payload: { findByID, update } }, findByID, update, user }
}

describe('avalancheCenterNameField', () => {
  beforeEach(() => jest.clearAllMocks())

  it('is virtual and editable, so field access decides who can change it', () => {
    expect(avalancheCenterNameField.virtual).toBe(true)
    expect(avalancheCenterNameField.admin?.readOnly).toBe(false)
  })

  describe('update access', () => {
    const access = avalancheCenterNameField.access?.update

    it('checks the settings document’s own tenant', async () => {
      mockCanUpdateTenant.mockResolvedValue(true)
      const { req } = buildReq()
      expect(await run(access, { req, doc: { tenant: 2 } })).toBe(true)
      expect(mockCanUpdateTenant).toHaveBeenCalledWith(req, 2)
    })

    it('denies users who cannot update that tenant', async () => {
      mockCanUpdateTenant.mockResolvedValue(false)
      const { req } = buildReq()
      expect(await run(access, { req, doc: { tenant: { id: 3, name: 'X' } } })).toBe(false)
      expect(mockCanUpdateTenant).toHaveBeenCalledWith(req, 3)
    })

    it('denies when there is no tenant', async () => {
      const { req } = buildReq()
      expect(await run(access, { req, doc: {} })).toBe(false)
      expect(mockCanUpdateTenant).not.toHaveBeenCalled()
    })
  })

  describe('afterRead', () => {
    const afterRead = first(avalancheCenterNameField.hooks?.afterRead)

    it('uses a populated tenant without querying', async () => {
      const { req, findByID } = buildReq()
      const value = await run(afterRead, { req, data: { tenant: { id: 2, name: 'NWAC' } } })
      expect(value).toBe('NWAC')
      expect(findByID).not.toHaveBeenCalled()
    })

    it('looks up the name when the tenant is an ID', async () => {
      const { req, findByID } = buildReq()
      findByID.mockResolvedValue({ name: 'Northwest Avalanche Center' })
      const value = await run(afterRead, { req, data: { tenant: 2 } })
      expect(value).toBe('Northwest Avalanche Center')
      expect(findByID).toHaveBeenCalledWith(
        expect.objectContaining({ collection: 'tenants', id: 2 }),
      )
    })
  })

  describe('beforeChange', () => {
    const beforeChange = first(avalancheCenterNameField.hooks?.beforeChange)

    it('renames the tenant as the requesting user, with access enforced', async () => {
      const { req, findByID, update, user } = buildReq()
      findByID.mockResolvedValue({ name: 'Old Name' })
      const value = await run(beforeChange, {
        req,
        value: '  New Name ',
        originalDoc: { tenant: 2 },
        data: {},
      })
      expect(value).toBe('New Name')
      expect(update).toHaveBeenCalledWith({
        collection: 'tenants',
        id: 2,
        data: { name: 'New Name' },
        req,
        user,
        overrideAccess: false,
      })
    })

    it('skips the update when the name is unchanged', async () => {
      const { req, findByID, update } = buildReq()
      findByID.mockResolvedValue({ name: 'Same' })
      await run(beforeChange, { req, value: 'Same', originalDoc: { tenant: 2 }, data: {} })
      expect(update).not.toHaveBeenCalled()
    })

    it('does nothing when no name was sent', async () => {
      const { req, findByID, update } = buildReq()
      await run(beforeChange, { req, value: undefined, originalDoc: { tenant: 2 }, data: {} })
      expect(findByID).not.toHaveBeenCalled()
      expect(update).not.toHaveBeenCalled()
    })
  })

  describe('validate', () => {
    const validate = (value: unknown) =>
      Reflect.apply(avalancheCenterNameField.validate ?? (() => true), undefined, [value, {}])

    it('rejects a blank name and accepts a missing or real one', () => {
      expect(validate(undefined)).toBe(true)
      expect(validate('  ')).toBe('Name is required.')
      expect(validate('NWAC')).toBe(true)
    })
  })
})
