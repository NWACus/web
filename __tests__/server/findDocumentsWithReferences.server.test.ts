jest.mock('../../src/payload.config', () => ({}))

jest.mock('@payloadcms/richtext-lexical', () => ({
  lexicalEditor: ({ features }: { features?: unknown }) => {
    const resolvedFeatures =
      typeof features === 'function' ? features({ rootFeatures: [] }) : (features ?? [])
    return { features: resolvedFeatures }
  },
  BlocksFeature: ({ blocks }: { blocks?: unknown[] }) => ({
    key: 'blocks',
    serverFeatureProps: { blocks: blocks ?? [] },
  }),
  FixedToolbarFeature: () => ({ key: 'fixedToolbar' }),
  HeadingFeature: () => ({ key: 'heading' }),
  HorizontalRuleFeature: () => ({ key: 'horizontalRule' }),
  InlineToolbarFeature: () => ({ key: 'inlineToolbar' }),
  AlignFeature: () => ({ key: 'align' }),
  ParagraphFeature: () => ({ key: 'paragraph' }),
  UnderlineFeature: () => ({ key: 'underline' }),
  BoldFeature: () => ({ key: 'bold' }),
  ItalicFeature: () => ({ key: 'italic' }),
  LinkFeature: () => ({ key: 'link' }),
}))

const mockFind = jest.fn()
const mockLogger = { warn: jest.fn() }

import { Biographies } from '@/collections/Biographies'
import { Events } from '@/collections/Events'
import { HomePages } from '@/collections/HomePages'
import { Media } from '@/collections/Media'
import { Pages } from '@/collections/Pages'
import { Posts } from '@/collections/Posts'
import { Sponsors } from '@/collections/Sponsors'
import { Teams } from '@/collections/Teams'

// Include routable collections, intermediate collections (with documentReferences), and those without
const collectionsToTest = [Pages, Posts, HomePages, Events, Biographies, Sponsors, Teams, Media]

jest.mock('payload', () => ({
  getPayload: jest.fn(() =>
    Promise.resolve({
      find: (...args: unknown[]) => mockFind(...args),
      logger: mockLogger,
      config: { collections: collectionsToTest },
    }),
  ),
}))

import { findDocumentsWithReferences } from '@/utilities/findDocumentsWithReferences'

beforeEach(() => {
  mockFind.mockReset()
  mockLogger.warn.mockReset()
  mockFind.mockResolvedValue({ docs: [] })
})

describe('findDocumentsWithReferences', () => {
  it('queries only collections that have a documentReferences field', async () => {
    await findDocumentsWithReferences({ collection: 'media', id: 1 })

    expect(mockFind).toHaveBeenCalledTimes(7)

    const queriedCollections = mockFind.mock.calls.map(
      (call: [{ collection: string }]) => call[0].collection,
    )
    expect(queriedCollections).toEqual(
      expect.arrayContaining([
        'pages',
        'posts',
        'homePages',
        'events',
        'biographies',
        'sponsors',
        'teams',
      ]),
    )
    expect(queriedCollections).toHaveLength(7)
  })

  it('does not query collections without documentReferences field', async () => {
    await findDocumentsWithReferences({ collection: 'media', id: 1 })

    const queriedCollections = mockFind.mock.calls.map(
      (call: [{ collection: string }]) => call[0].collection,
    )
    expect(queriedCollections).not.toContain('media')
  })

  it('includes _status filter only for collections with drafts enabled', async () => {
    await findDocumentsWithReferences({ collection: 'media', id: 42 })

    const referenceFilters = [
      { 'documentReferences.collection': { equals: 'media' } },
      { 'documentReferences.docId': { equals: 42 } },
    ]

    // Collections with drafts (pages, posts, homePages, events) include _status
    const draftCollections = new Set(['pages', 'posts', 'homePages', 'events'])

    for (const call of mockFind.mock.calls) {
      const { collection, where, depth } = call[0]

      if (draftCollections.has(collection)) {
        expect(where).toEqual({
          and: [{ _status: { equals: 'published' } }, ...referenceFilters],
        })
      } else {
        expect(where).toEqual({ and: referenceFilters })
      }
      expect(depth).toBe(1)
    }
  })

  it('matches references to any of several ids in one query per collection', async () => {
    await findDocumentsWithReferences({ collection: 'posts', id: [1, 2] })

    expect(mockFind).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'pages',
        where: {
          and: [
            { _status: { equals: 'published' } },
            { 'documentReferences.collection': { equals: 'posts' } },
            { 'documentReferences.docId': { in: [1, 2] } },
          ],
        },
      }),
    )
    const pageQueries = mockFind.mock.calls.filter(([args]) => args.collection === 'pages')
    expect(pageQueries).toHaveLength(1)
  })

  it('drops the _status filter everywhere when includeDrafts is set', async () => {
    await findDocumentsWithReferences({ collection: 'media', id: 42 }, { includeDrafts: true })

    const referenceFilters = [
      { 'documentReferences.collection': { equals: 'media' } },
      { 'documentReferences.docId': { equals: 42 } },
    ]

    for (const call of mockFind.mock.calls) {
      expect(call[0].where).toEqual({ and: referenceFilters })
    }
  })

  it('never reads drafts for revalidation', async () => {
    await findDocumentsWithReferences({ collection: 'media', id: 42 })

    for (const call of mockFind.mock.calls) {
      expect(call[0].draft).toBe(false)
    }
  })

  it('also reads the latest draft of each draft-enabled collection when includeDrafts is set', async () => {
    await findDocumentsWithReferences({ collection: 'media', id: 42 }, { includeDrafts: true })

    const draftQueries = mockFind.mock.calls
      .filter((call: [{ draft: boolean }]) => call[0].draft)
      .map((call: [{ collection: string }]) => call[0].collection)
    expect(draftQueries.sort()).toEqual(['events', 'homePages', 'pages', 'posts'])
  })

  it('lists a use that only a newer draft holds, once, and prefers the published row', async () => {
    mockFind.mockImplementation(({ collection, draft }: { collection: string; draft: boolean }) => {
      if (collection !== 'pages') return { docs: [] }
      return draft
        ? {
            docs: [
              { id: 1, slug: 'about', tenant: 1, title: 'About', _status: 'draft' },
              { id: 2, slug: 'new', tenant: 1, title: 'New', _status: 'draft' },
            ],
          }
        : { docs: [{ id: 1, slug: 'about', tenant: 1, title: 'About', _status: 'published' }] }
    })

    const results = await findDocumentsWithReferences(
      { collection: 'sharedMedia', id: 7 },
      { includeDrafts: true },
    )

    expect(results).toEqual([
      { collection: 'pages', id: 1, slug: 'about', tenant: 1, title: 'About', status: 'published' },
      { collection: 'pages', id: 2, slug: 'new', tenant: 1, title: 'New', status: 'draft' },
    ])
  })

  it("selects the collection's useAsTitle field, and _status only where drafts are on", async () => {
    await findDocumentsWithReferences({ collection: 'media', id: 1 })

    const selectByCollection: Record<string, Record<string, boolean>> = {}
    for (const call of mockFind.mock.calls) {
      selectByCollection[call[0].collection] = call[0].select
    }

    expect(selectByCollection['pages']).toEqual({
      id: true,
      slug: true,
      tenant: true,
      title: true,
      _status: true,
    })
    // homePages has drafts but no useAsTitle
    expect(selectByCollection['homePages']).toEqual({
      id: true,
      slug: true,
      tenant: true,
      _status: true,
    })
    // teams uses `name` as its title and has no drafts
    expect(selectByCollection['teams']).toEqual({
      id: true,
      slug: true,
      tenant: true,
      name: true,
    })
    // events has a title and drafts
    expect(selectByCollection['events']).toEqual({
      id: true,
      slug: true,
      tenant: true,
      title: true,
      _status: true,
    })
  })

  it('carries the title and status through so an editor can read the list', async () => {
    mockFind.mockImplementation(({ collection }: { collection: string }) => {
      if (collection === 'pages') {
        return { docs: [{ id: 3, slug: 'about', tenant: 1, title: 'About Us', _status: 'draft' }] }
      }
      return { docs: [] }
    })

    const results = await findDocumentsWithReferences(
      { collection: 'sharedMedia', id: 7 },
      { includeDrafts: true },
    )

    expect(results).toEqual([
      { collection: 'pages', id: 3, slug: 'about', tenant: 1, title: 'About Us', status: 'draft' },
    ])
  })

  it("runs inside a caller's transaction when given a request", async () => {
    const req = {
      payload: { find: mockFind, logger: mockLogger, config: { collections: collectionsToTest } },
    }

    const reference = { collection: 'sharedMedia', id: 1 }
    // @ts-expect-error - partial PayloadRequest; the finder reads only payload off it
    await findDocumentsWithReferences(reference, { req })

    expect(mockFind).toHaveBeenCalled()
    for (const call of mockFind.mock.calls) {
      expect(call[0].req).toBe(req)
    }
  })

  it("rejects on a failed query when given a request, since the caller's transaction is gone", async () => {
    mockFind.mockImplementation(({ collection }: { collection: string }) => {
      if (collection === 'pages') throw new Error('DB connection failed')
      return { docs: [] }
    })
    const req = {
      payload: { find: mockFind, logger: mockLogger, config: { collections: collectionsToTest } },
    }

    await expect(
      // @ts-expect-error - partial PayloadRequest; the finder reads only payload off it
      findDocumentsWithReferences({ collection: 'sharedMedia', id: 1 }, { req }),
    ).rejects.toThrow('DB connection failed')
  })

  it('returns single match in one collection', async () => {
    mockFind.mockImplementation(({ collection }: { collection: string }) => {
      if (collection === 'posts') {
        return { docs: [{ id: 10, slug: 'my-post', tenant: 1 }] }
      }
      return { docs: [] }
    })

    const results = await findDocumentsWithReferences({ collection: 'sponsors', id: 5 })

    expect(results).toEqual([{ collection: 'posts', id: 10, slug: 'my-post', tenant: 1 }])
  })

  it('returns multiple matches across collections', async () => {
    mockFind.mockImplementation(({ collection }: { collection: string }) => {
      if (collection === 'pages') {
        return {
          docs: [
            { id: 1, slug: 'about', tenant: 1 },
            { id: 2, slug: 'supporters', tenant: 2 },
          ],
        }
      }
      if (collection === 'events') {
        return { docs: [{ id: 20, slug: 'winter-event', tenant: 1 }] }
      }
      return { docs: [] }
    })

    const results = await findDocumentsWithReferences({ collection: 'teams', id: 3 })

    expect(results).toContainEqual({ collection: 'pages', id: 1, slug: 'about', tenant: 1 })
    expect(results).toContainEqual({ collection: 'pages', id: 2, slug: 'supporters', tenant: 2 })
    expect(results).toContainEqual({
      collection: 'events',
      id: 20,
      slug: 'winter-event',
      tenant: 1,
    })
    expect(results).toHaveLength(3)
  })

  it('returns empty array when no matches', async () => {
    const results = await findDocumentsWithReferences({ collection: 'tags', id: 99 })
    expect(results).toEqual([])
  })

  it('uses empty slug for collections without a slug field (e.g. homePages)', async () => {
    mockFind.mockImplementation(({ collection }: { collection: string }) => {
      if (collection === 'homePages') {
        return { docs: [{ id: 5, tenant: 1 }] }
      }
      return { docs: [] }
    })

    const results = await findDocumentsWithReferences({ collection: 'media', id: 7 })

    expect(results).toEqual([{ collection: 'homePages', id: 5, slug: '', tenant: 1 }])
  })

  it('preserves tenant object when populated', async () => {
    mockFind.mockImplementation(({ collection }: { collection: string }) => {
      if (collection === 'pages') {
        return { docs: [{ id: 1, slug: 'about', tenant: { id: 1, slug: 'nwac' } }] }
      }
      return { docs: [] }
    })

    const results = await findDocumentsWithReferences({ collection: 'media', id: 10 })

    expect(results).toEqual([
      { collection: 'pages', id: 1, slug: 'about', tenant: { id: 1, slug: 'nwac' } },
    ])
  })

  it('logs warning and continues on query error', async () => {
    mockFind.mockImplementation(({ collection }: { collection: string }) => {
      if (collection === 'pages') {
        throw new Error('DB connection failed')
      }
      if (collection === 'posts') {
        return { docs: [{ id: 10, slug: 'my-post', tenant: 1 }] }
      }
      return { docs: [] }
    })

    const results = await findDocumentsWithReferences({ collection: 'sponsors', id: 1 })

    expect(mockLogger.warn).toHaveBeenCalledTimes(1)
    expect(mockLogger.warn).toHaveBeenCalledWith(expect.stringContaining('Error querying pages'))
    // Still returns results from other collections
    expect(results).toContainEqual({ collection: 'posts', id: 10, slug: 'my-post', tenant: 1 })
  })
})
