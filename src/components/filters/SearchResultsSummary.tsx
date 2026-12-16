'use client'

import { SEARCH_PARAM } from '@/constants/search'
import { useFiltersTotalContext } from '@/contexts/FiltersTotalContext'
import { normalizeSearchQuery } from '@/utilities/fuzzySearch'
import { cn } from '@/utilities/ui'
import { useSpinDelay } from '@/utilities/useSpinDelay'
import { Search, X } from 'lucide-react'
import { parseAsString, useQueryState } from 'nuqs'
import { useFilterParamKey } from './FilterParamsContext'

const matchCount = (total: number, docLabel: string, docLabelSingular: string) => {
  if (total === 0) return `No ${docLabel} match`
  return `${total} ${total === 1 ? docLabelSingular : docLabel} ${total === 1 ? 'matches' : 'match'}`
}

/**
 * Above the list, says that a free-text search is narrowing and reordering it, since the search box
 * sits in the filters (off-screen on phones). A one-character search does nothing, so it shows nothing.
 *
 * While the list refetches it keeps describing the results still on screen, and only says
 * "Searching for …" once the refetch has taken long enough to notice.
 */
export const SearchResultsSummary = ({
  docLabel,
  docLabelSingular,
  className,
}: {
  docLabel: string
  docLabelSingular: string
  className?: string
}) => {
  const paramKey = useFilterParamKey()
  const [query, setQuery] = useQueryState(paramKey(SEARCH_PARAM), parseAsString.withDefault(''))
  const { total, isUpdating, totalCounts } = useFiltersTotalContext()
  const searchedFor = normalizeSearchQuery(query)
  // The list hasn't caught up with the URL yet, or is refetching for it
  const isPending = isUpdating || totalCounts.search !== searchedFor
  const showSearching = useSpinDelay(isPending)
  const shownSearch = showSearching ? searchedFor : totalCounts.search
  const lead = showSearching
    ? 'Searching for '
    : totalCounts.failed
      ? "Couldn't load results for "
      : `${matchCount(total, docLabel, docLabelSingular)} `
  const isRanked = !showSearching && !totalCounts.failed && total > 1

  const clear = () => {
    // A focused search box puts its own text back in the URL, so let go of it first
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    setQuery(null)
  }

  return (
    <div aria-live="polite">
      {shownSearch && (
        <div
          className={cn(
            'flex items-center gap-3 rounded-md border bg-muted px-4 py-2 text-sm',
            className,
          )}
        >
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p className="grow">
            {lead}
            <span className="font-semibold">“{shownSearch}”</span>
            {isRanked && ', best matches first'}
          </p>
          <button
            type="button"
            onClick={clear}
            className="flex shrink-0 items-center gap-1 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            Clear search
          </button>
        </div>
      )}
    </div>
  )
}
