import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { emptyPageMeta, type PageMeta, type Paginated } from '../api/pagination'
import { errorMessage } from '../lib/errors'

const SEARCH_DELAY_MS = 300

export type PageRequest<P> = {
  params: P
  /** Search text after the user stops typing (trimmed). */
  search: string
  page: number
  perPage: number
  /** Pass to the API call so an outdated request is cancelled. */
  signal: AbortSignal
}

export type UsePaginatedQueryOptions<T, P> = {
  fetchPage: (request: PageRequest<P>) => Promise<Paginated<T>>
  /** Filters. Any change reloads from page 1. Compared by value. */
  params: P
  /** Raw search box text: waits for typing to pause before loading. */
  search?: string
  perPage: number
  /** Set false to hold off loading (e.g. until a kitchen is picked). */
  enabled?: boolean
  onError?: (error: unknown) => void
}

export type PaginatedQuery<T> = {
  rows: T[]
  setRows: (update: T[] | ((rows: T[]) => T[])) => void
  meta: PageMeta
  loading: boolean
  /** True once the first answer (or error) has come back. */
  hasLoaded: boolean
  error: string | null
  reload: () => void
  page: number
  setPage: (page: number) => void
}

function isAbort(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError'
}

/**
 * A paged list with search and filters: waits for typing to pause, goes
 * back to page 1 when filters change (in one request), and cancels requests
 * whose answer is no longer wanted so an old answer never replaces a new one.
 */
export function usePaginatedQuery<T, P>({
  fetchPage,
  params,
  search = '',
  perPage,
  enabled = true,
  onError,
}: UsePaginatedQueryOptions<T, P>): PaginatedQuery<T> {
  const [debouncedSearch, setDebouncedSearch] = useState(search.trim())
  const [pageState, setPageState] = useState({ filterKey: '', page: 1 })
  const [reloadTick, setReloadTick] = useState(0)
  const [rows, setRows] = useState<T[]>([])
  const [meta, setMeta] = useState<PageMeta>(() => emptyPageMeta(perPage))
  const [error, setError] = useState<string | null>(null)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)

  useEffect(() => {
    const next = search.trim()
    const timer = window.setTimeout(() => setDebouncedSearch(next), SEARCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [search])

  const paramsKey = JSON.stringify(params ?? null)
  const filterKey = `${paramsKey}|${debouncedSearch}|${perPage}`
  // A page picked under other filters doesn't count: start again at page 1.
  const page = pageState.filterKey === filterKey ? pageState.page : 1
  const requestKey = `${filterKey}|${page}|${reloadTick}`
  const loading = enabled && loadedKey !== requestKey

  const setPage = useCallback(
    (next: number) => setPageState({ filterKey, page: next }),
    [filterKey],
  )
  const reload = useCallback(() => setReloadTick((n) => n + 1), [])

  const runFetch = useEffectEvent((signal: AbortSignal) =>
    fetchPage({ params, search: debouncedSearch, page, perPage, signal }),
  )
  const reportError = useEffectEvent((err: unknown) => onError?.(err))

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    runFetch(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setRows(result.items)
        setMeta(result.meta)
        setError(null)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbort(err)) return
        setError(errorMessage(err, 'Could not load this list.'))
        reportError(err)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadedKey(requestKey)
      })
    return () => controller.abort()
  }, [enabled, requestKey])

  const hasLoaded = loadedKey !== null
  return { rows, setRows, meta, loading, hasLoaded, error, reload, page, setPage }
}
