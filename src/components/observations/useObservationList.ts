'use client'

/**
 * One page of the showing tab's list, for the map's viewport (inventory row O11).
 *
 * Fetched from `/api/<center>/observations/…/list` whenever the tab, filters, sort, page or
 * viewport change. Filter changes wait 150ms, as the widget's do, so a burst of checkbox clicks
 * is one request; the viewport arrives already debounced by the map. A change of tab, sort or page
 * is one click and asks at once, also as the widget does. A newer request aborts the one in
 * flight, so a slow response can never land over a newer one. While the map is moving to
 * somewhere the viewer sent it, the list waits for it to land.
 */
import { useEffect, useState } from 'react'

import type { ObservationKind } from '@/services/nac/model/observation'
import type { ObservationListResponse } from '@/services/nac/observations/cards'
import type { ListState } from '@/services/nac/observations/filters'
import type { BBox } from '@/services/nac/observations/listParams'
import { tabPath } from '@/services/nac/observations/routes'

const FILTER_DEBOUNCE_MS = 150

export type ListStatus =
  | { state: 'waiting' }
  | { state: 'loading' }
  | { state: 'ready'; data: ObservationListResponse }
  | { state: 'error' }

interface ListQuery {
  centerSlug: string
  kind: ObservationKind
  /** The viewer's query string (`writeFilters`), plus explicit dates. */
  search: string
  /** The sort and page, which `search` also carries; a change in them isn't debounced. */
  list: ListState
  bbox: BBox | null
  /** The map is on its way somewhere else; its viewport is about to change. */
  moving?: boolean
}

function listUrl({ centerSlug, kind, search, bbox }: ListQuery & { bbox: BBox }): string {
  const params = new URLSearchParams(search)
  params.set('bbox', bbox.map((value) => value.toFixed(5)).join(','))
  return `/api/${centerSlug}${tabPath(kind)}/list?${params.toString()}`
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

async function fetchList(url: string, signal: AbortSignal): Promise<ObservationListResponse> {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(String(res.status))
  return res.json()
}

const LOADING: ListStatus = { state: 'loading' }

/** What the list was last asked for: its tab, and the tab, sort and page together. */
interface Answer {
  kind: ObservationKind
  step: string
  status: ListStatus
}

export function useObservationList(query: ListQuery): ListStatus {
  const { centerSlug, kind, search, bbox, list, moving = false } = query
  const bboxKey = bbox?.join(',') ?? null
  const step = `${kind}|${list.sortBy}|${list.sortOrder}|${list.page}`
  const [answer, setAnswer] = useState<Answer>({ kind, step, status: { state: 'waiting' } })

  useEffect(() => {
    const setStatus = (status: ListStatus) => setAnswer({ kind, step, status })
    if (!bbox) {
      setStatus({ state: 'waiting' })
      return
    }
    if (moving) {
      setStatus(LOADING)
      return
    }
    const controller = new AbortController()
    const load = () => {
      setStatus(LOADING)
      fetchList(listUrl({ centerSlug, kind, search, list, bbox }), controller.signal)
        .then((data) => setStatus({ state: 'ready', data }))
        .catch((error) => {
          if (!isAbort(error)) setStatus({ state: 'error' })
        })
    }
    // `answer` as of this render: whether the reader has just changed tab, sort or page.
    const timer = window.setTimeout(load, answer.step === step ? FILTER_DEBOUNCE_MS : 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
    // `bboxKey` stands for `bbox`, whose identity changes more often than its value; `search`
    // carries `list`; and `answer` is read, not a reason to ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerSlug, kind, search, bboxKey, moving])

  // One tab's cards are never shown under the other's name while its own are on their way.
  return answer.kind === kind ? answer.status : LOADING
}
