import { SEARCH_QUERY_MAX_LENGTH } from '@/constants/search'
import { getStateLabel } from '@/fields/location/states'
import Fuse, { type Expression } from 'fuse.js'

// Fuse's extended search reads these as operators (`|` OR, `!` NOT, `^`/`$` anchors, `=`/`"` exact)
const OPERATOR_CHARACTERS = /[|!^=$"]/g
// A token starting with an apostrophe becomes an exact include-match; one mid-word (women's) is kept
const LEADING_APOSTROPHES = /(^|\s)'+/g
// Any run of whitespace separates words
const WHITESPACE_RUNS = /\s+/
// A word with a letter or digit; one of only punctuation (&, -, —) would have to match exactly
const HAS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u
// The accent marks NFD splits off a letter, so é compares as e
const COMBINING_MARKS = /\p{M}/gu
// Characters a RegExp reads as syntax, escaped so a search word matches literally
const REGEX_SYNTAX = /[.*+?^${}()|[\]\\]/g

// Fuse's bitap matcher handles at most 32 characters at once; longer words cost far more to match
const MAX_WORD_LENGTH = 32
const MAX_WORDS = 8
// A single character matches nearly everything, so it isn't treated as a search
const MIN_QUERY_LENGTH = 2

const DEFAULT_MAX_PAGE_SIZE = 50

/**
 * Words this short only match exactly, from the start of a word: allowing one typo in "pass" already
 * matches "ass" in assessment.
 */
const SHORT_WORD_MAX_LENGTH = 4

export const isShortWord = (word: string) => word.length <= SHORT_WORD_MAX_LENGTH

/** Lowercased with accents dropped, so matching ignores both. */
export const foldText = (text: string) =>
  text.normalize('NFD').replace(COMBINING_MARKS, '').toLowerCase()

/** Whether some word in the text starts with `word`; both already folded. */
const startsAWordIn = (text: string, word: string) =>
  new RegExp(`(?:^|[^\\p{L}\\p{N}])${word.replace(REGEX_SYNTAX, '\\$&')}`, 'u').test(text)

/**
 * The reader's search text as space-separated words: operator characters dropped, and the length,
 * word count and word size capped. Empty when there's nothing worth searching for.
 */
export function normalizeSearchQuery(raw: string | null | undefined): string {
  if (!raw) return ''
  const query = raw
    .slice(0, SEARCH_QUERY_MAX_LENGTH)
    .replace(OPERATOR_CHARACTERS, ' ')
    .replace(LEADING_APOSTROPHES, '$1')
    .split(WHITESPACE_RUNS)
    .filter((word) => HAS_LETTER_OR_DIGIT.test(word))
    .slice(0, MAX_WORDS)
    .map((word) => word.slice(0, MAX_WORD_LENGTH))
    .join(' ')
  return query.length >= MIN_QUERY_LENGTH ? query : ''
}

/** One document's searchable text: its title, and everything else worth matching joined into `text`. */
export type SearchCandidate = { id: number; title: string; text: string }

export function joinSearchText(parts: (string | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

type SearchableLocation = {
  placeName?: string | null
  city?: string | null
  state?: string | null
}

/** A location's searchable words, with the state spelled out so "colorado" finds CO. */
export function locationSearchParts(location: SearchableLocation | null | undefined) {
  if (!location) return []
  const { placeName, city, state } = location
  return [placeName, city, state, state && getStateLabel(state)]
}

// Fuse's extended search reads a leading apostrophe as "includes exactly"
const fusePattern = (word: string) => (isShortWord(word) ? `'${word}` : word)

/**
 * Candidate ids ranked by how well they match a normalized query, best first. Ties keep the
 * candidates' order.
 *
 * Every word must match in either the title or the text, so "rescue bend" finds a course titled
 * Avalanche Rescue in Bend. Longer words match fuzzily, so "avalanch rescu" still finds avalanche
 * rescue; short ones only exactly, from the start of a word.
 */
export function rankBySearch(candidates: SearchCandidate[], query: string): number[] {
  const folded = candidates.map(({ id, title, text }) => ({
    id,
    title: foldText(title),
    text: foldText(text),
  }))
  const fuse = new Fuse(folded, {
    keys: [
      { name: 'title', weight: 2 },
      { name: 'text', weight: 1 },
    ],
    threshold: 0.3,
    ignoreLocation: true,
    useExtendedSearch: true,
  })
  const words = foldText(query).split(' ')
  const inTitleOrText = (word: string): Expression => ({
    $or: [{ title: fusePattern(word) }, { text: fusePattern(word) }],
  })
  const everyWordInTitleOrText: Expression = { $and: words.map(inTitleOrText) }
  // Fuse finds a short word anywhere, even mid-word; keep only those starting a word
  const shortWords = words.filter(isShortWord)
  const startsWords = ({ title, text }: SearchCandidate) =>
    shortWords.every((word) => startsAWordIn(title, word) || startsAWordIn(text, word))
  return fuse
    .search(everyWordInTitleOrText)
    .filter((result) => startsWords(result.item))
    .map((result) => result.item.id)
}

export function inIdOrder<T extends { id: number }>(docs: T[], ids: number[]): T[] {
  const byId = new Map(docs.map((doc) => [doc.id, doc]))
  return ids.flatMap((id) => byId.get(id) ?? [])
}

export interface SearchPage<T> {
  docs: T[]
  hasMore: boolean
  total: number
}

interface SearchPageOptions<T> {
  query: string
  offset: number
  limit: number
  /** Every document the list's other filters allow, in the order ties should fall. */
  findCandidates: () => Promise<SearchCandidate[]>
  /** The full documents for one page of ids, in any order. */
  findByIds: (ids: number[]) => Promise<T[]>
  /** The most documents one page loads in full, whatever `limit` asks for. */
  maxPageSize?: number
}

/** The API's offset and limit come straight from the query string; keep them to a sane page. */
function clampPage(offset: number, limit: number, maxPageSize: number) {
  const start = Math.max(0, Math.floor(offset) || 0)
  const size = Math.min(Math.max(1, Math.floor(limit) || 1), maxPageSize)
  return { start, end: start + size }
}

/** One page of a fuzzy search, ranked by relevance over every candidate rather than by the database. */
export async function searchPage<T extends { id: number }>({
  query,
  offset,
  limit,
  findCandidates,
  findByIds,
  maxPageSize = DEFAULT_MAX_PAGE_SIZE,
}: SearchPageOptions<T>): Promise<SearchPage<T>> {
  const { start, end } = clampPage(offset, limit, maxPageSize)
  const rankedIds = rankBySearch(await findCandidates(), query)
  const pageIds = rankedIds.slice(start, end)
  const docs = pageIds.length > 0 ? inIdOrder(await findByIds(pageIds), pageIds) : []
  return {
    docs,
    hasMore: end < rankedIds.length,
    total: rankedIds.length,
  }
}
