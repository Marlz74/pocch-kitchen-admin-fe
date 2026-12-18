import { apiGet } from './client'
import { mapPageMeta, type Paginated } from './pagination'

/** What the kitchen team prepared in a date range. No money: this is for the kitchen. */
export type KitchenSummary = {
  from: string
  to: string
  orders_prepared: number
  portions_prepared: number
  on_time: number
  late: number
  /** null when nothing was prepared yet */
  on_time_percent: number | null
  average_prep_minutes: number | null
  cooking_now: number
  top_meals: Array<{ meal_name: string; portions: number }>
  days: Array<{ date: string; orders: number; late: number }>
}

export type KitchenHistoryRow = {
  id: string
  order_number: string
  customer_name: string | null
  status: string
  preparing_at: string | null
  ready_by: string | null
  ready_at: string | null
  prep_minutes_taken: number
  on_time: boolean
  /** Food lines only. */
  items: Array<{ meal_name: string; quantity: number }>
}

type Range = { kitchen_uuid: string; from: string; to: string }

export async function fetchKitchenSummary(range: Range): Promise<KitchenSummary> {
  const { data } = await apiGet<KitchenSummary>('/kitchen-screen/reports', range)
  return data
}

export async function fetchKitchenHistory(
  params: Range & { search?: string; page?: number; perPage?: number },
): Promise<Paginated<KitchenHistoryRow>> {
  const perPage = params.perPage ?? 15
  const { data, meta } = await apiGet<KitchenHistoryRow[]>('/kitchen-screen/history', {
    kitchen_uuid: params.kitchen_uuid,
    from: params.from,
    to: params.to,
    search: params.search?.trim() || undefined,
    page: params.page,
    per_page: perPage,
  })
  return { items: data, meta: mapPageMeta(meta, data.length, perPage) }
}
