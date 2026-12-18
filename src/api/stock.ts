import { apiGet, apiPatch, apiPost } from './client'
import { mapPageMeta, type Paginated } from './pagination'

export type StockMovementType = 'add_stock' | 'sold' | 'waste' | 'adjustment'

export type StockItem = {
  id: string
  slug: string
  name: string
  unit: string
  remaining_quantity: number
  low_stock_at: number | null
  is_low_stock: boolean
  is_active: boolean
  kitchen: {
    id: string
    name: string
    code: string
  } | null
  meal: {
    id: string
    name: string
    quantity_per_sale: number
  } | null
  created_at: string | null
  updated_at: string | null
}

export type StockMovement = {
  id: string
  type: StockMovementType
  type_label: string
  change_label: string
  quantity_delta: number
  quantity_after: number
  reason: string | null
  reference_type: string | null
  reference_id: number | null
  actor: { id: string; name: string } | null
  occurred_at: string | null
}

export async function fetchStockItems(params: {
  kitchen_uuid?: string
  search?: string
  active_only?: boolean
  low_stock_only?: boolean
  page?: number
  perPage?: number
  signal?: AbortSignal
}): Promise<Paginated<StockItem>> {
  const perPage = params.perPage ?? 20
  const { data, meta } = await apiGet<StockItem[]>(
    '/stock/items',
    {
      kitchen_uuid: params.kitchen_uuid || undefined,
      search: params.search || undefined,
      active_only: params.active_only ? 1 : undefined,
      low_stock_only: params.low_stock_only ? 1 : undefined,
      page: params.page,
      per_page: perPage,
    },
    { signal: params.signal },
  )
  return {
    items: data,
    meta: mapPageMeta(meta, data.length, perPage),
  }
}

export async function createStockItem(payload: {
  kitchen_uuid: string
  name: string
  unit?: string
  low_stock_at?: number | null
  is_active?: boolean
  meal_uuid?: string | null
  quantity_per_sale?: number
  opening_quantity?: number
}): Promise<StockItem> {
  const { data } = await apiPost<StockItem>('/stock/items', payload)
  return data
}

export async function updateStockItem(
  id: string,
  payload: {
    name?: string
    unit?: string
    low_stock_at?: number | null
    is_active?: boolean
    meal_uuid?: string | null
    quantity_per_sale?: number
  },
): Promise<StockItem> {
  const { data } = await apiPatch<StockItem>(`/stock/items/${id}`, payload)
  return data
}

export async function addStock(
  id: string,
  payload: { quantity: number; reason?: string },
): Promise<StockItem> {
  const { data } = await apiPost<StockItem>(`/stock/items/${id}/add-stock`, payload)
  return data
}

export async function recordWaste(
  id: string,
  payload: { quantity: number; reason?: string },
): Promise<StockItem> {
  const { data } = await apiPost<StockItem>(`/stock/items/${id}/waste`, payload)
  return data
}

export async function setStockCount(
  id: string,
  payload: { quantity: number; reason?: string },
): Promise<StockItem> {
  const { data } = await apiPost<StockItem>(`/stock/items/${id}/adjust`, payload)
  return data
}

export async function fetchStockMovements(
  id: string,
  params?: { type?: string; page?: number; perPage?: number },
): Promise<Paginated<StockMovement>> {
  const perPage = params?.perPage ?? 20
  const { data, meta } = await apiGet<StockMovement[]>(`/stock/items/${id}/movements`, {
    type: params?.type && params.type !== 'all' ? params.type : undefined,
    page: params?.page,
    per_page: perPage,
  })
  return {
    items: data,
    meta: mapPageMeta(meta, data.length, perPage),
  }
}
