import { highlightSegments, startsWithFuzzy } from '@/utilities/highlightMatches'

const marked = (text: string, query: string) =>
  highlightSegments(text, query)
    .filter((segment) => segment.match)
    .map((segment) => segment.text)

describe('startsWithFuzzy', () => {
  it('matches a word that starts with the query word', () => {
    expect(startsWithFuzzy('avalanche', 'avalanch')).toBe(true)
    expect(startsWithFuzzy('rescue', 'rescue')).toBe(true)
  })

  it('forgives the typos the search forgives', () => {
    expect(startsWithFuzzy('splitboard', 'splitbord')).toBe(true)
    expect(startsWithFuzzy('avalanche', 'avlanche')).toBe(true)
  })

  it('matches a short query word only exactly', () => {
    expect(startsWithFuzzy('passage', 'pass')).toBe(true)
    expect(startsWithFuzzy('assessment', 'pass')).toBe(false)
    expect(startsWithFuzzy('past', 'pass')).toBe(false)
  })

  it('never forgives a typo in the first letter', () => {
    expect(startsWithFuzzy('avalanche', 'bvalanche')).toBe(false)
  })

  it("doesn't match a different word", () => {
    expect(startsWithFuzzy('recovery', 'rescue')).toBe(false)
    expect(startsWithFuzzy('ski', 'splitboard')).toBe(false)
  })
})

describe('highlightSegments', () => {
  it('marks whole words matching any search word and keeps the rest as is', () => {
    expect(highlightSegments('Avalanche Rescue in Bend', 'rescu bend')).toEqual([
      { text: 'Avalanche ', match: false },
      { text: 'Rescue', match: true },
      { text: ' in ', match: false },
      { text: 'Bend', match: true },
    ])
  })

  it("doesn't mark assessment for a search for stevens pass", () => {
    expect(marked('Advanced snowpack assessment at Stevens Pass', 'stevens pass')).toEqual([
      'Stevens',
      'Pass',
    ])
  })

  it('only matches from the start of a word', () => {
    expect(marked('A weekend in Bend', 'bend')).toEqual(['Bend'])
  })

  it('splits words on punctuation but keeps an apostrophe inside one', () => {
    expect(marked('Recreational Level 1 – Ski/Splitboard', 'splitbord')).toEqual(['Splitboard'])
    expect(marked("Women's Backcountry Night", 'womens')).toEqual(["Women's"])
  })

  it('ignores case and accents', () => {
    expect(marked('Crème Brûlée Social', 'BRULEE')).toEqual(['Brûlée'])
  })

  it('marks nothing for a search too short to apply or with only operators', () => {
    expect(marked('Avalanche Awareness', 'a')).toEqual([])
    expect(marked('Avalanche Awareness', '!!')).toEqual([])
    expect(highlightSegments('Avalanche Awareness', '')).toEqual([
      { text: 'Avalanche Awareness', match: false },
    ])
  })
})
