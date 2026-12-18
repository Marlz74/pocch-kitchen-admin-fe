export type PageMeta = {
  currentPage: number
  perPage: number
  total: number
  lastPage: number
}

export type Paginated<T> = {
  items: T[]
  meta: PageMeta
}

export function mapPageMeta(
  meta: Record<string, unknown> | undefined,
  fallbackTotal: number,
  fallbackPerPage = 15,
): PageMeta {
  return {
    currentPage: Number(meta?.current_page ?? 1),
    perPage: Number(meta?.per_page ?? fallbackPerPage),
    total: Number(meta?.total ?? fallbackTotal),
    lastPage: Number(meta?.last_page ?? 1),
  }
}

export const emptyPageMeta = (perPage = 15): PageMeta => ({
  currentPage: 1,
  perPage,
  total: 0,
  lastPage: 1,
})

/** Most pages we will walk through for "load everything" lists. */
export const MAX_ALL_PAGES = 20

/**
 * Load every page of a list, one page after another, so nothing past the
 * first page is silently dropped. Stops after `maxPages` as a safety net.
 */
export async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<Paginated<T>>,
  maxPages = MAX_ALL_PAGES,
): Promise<T[]> {
  const first = await fetchPage(1)
  const items = [...first.items]
  const lastPage = Math.min(first.meta.lastPage, maxPages)
  for (let page = 2; page <= lastPage; page += 1) {
    const next = await fetchPage(page)
    items.push(...next.items)
    if (next.items.length === 0) break
  }
  return items
}
