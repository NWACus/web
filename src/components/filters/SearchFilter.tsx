'use client'

import { Input } from '@/components/ui/input'
import { SEARCH_PARAM, SEARCH_QUERY_MAX_LENGTH } from '@/constants/search'
import { cn } from '@/utilities/ui'
import { Search, X } from 'lucide-react'
import { parseAsString, useQueryState } from 'nuqs'
import { useEffect, useRef, useState } from 'react'
import { useFilterParamKey } from './FilterParamsContext'

const TYPING_DEBOUNCE_MS = 300

/**
 * The free-text search at the top of a list page's filters. It writes the `q` URL param, which the
 * list refetches from; typing is debounced so each keystroke isn't a request.
 *
 * Like the other filters it renders twice, in the sidebar and in the mobile filters, so each copy
 * follows URL changes the other one makes.
 */
export const SearchFilter = ({
  placeholder,
  className,
}: {
  placeholder: string
  className?: string
}) => {
  const paramKey = useFilterParamKey()
  const [urlQuery, setUrlQuery] = useQueryState(
    paramKey(SEARCH_PARAM),
    parseAsString.withDefault(''),
  )
  const [query, setQuery] = useState(urlQuery)
  const inputRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  // What this copy last wrote, or would write once the reader pauses
  const intendedRef = useRef(urlQuery)

  useEffect(() => () => clearTimeout(timerRef.current), [])

  // The URL changed from elsewhere: the back button, the other copy, or the summary's Clear. While
  // this box has focus its text wins, even over Back, because a server navigation from another
  // filter can land with a URL captured before this copy's last write; that write is put back.
  useEffect(() => {
    if (urlQuery === intendedRef.current) return
    if (inputRef.current === document.activeElement) {
      setUrlQuery(intendedRef.current || null)
      return
    }
    clearTimeout(timerRef.current)
    intendedRef.current = urlQuery
    setQuery(urlQuery)
  }, [urlQuery, setUrlQuery])

  const search = (value: string) => {
    setQuery(value)
    const trimmed = value.trim()
    if (trimmed === intendedRef.current) return
    intendedRef.current = trimmed
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(
      () => setUrlQuery(trimmed || null),
      trimmed ? TYPING_DEBOUNCE_MS : 0,
    )
  }

  const clear = () => {
    search('')
    inputRef.current?.focus()
  }

  return (
    // pt-1 leaves room for the focus ring where the filters scroll and would clip it
    <div role="search" className={cn('pt-1', className)}>
      {/* Wraps only the input, so the icons center on it whatever padding the caller adds */}
      <div className="relative">
        <Search
          className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(event) => search(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={SEARCH_QUERY_MAX_LENGTH}
          className="pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-muted-foreground hover:text-foreground"
            onClick={clear}
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">Clear search</span>
          </button>
        )}
      </div>
    </div>
  )
}
