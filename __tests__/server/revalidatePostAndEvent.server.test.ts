jest.mock('next/cache', () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn() }))

jest.mock('../../src/utilities/tenancy/resolveTenant', () => ({
  resolveTenant: async () => ({ id: 1, slug: 'nwac' }),
}))

let finishWalk: () => void = () => {}
const mockRevalidateDocumentReferences = jest.fn(
  () => new Promise<void>((resolve) => (finishWalk = resolve)),
)
jest.mock('../../src/utilities/revalidateDocumentReferences', () => ({
  revalidateDocumentReferences: () => mockRevalidateDocumentReferences(),
}))

import { revalidateEvent, revalidateEventDelete } from '@/collections/Events/hooks/revalidateEvent'
import { revalidatePost, revalidatePostDelete } from '@/collections/Posts/hooks/revalidatePost'

const doc = { id: 1, slug: 'winter', tenant: 1, _status: 'published' }
const req = { context: {}, payload: { logger: { info: jest.fn() } } }

// On Vercel the function can stop once the hook resolves, cutting off an unawaited walk
describe.each([
  ['revalidatePost', revalidatePost],
  ['revalidatePostDelete', revalidatePostDelete],
  ['revalidateEvent', revalidateEvent],
  ['revalidateEventDelete', revalidateEventDelete],
])('%s', (_name, hook) => {
  it('waits for the reference walk before resolving', async () => {
    let resolved = false
    // @ts-expect-error - partial hook arguments; the hooks only read doc, previousDoc and req
    const done = Promise.resolve(hook({ doc, previousDoc: doc, req })).then(() => (resolved = true))

    await new Promise((resolve) => setImmediate(resolve))
    expect(mockRevalidateDocumentReferences).toHaveBeenCalled()
    expect(resolved).toBe(false)

    finishWalk()
    await done
    expect(resolved).toBe(true)
  })
})
