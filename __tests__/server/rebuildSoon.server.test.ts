import type { NotFoundError } from '@/utilities/notFoundError'
import { rebuildSoon } from '@/utilities/rebuildSoon'

describe('rebuildSoon', () => {
  // The seed reaches it through a hook, where Next's cache does not exist and unstable_cache throws.
  it('does nothing outside a Next render', async () => {
    await expect(rebuildSoon(new Error('read failed'))).resolves.toBeUndefined()
  })

  describe('which errors shorten the window', () => {
    const readShortWindow = jest.fn(async () => null)
    let isolatedRebuildSoon: typeof rebuildSoon
    // From the same isolated registry as rebuildSoon, or `instanceof` would never match
    let IsolatedNotFoundError: typeof NotFoundError

    beforeAll(() => {
      jest.isolateModules(() => {
        jest.doMock('next/cache', () => ({ unstable_cache: () => readShortWindow }))
        ;({ rebuildSoon: isolatedRebuildSoon } = jest.requireActual(
          '../../src/utilities/rebuildSoon',
        ))
        ;({ NotFoundError: IsolatedNotFoundError } = jest.requireActual(
          '../../src/utilities/notFoundError',
        ))
      })
    })

    beforeEach(() => readShortWindow.mockClear())

    it('reads the short window after a failed read', async () => {
      await isolatedRebuildSoon(new Error('database unreachable'))
      expect(readShortWindow).toHaveBeenCalledTimes(1)
    })

    // Only a publish fixes a missing document, and the publish purges the page on demand.
    it('leaves the window alone when the document does not exist', async () => {
      await isolatedRebuildSoon(new IsolatedNotFoundError('no published home page'))
      expect(readShortWindow).not.toHaveBeenCalled()
    })
  })
})
