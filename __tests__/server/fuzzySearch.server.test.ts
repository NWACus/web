import { SEARCH_QUERY_MAX_LENGTH } from '@/constants/search'
import {
  type SearchCandidate,
  inIdOrder,
  locationSearchParts,
  normalizeSearchQuery,
  rankBySearch,
  searchPage,
} from '@/utilities/fuzzySearch'

const candidates: SearchCandidate[] = [
  {
    id: 1,
    title: 'Recreational Level I & Avalanche Rescue - Ski/Splitboard/Snowshoe',
    text: 'Mount Baker Ski Area Glacier WA Northwest Mountain School',
  },
  {
    id: 2,
    title: 'Avalanche Rescue',
    text: 'A one-day course on companion rescue with beacons. Three Sisters Backcountry Bend OR',
  },
  {
    id: 3,
    title: "Women's Backcountry Night",
    text: 'Join us for an evening at the Patagonia store Seattle WA',
  },
  { id: 4, title: 'Pro 1', text: 'For avalanche professionals working in operations Bozeman MT' },
]

describe('normalizeSearchQuery', () => {
  it('returns an empty string for missing or blank input', () => {
    expect(normalizeSearchQuery(null)).toBe('')
    expect(normalizeSearchQuery(undefined)).toBe('')
    expect(normalizeSearchQuery('   ')).toBe('')
  })

  it('collapses whitespace', () => {
    expect(normalizeSearchQuery('  avalanche   rescue ')).toBe('avalanche rescue')
  })

  it('drops characters Fuse would read as search operators', () => {
    expect(normalizeSearchQuery('!rescue | ^level$ ="pro"')).toBe('rescue level pro')
  })

  it("drops a token's leading apostrophe but keeps one inside a word", () => {
    expect(normalizeSearchQuery("'rescue women's")).toBe("rescue women's")
  })

  it('caps the length, the word count and each word', () => {
    const words = Array.from({ length: 30 }, (_, i) => `w${i}`).join(' ')
    expect(normalizeSearchQuery(words).split(' ')).toHaveLength(8)
    expect(normalizeSearchQuery('a'.repeat(SEARCH_QUERY_MAX_LENGTH + 50))).toBe('a'.repeat(32))
  })

  it('drops words with no letter or digit, which would have to match exactly', () => {
    expect(normalizeSearchQuery('rescue & recovery')).toBe('rescue recovery')
    expect(normalizeSearchQuery('Level 1 – Ski')).toBe('Level 1 Ski')
    expect(normalizeSearchQuery('- —')).toBe('')
  })

  it('treats a single character as no search', () => {
    expect(normalizeSearchQuery('a')).toBe('')
    expect(normalizeSearchQuery(' ! ')).toBe('')
    expect(normalizeSearchQuery('ab')).toBe('ab')
  })
})

describe('rankBySearch', () => {
  it('tolerates typos', () => {
    expect(rankBySearch(candidates, 'avalanch rescu')).toEqual([2, 1])
    expect(rankBySearch(candidates, 'splitbord')).toEqual([1])
  })

  it('requires every word, each in either the title or the text', () => {
    expect(rankBySearch(candidates, 'rescue bend')).toEqual([2])
    expect(rankBySearch(candidates, 'companion beacons')).toEqual([2])
    expect(rankBySearch(candidates, 'rescue baker')).toEqual([1])
    expect(rankBySearch(candidates, 'pro bozeman')).toEqual([4])
    expect(rankBySearch(candidates, 'pro baker')).toEqual([])
  })

  it('matches a short word only exactly, from the start of a word', () => {
    const passes: SearchCandidate[] = [
      { id: 40, title: 'Snowpack Workshop', text: 'Advanced snowpack assessment' },
      { id: 41, title: 'Observer Training', text: 'Stevens Pass Nordic Center' },
      { id: 42, title: 'Navigation', text: 'Map and compass skills' },
      { id: 43, title: 'Passage Planning', text: '' },
    ]
    expect(rankBySearch(passes, 'pass')).toEqual([43, 41])
    expect(rankBySearch(passes, 'stevens pass')).toEqual([41])
    expect(rankBySearch(passes, 'pasd')).toEqual([])
  })

  it('ignores accents in short words too', () => {
    expect(rankBySearch([{ id: 50, title: 'Café Talk', text: '' }], 'cafe')).toEqual([50])
  })

  it('ranks exact matches above fuzzy ones', () => {
    const decoys: SearchCandidate[] = [
      { id: 20, title: 'Avalanche Rescue', text: 'A weekend course' },
      { id: 21, title: 'Avalanche Rescue', text: 'Three Sisters Backcountry Bend OR' },
    ]
    expect(rankBySearch(decoys, 'rescue bend')[0]).toBe(21)
  })

  it('ignores accents', () => {
    const cafe: SearchCandidate[] = [{ id: 30, title: 'Crème Brûlée Social', text: '' }]
    expect(rankBySearch(cafe, 'brulee')).toEqual([30])
  })

  it('matches words anywhere in long text', () => {
    expect(rankBySearch(candidates, 'bozeman')).toEqual([4])
  })

  it('finds nothing for an unrelated query', () => {
    expect(rankBySearch(candidates, 'xyzzy')).toEqual([])
  })

  it('keeps the candidates order for equally good matches', () => {
    const twins: SearchCandidate[] = [
      { id: 10, title: 'Avalanche Awareness', text: '' },
      { id: 11, title: 'Avalanche Awareness', text: '' },
    ]
    expect(rankBySearch(twins, 'awareness')).toEqual([10, 11])
    expect(rankBySearch([...twins].reverse(), 'awareness')).toEqual([11, 10])
  })
})

describe('locationSearchParts', () => {
  it('spells out the state beside its code', () => {
    expect(locationSearchParts({ placeName: 'Hut', city: 'Durango', state: 'CO' })).toEqual([
      'Hut',
      'Durango',
      'CO',
      'Colorado',
    ])
  })

  it('has nothing to add for a missing location or state', () => {
    expect(locationSearchParts(null)).toEqual([])
    expect(locationSearchParts({ city: 'Online' })).toEqual([
      undefined,
      'Online',
      undefined,
      undefined,
    ])
  })
})

describe('inIdOrder', () => {
  it('orders documents by the ids and skips ids with no document', () => {
    const docs = [{ id: 1 }, { id: 2 }, { id: 3 }]
    expect(inIdOrder(docs, [3, 9, 1])).toEqual([{ id: 3 }, { id: 1 }])
  })
})

describe('searchPage', () => {
  const findByIds = jest.fn(async (ids: number[]) => ids.map((id) => ({ id })).reverse())

  beforeEach(() => findByIds.mockClear())

  const avalanchePage = (offset: number, limit: number) =>
    searchPage({
      query: 'avalanche',
      offset,
      limit,
      findCandidates: async () => candidates,
      findByIds,
    })

  it('returns the first page in ranked order with the total match count', async () => {
    const page = await avalanchePage(0, 2)
    expect(page.docs.map((doc) => doc.id)).toEqual([2, 1])
    expect(page.total).toBe(3)
    expect(page.hasMore).toBe(true)
    expect(findByIds).toHaveBeenCalledWith([2, 1])
  })

  it('returns the last page without more to load', async () => {
    const page = await avalanchePage(2, 2)
    expect(page.docs.map((doc) => doc.id)).toEqual([4])
    expect(page.hasMore).toBe(false)
  })

  it('clamps an offset or limit the query string made nonsense of', async () => {
    expect((await avalanchePage(-5, 2)).docs.map((doc) => doc.id)).toEqual([2, 1])
    expect((await avalanchePage(0, -1)).docs.map((doc) => doc.id)).toEqual([2])
    expect((await avalanchePage(Number.NaN, Number.NaN)).docs.map((doc) => doc.id)).toEqual([2])
    const huge = await avalanchePage(0, Number.POSITIVE_INFINITY)
    expect(huge.docs).toHaveLength(3)
    expect(huge.hasMore).toBe(false)
  })

  it("caps a page at the caller's maxPageSize", async () => {
    const page = await searchPage({
      query: 'avalanche',
      offset: 0,
      limit: 200,
      maxPageSize: 2,
      findCandidates: async () => candidates,
      findByIds,
    })
    expect(page.docs.map((doc) => doc.id)).toEqual([2, 1])
    expect(page.hasMore).toBe(true)
  })

  it("doesn't fetch documents past the last match", async () => {
    const page = await avalanchePage(10, 2)
    expect(page).toEqual({ docs: [], hasMore: false, total: 3 })
    expect(findByIds).not.toHaveBeenCalled()
  })
})
