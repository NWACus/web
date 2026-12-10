import { foldText, isShortWord, normalizeSearchQuery } from '@/utilities/fuzzySearch'

// The search's tolerance: Fuse's 0.3 threshold allows errors up to 30% of a word's length
const ERRORS_PER_LETTER = 0.3
// A word is a run of letters or digits, keeping an apostrophe inside it (women's)
const WORDS = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu

/** Levenshtein distance: the fewest insertions, deletions and substitutions turning a into b. */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      const substitution = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, substitution)
    }
    previous = current
  }
  return previous[b.length]
}

/**
 * Whether a word starts with the query word: exactly for a short query word, otherwise give or take
 * the typos the search forgives, past the first letter.
 */
export function startsWithFuzzy(word: string, queryWord: string): boolean {
  if (isShortWord(queryWord)) return word.startsWith(queryWord)
  if (word[0] !== queryWord[0]) return false
  const allowed = Math.floor(queryWord.length * ERRORS_PER_LETTER)
  const shortest = Math.max(1, queryWord.length - allowed)
  const longest = Math.min(word.length, queryWord.length + allowed)
  for (let length = shortest; length <= longest; length++) {
    if (editDistance(word.slice(0, length), queryWord) <= allowed) return true
  }
  return false
}

export type HighlightSegment = { text: string; match: boolean }

/**
 * Splits text into runs to show plainly and whole words to highlight because they match a word of
 * the search. Only word starts count, so "bend" lights up Bend but not weekend.
 */
export function highlightSegments(text: string, query: string): HighlightSegment[] {
  const queryWords = foldText(normalizeSearchQuery(query)).split(' ').filter(Boolean)
  const segments: HighlightSegment[] = []
  let shownUpTo = 0
  for (const { 0: word, index } of text.matchAll(WORDS)) {
    const folded = foldText(word)
    if (!queryWords.some((queryWord) => startsWithFuzzy(folded, queryWord))) continue
    if (index > shownUpTo) segments.push({ text: text.slice(shownUpTo, index), match: false })
    segments.push({ text: word, match: true })
    shownUpTo = index + word.length
  }
  if (shownUpTo < text.length) segments.push({ text: text.slice(shownUpTo), match: false })
  return segments
}
