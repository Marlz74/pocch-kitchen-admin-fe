import { apiGet, apiGetPublic, apiPost } from './client'
import { mapPageMeta, type Paginated } from './pagination'

export type SalesExportLink = {
  id: string
  kitchen_id?: string | null
  kitchen_name?: string | null
  day: string
  day_from?: string
  day_to?: string | null
  is_range?: boolean
  expires_at?: string | null
  revoked_at?: string | null
  active: boolean
  created_by_name?: string | null
  created_at?: string | null
  token?: string | null
  public_url?: string | null
}

export type PublicSalesChannelRow = {
  channel: string
  label: string
  count: number
  total_kobo: number
}

export type PublicSalesOrderItem = {
  meal_name: string
  quantity: number
  unit_base_price_kobo: number
  unit_discount_kobo: number
  unit_price_kobo: number
  line_total_kobo: number
  discount_bps: number
}

export type PublicSalesOrder = {
  id: string
  order_number: string
  status: string
  channel: string
  channel_label: string
  customer_name?: string | null
  subtotal_kobo: number
  discount_kobo: number
  total_kobo: number
  ordered_at?: string | null
  items: PublicSalesOrderItem[]
}

export type PublicSalesSummary = {
  from: string
  to: string
  day?: string
  day_to?: string
  is_range: boolean
  kitchen: {
    id: string
    name: string
    code?: string
  } | null
  currency_code: string
  orders_count: number
  gross_sales_kobo: number
  average_order_kobo: number
  by_channel: PublicSalesChannelRow[]
  /** @deprecated Orders load from `/public/sales/:token/orders` */
  orders?: PublicSalesOrder[]
  expires_at?: string | null
  generated_at?: string
}

export async function fetchExportLinks(query?: {
  page?: number
  perPage?: number
  signal?: AbortSignal
}): Promise<Paginated<SalesExportLink>> {
  const res = await apiGet<SalesExportLink[]>(
    '/export-links',
    {
      page: query?.page,
      per_page: query?.perPage,
    },
    { signal: query?.signal },
  )
  return {
    items: res.data,
    meta: mapPageMeta(res.meta, res.data.length, query?.perPage ?? 20),
  }
}

export async function createExportLink(payload: {
  kitchen_uuid: string
  day_from: string
  day_to: string
  expires_at?: string
}) {
  return apiPost<SalesExportLink>('/export-links', payload)
}

export async function revokeExportLink(uuid: string) {
  return apiPost<SalesExportLink>(`/export-links/${uuid}/revoke`)
}

export async function fetchPublicSalesSummary(token: string) {
  return apiGetPublic<PublicSalesSummary>(
    `/public/sales/${encodeURIComponent(token)}`,
  )
}

export async function fetchPublicSalesOrders(
  token: string,
  params?: { page?: number; perPage?: number },
): Promise<Paginated<PublicSalesOrder>> {
  const perPage = params?.perPage ?? 25
  const { data, meta } = await apiGetPublic<PublicSalesOrder[]>(
    `/public/sales/${encodeURIComponent(token)}/orders`,
    {
      page: params?.page,
      per_page: perPage,
    },
  )
  return {
    items: data ?? [],
    meta: mapPageMeta(meta, data?.length ?? 0, perPage),
  }
}
