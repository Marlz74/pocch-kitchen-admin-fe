import { apiGet } from './client'

export type OverviewStats = {
  sales_kobo: number
  order_count: number
  active_orders: number
  cancelled_orders: number
  discount_kobo: number
  grants_today: number
}

export type OverviewOrder = {
  id: string
  order_number: string
  customer_name: string | null
  channel: string
  status: string
  total_kobo: number
  kitchen_name: string | null
  ordered_at: string | null
}

export type OverviewAttention = {
  meal_id: string | null
  meal_name: string | null
  kitchen_name: string | null
  portions_remaining: number
}

export type OverviewChannelSales = {
  channel: string
  order_count: number
  sales_kobo: number
}

export type OverviewSeriesPoint = {
  date: string
  sales_kobo: number
  order_count: number
}

export type Overview = {
  timezone: string
  from: string
  to: string
  stats: OverviewStats
  sales_by_channel: OverviewChannelSales[]
  sales_series: OverviewSeriesPoint[]
  recent_orders: OverviewOrder[]
  attention: {
    low_portions: OverviewAttention[]
  }
  generated_at: string
}

export async function fetchOverview(params?: {
  kitchen_uuid?: string
  from?: string
  to?: string
}): Promise<Overview> {
  const { data } = await apiGet<Overview>('/overview', {
    kitchen_uuid: params?.kitchen_uuid,
    from: params?.from,
    to: params?.to,
  })
  return data
}
