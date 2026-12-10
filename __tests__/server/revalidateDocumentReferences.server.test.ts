jest.mock('../../src/payload.config', () => ({}))

const mockLogger = { info: jest.fn(), error: jest.fn() }

jest.mock('payload', () => ({
  getPayload: jest.fn(() => Promise.resolve({ logger: mockLogger })),
}))

import { ReferenceQuery } from '@/utilities/findDocumentsWithReferences'
import { DocumentForRevalidation, DocumentReference } from '@/utilities/revalidateDocument'
import {
  revalidateDocumentReferences,
  RevalidationDeps,
} from '@/utilities/revalidateDocumentReferences'

let mockFindRefs: jest.Mock<Promise<DocumentReference[]>, [ReferenceQuery]>
let mockRevalidateDoc: jest.Mock<Promise<void>, [DocumentForRevalidation]>
let deps: RevalidationDeps

beforeEach(() => {
  mockFindRefs = jest.fn().mockResolvedValue([])
  mockRevalidateDoc = jest.fn().mockResolvedValue(undefined)
  deps = { findRefs: mockFindRefs, revalidateDoc: mockRevalidateDoc }
  mockLogger.info.mockReset()
  mockLogger.error.mockReset()
})

describe('revalidateDocumentReferences', () => {
  it('passes reference to findRefs unchanged', async () => {
    const reference = { collection: 'media' as const, id: 42 }

    await revalidateDocumentReferences(reference, deps)

    expect(mockFindRefs).toHaveBeenCalledWith(reference)
  })

  it('calls revalidateDoc for routable documents', async () => {
    const docs: DocumentReference[] = [
      { collection: 'pages', id: 1, slug: 'about', tenant: 1 },
      { collection: 'posts', id: 10, slug: 'my-post', tenant: 2 },
      { collection: 'events', id: 20, slug: 'winter-event', tenant: 1 },
    ]
    mockFindRefs.mockResolvedValue(docs)

    await revalidateDocumentReferences({ collection: 'sponsors' as const, id: 5 }, deps)

    expect(mockRevalidateDoc).toHaveBeenCalledTimes(3)
    expect(mockRevalidateDoc).toHaveBeenCalledWith(docs[0])
    expect(mockRevalidateDoc).toHaveBeenCalledWith(docs[1])
    expect(mockRevalidateDoc).toHaveBeenCalledWith(docs[2])
  })

  it('does not call revalidateDoc when no documents found', async () => {
    await revalidateDocumentReferences({ collection: 'tags' as const, id: 99 }, deps)

    expect(mockRevalidateDoc).not.toHaveBeenCalled()
    expect(mockLogger.error).not.toHaveBeenCalled()
  })

  it('logs start and completion messages', async () => {
    mockFindRefs.mockResolvedValue([{ collection: 'pages', id: 1, slug: 'about', tenant: 1 }])

    await revalidateDocumentReferences({ collection: 'media' as const, id: 7 }, deps)

    expect(mockLogger.info).toHaveBeenCalledWith(
      expect.stringContaining('Starting document reference revalidation for media ID 7'),
    )
    expect(mockLogger.info).toHaveBeenCalledWith(
      expect.stringContaining('Revalidated 1 routable documents for media ID 7'),
    )
  })

  it('logs error and does not throw when findRefs throws', async () => {
    mockFindRefs.mockRejectedValue(new Error('DB connection failed'))

    await expect(
      revalidateDocumentReferences({ collection: 'sponsors' as const, id: 1 }, deps),
    ).resolves.toBeUndefined()

    expect(mockLogger.error).toHaveBeenCalledWith(
      expect.stringContaining('Error during document reference revalidation for sponsors ID 1'),
    )
  })

  it('logs error and does not throw when revalidateDoc throws', async () => {
    mockFindRefs.mockResolvedValue([{ collection: 'pages', id: 1, slug: 'about', tenant: 1 }])
    mockRevalidateDoc.mockRejectedValue(new Error('Revalidation failed'))

    await expect(
      revalidateDocumentReferences({ collection: 'teams' as const, id: 3 }, deps),
    ).resolves.toBeUndefined()

    expect(mockLogger.error).toHaveBeenCalledWith(
      expect.stringContaining('Failed to revalidate pages ID 1'),
    )
  })

  describe('recursive resolution', () => {
    it('recurses through non-routable intermediate collections to find routable documents', async () => {
      // media 123 → sponsor 5 (non-routable) → page 7 (routable)
      mockFindRefs.mockImplementation(async (ref) => {
        if (ref.collection === 'media' && ref.id === 123) {
          return [{ collection: 'sponsors', id: 5, slug: '', tenant: 1 }]
        }
        if (ref.collection === 'sponsors' && ref.id === 5) {
          return [{ collection: 'pages', id: 7, slug: 'supporters', tenant: 1 }]
        }
        return []
      })

      await revalidateDocumentReferences({ collection: 'media' as const, id: 123 }, deps)

      expect(mockFindRefs).toHaveBeenCalledWith({ collection: 'media', id: 123 })
      expect(mockFindRefs).toHaveBeenCalledWith({ collection: 'sponsors', id: 5 })
      expect(mockRevalidateDoc).toHaveBeenCalledTimes(1)
      expect(mockRevalidateDoc).toHaveBeenCalledWith({
        collection: 'pages',
        id: 7,
        slug: 'supporters',
        tenant: 1,
      })
    })

    it('handles mixed routable and non-routable results', async () => {
      // media 10 is referenced directly by page 1, and also by sponsor 5 which is on page 7
      mockFindRefs.mockImplementation(async (ref) => {
        if (ref.collection === 'media' && ref.id === 10) {
          return [
            { collection: 'pages', id: 1, slug: 'gallery', tenant: 1 },
            { collection: 'sponsors', id: 5, slug: '', tenant: 1 },
          ]
        }
        if (ref.collection === 'sponsors' && ref.id === 5) {
          return [{ collection: 'pages', id: 7, slug: 'supporters', tenant: 1 }]
        }
        return []
      })

      await revalidateDocumentReferences({ collection: 'media' as const, id: 10 }, deps)

      expect(mockRevalidateDoc).toHaveBeenCalledTimes(2)
      expect(mockRevalidateDoc).toHaveBeenCalledWith(
        expect.objectContaining({ collection: 'pages', id: 1 }),
      )
      expect(mockRevalidateDoc).toHaveBeenCalledWith(
        expect.objectContaining({ collection: 'pages', id: 7 }),
      )
    })

    it('deduplicates routable documents found via multiple paths', async () => {
      // media 10 → page 1 directly, AND media 10 → sponsor 5 → page 1
      mockFindRefs.mockImplementation(async (ref) => {
        if (ref.collection === 'media' && ref.id === 10) {
          return [
            { collection: 'pages', id: 1, slug: 'about', tenant: 1 },
            { collection: 'sponsors', id: 5, slug: '', tenant: 1 },
          ]
        }
        if (ref.collection === 'sponsors' && ref.id === 5) {
          return [{ collection: 'pages', id: 1, slug: 'about', tenant: 1 }]
        }
        return []
      })

      await revalidateDocumentReferences({ collection: 'media' as const, id: 10 }, deps)

      // Page 1 should only be revalidated once despite being found via two paths
      expect(mockRevalidateDoc).toHaveBeenCalledTimes(1)
      expect(mockRevalidateDoc).toHaveBeenCalledWith(
        expect.objectContaining({ collection: 'pages', id: 1 }),
      )
    })

    it('handles deep chains: media → biography → team → page', async () => {
      mockFindRefs.mockImplementation(async (ref) => {
        if (ref.collection === 'media' && ref.id === 50) {
          return [{ collection: 'biographies', id: 3, slug: '', tenant: 1 }]
        }
        if (ref.collection === 'biographies' && ref.id === 3) {
          return [{ collection: 'teams', id: 2, slug: '', tenant: 1 }]
        }
        if (ref.collection === 'teams' && ref.id === 2) {
          return [{ collection: 'pages', id: 15, slug: 'who-we-are', tenant: 1 }]
        }
        return []
      })

      await revalidateDocumentReferences({ collection: 'media' as const, id: 50 }, deps)

      // media → biographies → teams (pages is routable, so no further findRefs call)
      expect(mockFindRefs).toHaveBeenCalledTimes(3)
      expect(mockRevalidateDoc).toHaveBeenCalledTimes(1)
      expect(mockRevalidateDoc).toHaveBeenCalledWith(
        expect.objectContaining({ collection: 'pages', id: 15, slug: 'who-we-are' }),
      )
    })

    it('terminates on cycles without infinite recursion', async () => {
      // Contrived cycle: sponsor 5 → team 2 → sponsor 5
      mockFindRefs.mockImplementation(async (ref) => {
        if (ref.collection === 'media' && ref.id === 1) {
          return [{ collection: 'sponsors', id: 5, slug: '', tenant: 1 }]
        }
        if (ref.collection === 'sponsors' && ref.id === 5) {
          return [{ collection: 'teams', id: 2, slug: '', tenant: 1 }]
        }
        if (ref.collection === 'teams' && ref.id === 2) {
          // Cycle back to sponsors
          return [{ collection: 'sponsors', id: 5, slug: '', tenant: 1 }]
        }
        return []
      })

      await revalidateDocumentReferences({ collection: 'media' as const, id: 1 }, deps)

      // Should not infinite loop — sponsors:5 is visited, so the cycle is broken
      expect(mockRevalidateDoc).not.toHaveBeenCalled()
      // media:1 → sponsors:5 → teams:2 → sponsors:5 (skipped)
      expect(mockFindRefs).toHaveBeenCalledTimes(3)
    })
  })

  describe('posts and events embedded in other documents', () => {
    type RefGraph = Record<string, DocumentReference[]>

    const post = (id: number): DocumentReference => ({
      collection: 'posts',
      id,
      slug: `post-${id}`,
      tenant: 1,
    })
    const event = (id: number): DocumentReference => ({
      collection: 'events',
      id,
      slug: `event-${id}`,
      tenant: 1,
    })
    const page = (id: number): DocumentReference => ({
      collection: 'pages',
      id,
      slug: `page-${id}`,
      tenant: 1,
    })

    // Keys are `collection:id`; values are the documents that reference it
    const useGraph = (graph: RefGraph) =>
      mockFindRefs.mockImplementation(async (ref) => {
        const ids = Array.isArray(ref.id) ? ref.id : [ref.id]
        return ids.flatMap((id) => graph[`${ref.collection}:${id}`] ?? [])
      })

    const revalidatedKeys = () =>
      mockRevalidateDoc.mock.calls.map(([doc]) => `${doc.collection}:${doc.id}`).sort()

    const lookups = () => mockFindRefs.mock.calls.map(([ref]) => ref)

    it('revalidates a page embedding a post whose author biography changed', async () => {
      useGraph({
        'biographies:14': [post(1)],
        'posts:1': [page(3)],
      })

      await revalidateDocumentReferences({ collection: 'biographies', id: 14 }, deps)

      expect(revalidatedKeys()).toEqual(['pages:3', 'posts:1'])
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining('Revalidated 2 routable documents for biographies ID 14'),
      )
    })

    it('revalidates a page embedding a post whose featured image changed', async () => {
      useGraph({
        'media:26': [post(1)],
        'posts:1': [page(3), page(4)],
      })

      await revalidateDocumentReferences({ collection: 'media', id: 26 }, deps)

      expect(revalidatedKeys()).toEqual(['pages:3', 'pages:4', 'posts:1'])
    })

    it('revalidates a page embedding an event whose image changed', async () => {
      useGraph({
        'media:26': [event(1)],
        'events:1': [page(4)],
      })

      await revalidateDocumentReferences({ collection: 'media', id: 26 }, deps)

      expect(revalidatedKeys()).toEqual(['events:1', 'pages:4'])
    })

    it("revalidates a page embedding a post whose author's photo changed", async () => {
      useGraph({
        'media:5': [{ collection: 'biographies', id: 14, slug: '', tenant: 1 }],
        'biographies:14': [post(1)],
        'posts:1': [page(3)],
      })

      await revalidateDocumentReferences({ collection: 'media', id: 5 }, deps)

      expect(revalidatedKeys()).toEqual(['pages:3', 'posts:1'])
    })

    it('looks up what embeds every post and event in one query per collection', async () => {
      useGraph({
        'media:26': [post(1), post(2), event(5), event(6)],
        'posts:2': [page(3)],
        'events:6': [page(4)],
      })

      await revalidateDocumentReferences({ collection: 'media', id: 26 }, deps)

      expect(lookups()).toEqual([
        { collection: 'media', id: 26 },
        { collection: 'posts', id: [1, 2] },
        { collection: 'events', id: [5, 6] },
      ])
      expect(revalidatedKeys()).toEqual([
        'events:5',
        'events:6',
        'pages:3',
        'pages:4',
        'posts:1',
        'posts:2',
      ])
    })

    it('looks up what embeds posts and what embeds events at the same time', async () => {
      const graph: RefGraph = {
        'media:26': [post(1), event(5)],
        'posts:1': [page(3)],
        'events:5': [page(4)],
      }
      let inFlight = 0
      let maxInFlight = 0
      mockFindRefs.mockImplementation(async (ref) => {
        inFlight++
        maxInFlight = Math.max(maxInFlight, inFlight)
        await new Promise((resolve) => setImmediate(resolve))
        inFlight--
        const ids = Array.isArray(ref.id) ? ref.id : [ref.id]
        return ids.flatMap((id) => graph[`${ref.collection}:${id}`] ?? [])
      })

      await revalidateDocumentReferences({ collection: 'media', id: 26 }, deps)

      expect(maxInFlight).toBe(2)
      expect(revalidatedKeys()).toEqual(['events:5', 'pages:3', 'pages:4', 'posts:1'])
    })

    it('revalidates a page once when both the walk and the embed step find it', async () => {
      useGraph({
        'media:26': [post(1), page(3)],
        'posts:1': [page(3)],
      })

      await revalidateDocumentReferences({ collection: 'media', id: 26 }, deps)

      expect(mockRevalidateDoc).toHaveBeenCalledTimes(2)
      expect(revalidatedKeys()).toEqual(['pages:3', 'posts:1'])
    })

    it.each(['pages', 'homePages'])(
      'does not look up what embeds the posts that link to a saved %s document',
      async (collection) => {
        // No post or event card shows a page or home page
        useGraph({
          [`${collection}:7`]: [post(1), page(3)],
          'posts:1': [page(9)],
        })

        await revalidateDocumentReferences({ collection, id: 7 }, deps)

        expect(revalidatedKeys()).toEqual(['pages:3', 'posts:1'])
        expect(lookups()).toEqual([{ collection, id: 7 }])
      },
    )

    it('still revalidates embedding pages when revalidating the post fails', async () => {
      useGraph({
        'biographies:14': [post(1)],
        'posts:1': [page(3)],
      })
      mockRevalidateDoc.mockImplementation(async (doc) => {
        if (doc.collection === 'posts') throw new Error('Revalidation failed')
      })

      await revalidateDocumentReferences({ collection: 'biographies', id: 14 }, deps)

      expect(revalidatedKeys()).toEqual(['pages:3', 'posts:1'])
      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.stringContaining('Failed to revalidate posts ID 1'),
      )
    })

    it('looks for embedding documents only one post or event deep', async () => {
      // post 2 lists post 1 as related; page 9 embeds post 2, whose card does not show post 1
      useGraph({
        'biographies:14': [post(1)],
        'posts:1': [post(2)],
        'posts:2': [page(9)],
      })

      await revalidateDocumentReferences({ collection: 'biographies', id: 14 }, deps)

      expect(revalidatedKeys()).toEqual(['posts:1', 'posts:2'])
      expect(lookups()).toEqual([
        { collection: 'biographies', id: 14 },
        { collection: 'posts', id: [1] },
      ])
    })

    it('recurses through a non-routable document that embeds a post', async () => {
      // Team 8 embeds post 1 and is shown on page 3; post 2 references team 8 but sits past the
      // embed step's one level, so nothing embedding post 2 is looked up
      useGraph({
        'biographies:14': [post(1)],
        'posts:1': [{ collection: 'teams', id: 8, slug: '', tenant: 1 }],
        'teams:8': [page(3), post(2)],
        'posts:2': [page(9)],
      })

      await revalidateDocumentReferences({ collection: 'biographies', id: 14 }, deps)

      expect(revalidatedKeys()).toEqual(['pages:3', 'posts:1', 'posts:2'])
      expect(lookups()).toEqual([
        { collection: 'biographies', id: 14 },
        { collection: 'posts', id: [1] },
        { collection: 'teams', id: 8 },
      ])
    })

    it('does not look past the posts that list a saved post as related', async () => {
      useGraph({
        'posts:1': [page(3), post(2)],
        'posts:2': [page(9)],
      })

      await revalidateDocumentReferences({ collection: 'posts', id: 1 }, deps)

      expect(revalidatedKeys()).toEqual(['pages:3', 'posts:2'])
      expect(lookups()).toEqual([{ collection: 'posts', id: 1 }])
    })

    it('does not look past the documents referencing a saved event', async () => {
      useGraph({
        'events:1': [page(4), event(2)],
        'events:2': [page(9)],
      })

      await revalidateDocumentReferences({ collection: 'events', id: 1 }, deps)

      expect(revalidatedKeys()).toEqual(['events:2', 'pages:4'])
      expect(lookups()).toEqual([{ collection: 'events', id: 1 }])
    })

    it('finds embedding pages whichever order the related posts come back in', async () => {
      // The biography authors both posts, and post 1 lists post 2 as related
      useGraph({
        'biographies:14': [post(2), post(1)],
        'posts:2': [post(1)],
        'posts:1': [page(3)],
      })

      await revalidateDocumentReferences({ collection: 'biographies', id: 14 }, deps)

      expect(revalidatedKeys()).toEqual(['pages:3', 'posts:1', 'posts:2'])
    })

    it('finishes when posts list each other as related', async () => {
      useGraph({
        'biographies:14': [post(1), post(2)],
        'posts:1': [post(2), page(3)],
        'posts:2': [post(1), page(4)],
      })

      await revalidateDocumentReferences({ collection: 'biographies', id: 14 }, deps)

      expect(revalidatedKeys()).toEqual(['pages:3', 'pages:4', 'posts:1', 'posts:2'])
      expect(lookups()).toEqual([
        { collection: 'biographies', id: 14 },
        { collection: 'posts', id: [1, 2] },
      ])
    })
  })
})
