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
