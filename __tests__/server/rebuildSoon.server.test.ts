import { rebuildSoon } from '@/utilities/rebuildSoon'

describe('rebuildSoon', () => {
  // The seed reaches it through a hook, where Next's cache does not exist and unstable_cache throws.
  it('does nothing outside a Next render', async () => {
    await expect(rebuildSoon()).resolves.toBeUndefined()
  })
})
