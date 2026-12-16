'use client'

import { useFilterParamKey } from '@/components/filters/FilterParamsContext'
import { SEARCH_PARAM } from '@/constants/search'
import { useFiltersTotalContext } from '@/contexts/FiltersTotalContext'
import { toFilterQuery } from '@/utilities/filterQuery'
import { normalizeSearchQuery } from '@/utilities/fuzzySearch'
import { cn } from '@/utilities/ui'
import { useSpinDelay } from '@/utilities/useSpinDelay'
import { AlertCircle, Loader2 } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { Dispatch, ReactNode, RefObject, SetStateAction, useEffect, useRef, useState } from 'react'
import { useInView } from 'react-intersection-observer'
import { Card } from './ui/card'

type ListItem = { id: number | string }

/** The shape every list endpoint returns, apart from its items key. */
type ListResult = { hasMore: boolean; total: number; error?: string }

interface InfiniteListOptions<T extends ListItem, R extends ListResult> {
  initialItems: T[]
  initialHasMore: boolean
  initialError?: string
  /** List API route, e.g. `/api/nwac/events`. */
  endpoint: string
  /** Page URL params passed through to the endpoint as filters. */
  filterKeys: readonly string[]
  /** Values for filters missing from the page URL. */
  filterDefaults?: Record<string, string>
  /** Filters the page sets itself rather than reads from its URL; an empty value leaves one out. */
  filters?: Record<string, string>
  /** The `filters` the server rendered the first page with, where they differ from `filters`. */
  initialFilters?: Record<string, string>
  /**
   * The whole filter query the server rendered the first page for, from `toFilterQuery`, when it
   * couldn't read the page URL (a statically rendered page). When the URL asks for other filters, the
   * list shows its loading state instead of `initialItems` until their first page lands.
   */
  renderedQuery?: string
  /** Pulls the page's items out of the endpoint's result. Keep it stable: it's an effect dependency. */
  itemsOf: (result: R) => T[]
  /** Plural label for the list's messages, e.g. "events". */
  itemsLabel: string
}

interface InfiniteListProps<T extends ListItem, R extends ListResult>
  extends InfiniteListOptions<T, R> {
  /** `loadedQuery` is the filter query the shown items were loaded for. */
  renderItem: (item: T, index: number, list: { items: T[]; loadedQuery: string }) => ReactNode
  className?: string
}

const fetchPage = <R,>(
  endpoint: string,
  filterQuery: string,
  offset: number,
  signal: AbortSignal,
): Promise<R> => {
  const query = new URLSearchParams(filterQuery)
  query.set('offset', String(offset))
  return fetch(`${endpoint}?${query}`, { signal }).then((res) => res.json())
}

type RequestRef = RefObject<AbortController | null>

/** Aborts the request in flight, so a page fetched for old filters can't land on the new list. */
const startRequest = (requestRef: RequestRef, setIsLoading: Dispatch<SetStateAction<boolean>>) => {
  requestRef.current?.abort()
  const request = new AbortController()
  requestRef.current = request
  setIsLoading(true)
  return request
}

const endRequest = (
  requestRef: RequestRef,
  request: AbortController,
  setIsLoading: Dispatch<SetStateAction<boolean>>,
) => {
  if (requestRef.current !== request) return
  requestRef.current = null
  setIsLoading(false)
}

/** Items already shown are skipped so an overlapping page can't render duplicate keys. */
const appendNew = <T extends ListItem>(shown: T[], page: T[]): T[] => {
  const shownIds = new Set(shown.map((item) => item.id))
  return [...shown, ...page.filter((item) => !shownIds.has(item.id))]
}

const buildFilterQuery = (
  searchParams: Pick<URLSearchParams, 'get'>,
  paramKey: (key: string) => string,
  filterKeys: readonly string[],
  filterDefaults: Record<string, string>,
  filters: Record<string, string>,
) => {
  const fromUrl = Object.fromEntries(
    filterKeys.map((key) => [key, searchParams.get(paramKey(key)) || filterDefaults[key]]),
  )
  return toFilterQuery({ ...fromUrl, ...filters })
}

/** The filter query now, and the one the server rendered the first page with. */
const useFilterQueries = ({
  filterKeys,
  filterDefaults = {},
  filters = {},
  initialFilters = filters,
  renderedQuery,
}: Pick<
  InfiniteListOptions<ListItem, ListResult>,
  'filterKeys' | 'filterDefaults' | 'filters' | 'initialFilters' | 'renderedQuery'
>) => {
  const searchParams = useSearchParams()
  const paramKey = useFilterParamKey()
  const [initialQuery] = useState(
    () =>
      renderedQuery ??
      buildFilterQuery(searchParams, paramKey, filterKeys, filterDefaults, initialFilters),
  )
  const filterQuery = buildFilterQuery(searchParams, paramKey, filterKeys, filterDefaults, filters)
  // Read once: whether the server rendered other filters than the URL asks for
  const [rendersOtherFilters] = useState(
    renderedQuery !== undefined && filterQuery !== renderedQuery,
  )
  return { filterQuery, initialQuery, rendersOtherFilters }
}

/** None while the server's items are for other filters than the URL's. */
const firstPage = <T,>(initialItems: T[], rendersOtherFilters: boolean): T[] =>
  rendersOtherFilters ? [] : initialItems

const useInfiniteList = <T extends ListItem, R extends ListResult>({
  initialItems,
  initialHasMore,
  initialError,
  endpoint,
  itemsOf,
  itemsLabel,
  ...filterOptions
}: InfiniteListOptions<T, R>) => {
  const { filterQuery, initialQuery, rendersOtherFilters } = useFilterQueries(filterOptions)
  const shownItems = firstPage(initialItems, rendersOtherFilters)
  const [items, setItems] = useState<T[]>(shownItems)
  const [offset, setOffset] = useState(shownItems.length)
  const [hasMoreData, setHasMoreData] = useState(initialHasMore)
  const [isLoading, setIsLoading] = useState(rendersOtherFilters)
  const [error, setError] = useState<string | null>(initialError || null)
  const previousFilterQueryRef = useRef(initialQuery)
  const [loadedQuery, setLoadedQuery] = useState(initialQuery)
  const requestRef = useRef<AbortController | null>(null)
  const { setTotal, setIsUpdating, setTotalCounts } = useFiltersTotalContext()
  const { ref, inView } = useInView({ threshold: 0, triggerOnce: false })

  useEffect(
    () => () => {
      requestRef.current?.abort()
      requestRef.current = null
    },
    [],
  )

  // Start over from the first page when the filters change
  useEffect(() => {
    if (filterQuery === previousFilterQueryRef.current) return
    previousFilterQueryRef.current = filterQuery

    const resetAndFetch = async () => {
      const search = normalizeSearchQuery(new URLSearchParams(filterQuery).get(SEARCH_PARAM))
      const request = startRequest(requestRef, setIsLoading)
      setIsUpdating(true)
      setError(null)
      try {
        const result = await fetchPage<R>(endpoint, filterQuery, 0, request.signal)
        if (request.signal.aborted) return
        if (result.error) {
          setError(result.error)
          setItems([])
          setHasMoreData(false)
          setTotal(0)
          setTotalCounts({ search, failed: true })
          return
        }
        const page = itemsOf(result)
        setItems(page)
        setOffset(page.length)
        setHasMoreData(result.hasMore)
        setTotal(result.total)
        setLoadedQuery(filterQuery)
        setTotalCounts({ search, failed: false })
      } catch (_error) {
        if (request.signal.aborted) return
        setError('An unexpected error occurred. Please try again.')
        setTotalCounts({ search, failed: true })
      } finally {
        // A newer reset that aborted this one is still updating
        if (requestRef.current === request) setIsUpdating(false)
        endRequest(requestRef, request, setIsLoading)
      }
    }

    resetAndFetch()
  }, [endpoint, filterQuery, itemsOf, setTotal, setIsUpdating, setTotalCounts])

  useEffect(() => {
    // The ref catches a reset started earlier in this same commit, before isLoading re-renders
    if (!inView || !hasMoreData || isLoading || requestRef.current) return

    const loadMore = async () => {
      const request = startRequest(requestRef, setIsLoading)
      try {
        const result = await fetchPage<R>(endpoint, filterQuery, offset, request.signal)
        if (request.signal.aborted) return
        if (result.error) {
          setError(result.error)
          setHasMoreData(false)
          return
        }
        const page = itemsOf(result)
        setItems((shown) => appendNew(shown, page))
        setOffset((prevOffset) => prevOffset + page.length)
        setHasMoreData(result.hasMore)
      } catch (_error) {
        if (request.signal.aborted) return
        setError(`An unexpected error occurred while loading more ${itemsLabel}.`)
        setHasMoreData(false)
      } finally {
        endRequest(requestRef, request, setIsLoading)
      }
    }

    loadMore()
  }, [inView, hasMoreData, isLoading, offset, endpoint, filterQuery, itemsOf, itemsLabel])

  return { items, loadedQuery, hasMoreData, isLoading, error, ref }
}

const ListError = ({ itemsLabel, error }: { itemsLabel: string; error: string }) => (
  <Card className="p-6">
    <div className="flex flex-col items-center justify-center text-center space-y-4">
      <AlertCircle className="h-12 w-12 text-destructive" />
      <div className="space-y-2">
        <h3 className="font-semibold text-lg capitalize">Error loading {itemsLabel}</h3>
        <p className="text-muted-foreground">{error}</p>
      </div>
    </div>
  </Card>
)

/** A filtered list that fetches the next page from its API route as the reader scrolls. */
export const InfiniteList = <T extends ListItem, R extends ListResult>({
  renderItem,
  className,
  ...options
}: InfiniteListProps<T, R>) => {
  const { items, loadedQuery, hasMoreData, isLoading, error, ref } = useInfiniteList(options)
  const { isUpdating } = useFiltersTotalContext()
  // Fade the old results only once a refetch for new filters takes long enough to notice
  const isRefetchSlow = useSpinDelay(isUpdating)

  if (error) {
    return <ListError itemsLabel={options.itemsLabel} error={error} />
  }

  if (items.length === 0 && !isLoading) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">
          No {options.itemsLabel} found matching your criteria.
        </p>
      </div>
    )
  }

  return (
    <div
      className={cn(className, 'transition-opacity', isRefetchSlow && 'opacity-50')}
      aria-busy={isUpdating}
    >
      {items.map((item, index) => renderItem(item, index, { items, loadedQuery }))}

      {(hasMoreData || items.length === 0) && (
        <div ref={ref} className="flex justify-center py-8">
          {isLoading && <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />}
        </div>
      )}
    </div>
  )
}
