import { apiDelete, apiDownload, apiGet, apiPatch, apiPost } from './client'
import { fetchAllPages, mapPageMeta, type Paginated } from './pagination'

/** Quantities arrive as decimal strings ("2.500"). */
export type Qty = string

export const STORE_CATEGORIES = [
  { value: 'grains', label: 'Grains & flour' },
  { value: 'protein', label: 'Meat, fish & eggs' },
  { value: 'spices', label: 'Spices & seasoning' },
  { value: 'oil', label: 'Oil' },
  { value: 'vegetables', label: 'Vegetables' },
  { value: 'drinks', label: 'Drinks' },
  { value: 'other', label: 'Other' },
]

export const STORE_UNITS = ['kg', 'g', 'L', 'ml', 'piece', 'pack', 'bag', 'tin', 'crate', 'carton', 'bottle', 'sachet']

export const OUTPUT_UNITS = ['portion', 'cut', 'piece', 'plate', 'pack', 'litre', 'bowl']

export const RETURN_REASONS = [
  { value: 'unsold', label: 'Not sold' },
  { value: 'spoiled', label: 'Spoiled' },
  { value: 'wrong_order', label: 'Wrong order' },
  { value: 'other', label: 'Other' },
]

/** "2.500" → "2.5", "60.000" → "60". */
export function qty(value: Qty | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  if (!Number.isFinite(n)) return String(value)
  return n.toLocaleString('en-NG', { maximumFractionDigits: 3 })
}

/** Units that read the same for one or many. */
const SAME_PLURAL = new Set(['kg', 'g', 'L', 'ml'])

/** "1 portion", "10 pieces", "2.5 kg". */
export function unitLabel(value: Qty | number | null | undefined, unit: string): string {
  const n = Number(value ?? 0)
  const word = n === 1 || SAME_PLURAL.has(unit) ? unit : `${unit}s`
  return `${qty(n)} ${word}`
}

/** A unit name on its own, for lists: "portions", "kg". */
export function unitPlural(unit: string): string {
  return SAME_PLURAL.has(unit) ? unit : `${unit}s`
}

/** Share of a in b as a whole percent, or null when b is 0. */
export function share(a: Qty | number, b: Qty | number): number | null {
  const total = Number(b)
  return total > 0 ? Math.round((Number(a) / total) * 100) : null
}

export function categoryLabel(value: string): string {
  return STORE_CATEGORIES.find((c) => c.value === value)?.label ?? value
}

export type StoreItem = {
  id: string
  name: string
  unit: string
  category: string
  track_balance: boolean
  on_hand: Qty | null
  low_stock_at: Qty | null
  is_low: boolean
  is_active: boolean
  updated_at: string | null
}

export type StoreMovement = {
  id: string
  type: 'received' | 'taken' | 'returned' | 'damaged' | 'counted' | 'reversal'
  type_label: string
  quantity_delta: Qty
  balance_after: Qty | null
  reason: string | null
  by: string | null
  occurred_at: string
}

export type StoreListEntry = {
  id: string
  name: string
  unit?: string
  is_active: boolean
}

export type StoreList = 'processed-items' | 'destinations'

export type BatchStatus = 'open' | 'closed' | 'voided'

export const BATCH_STATUS: Record<BatchStatus, { label: string; tone: 'info' | 'success' | 'neutral' }> = {
  open: { label: 'Cooking', tone: 'info' },
  closed: { label: 'Closed', tone: 'success' },
  voided: { label: 'Voided', tone: 'neutral' },
}

export type BatchInput = {
  id: string
  store_item_id: string
  item: string
  unit: string
  tracked: boolean
  taken: Qty
  used: Qty
  returned: Qty
  damaged: Qty
  unaccounted: Qty
  remark: string | null
}

export type BatchDispatch = {
  id: string
  destination_id: string
  destination: string
  sent: Qty
  returned: Qty
  return_reason: string | null
  remark: string | null
  sent_at: string
  returned_at: string | null
}

export type BatchOutput = {
  id: string
  processed_item_id: string
  item: string
  unit: string
  produced: Qty
  wasted: Qty
  sent: Qty
  returned: Qty
  not_sent: Qty
  remark: string | null
  dispatches: BatchDispatch[]
}

export type ProductionBatch = {
  id: string
  number: string
  title: string
  cooked_on: string
  status: BatchStatus
  notes: string | null
  opened_by: string | null
  closed_by?: string | null
  closed_at: string | null
  voided_by?: string | null
  voided_at: string | null
  void_reason: string | null
  created_at: string
  inputs_count?: number
  inputs?: BatchInput[]
  outputs?: BatchOutput[]
}

export type StoreReport = {
  from: string
  to: string
  totals: {
    batches: number
    open_batches: number
    produced: Qty
    sent: Qty
    returned: Qty
    low_items: number
  }
  store: Array<{
    item: string
    unit: string
    category: string
    tracked: boolean
    opening: Qty | null
    received: Qty
    taken: Qty
    returned: Qty
    damaged: Qty
    counted: Qty
    corrections: Qty
    closing: Qty | null
    is_low: boolean
  }>
  usage: Array<{ item: string; unit: string; batches: number; taken: Qty; used: Qty; returned: Qty; damaged: Qty }>
  production: Array<{
    item: string
    unit: string
    batches: number
    produced: Qty
    sent: Qty
    returned: Qty
    wasted: Qty
    not_sent: Qty
  }>
  destinations: Array<{ destination: string; item: string; unit: string; sent: Qty; returned: Qty; kept: Qty }>
}

export type ReportSection = 'store' | 'usage' | 'production' | 'destinations'

// ---- Dry stock ----

export async function fetchStoreItems(params: {
  kitchenUuid: string
  search?: string
  category?: string
  activeOnly?: boolean
  lowOnly?: boolean
  page?: number
  perPage?: number
}): Promise<Paginated<StoreItem>> {
  const perPage = params.perPage ?? 20
  const { data, meta } = await apiGet<StoreItem[]>('/store/items', {
    kitchen_uuid: params.kitchenUuid,
    search: params.search?.trim() || undefined,
    category: params.category && params.category !== 'all' ? params.category : undefined,
    active_only: params.activeOnly ? 1 : undefined,
    low_only: params.lowOnly ? 1 : undefined,
    page: params.page,
    per_page: perPage,
  })
  return { items: data, meta: mapPageMeta(meta, data.length, perPage) }
}

/** Every store item for pickers (all pages, not just the first). */
export async function fetchAllStoreItems(params: {
  kitchenUuid: string
  activeOnly?: boolean
}): Promise<StoreItem[]> {
  return fetchAllPages((page) => fetchStoreItems({ ...params, page, perPage: 100 }))
}

export async function createStoreItem(kitchenUuid: string, payload: {
  name: string
  unit: string
  category: string
  track_balance: boolean
  low_stock_at?: number | null
  opening_quantity?: number | null
}): Promise<StoreItem> {
  const { data } = await apiPost<StoreItem>('/store/items', { kitchen_uuid: kitchenUuid, ...payload })
  return data
}

export async function updateStoreItem(id: string, payload: Partial<{
  name: string
  unit: string
  category: string
  track_balance: boolean
  low_stock_at: number | null
  is_active: boolean
}>): Promise<StoreItem> {
  const { data } = await apiPatch<StoreItem>(`/store/items/${id}`, payload)
  return data
}

export type StoreAction = 'receive' | 'damage' | 'count'

export async function storeItemAction(
  id: string,
  action: StoreAction,
  payload: { quantity: number; reason?: string },
): Promise<StoreItem> {
  const { data } = await apiPost<StoreItem>(`/store/items/${id}/${action}`, payload)
  return data
}

export async function fetchStoreMovements(id: string, page = 1, perPage = 15): Promise<Paginated<StoreMovement>> {
  const { data, meta } = await apiGet<StoreMovement[]>(`/store/items/${id}/movements`, { page, per_page: perPage })
  return { items: data, meta: mapPageMeta(meta, data.length, perPage) }
}

// ---- Lists ----

export async function fetchStoreList(kitchenUuid: string, list: StoreList, activeOnly = false): Promise<StoreListEntry[]> {
  const { data } = await apiGet<StoreListEntry[]>(`/store/lists/${list}`, {
    kitchen_uuid: kitchenUuid,
    active_only: activeOnly ? 1 : undefined,
  })
  return data
}

export async function createStoreListEntry(kitchenUuid: string, list: StoreList, payload: { name: string; unit?: string }) {
  const { data } = await apiPost<StoreListEntry>(`/store/lists/${list}`, { kitchen_uuid: kitchenUuid, ...payload })
  return data
}

/** Add something the kitchen makes, from inside a batch (anyone who runs batches). */
export async function createProcessedItem(kitchenUuid: string, payload: { name: string; unit: string }) {
  const { data } = await apiPost<StoreListEntry>('/store/processed-items', { kitchen_uuid: kitchenUuid, ...payload })
  return data
}

export async function updateStoreListEntry(list: StoreList, id: string, payload: Partial<{ name: string; unit: string; is_active: boolean }>) {
  const { data } = await apiPatch<StoreListEntry>(`/store/lists/${list}/${id}`, payload)
  return data
}

// ---- Production ----

export async function fetchBatches(params: {
  kitchenUuid: string
  status?: string
  from?: string
  to?: string
  search?: string
  page?: number
  perPage?: number
}): Promise<Paginated<ProductionBatch>> {
  const perPage = params.perPage ?? 15
  const { data, meta } = await apiGet<ProductionBatch[]>('/store/batches', {
    kitchen_uuid: params.kitchenUuid,
    status: params.status && params.status !== 'all' ? params.status : undefined,
    from: params.from,
    to: params.to,
    search: params.search?.trim() || undefined,
    page: params.page,
    per_page: perPage,
  })
  return { items: data, meta: mapPageMeta(meta, data.length, perPage) }
}

export async function fetchBatch(id: string): Promise<ProductionBatch> {
  const { data } = await apiGet<ProductionBatch>(`/store/batches/${id}`)
  return data
}

export async function startBatch(kitchenUuid: string, payload: {
  title: string
  cooked_on: string
  notes?: string
  inputs: Array<{ store_item_uuid: string; taken: number }>
}): Promise<ProductionBatch> {
  const { data } = await apiPost<ProductionBatch>('/store/batches', { kitchen_uuid: kitchenUuid, ...payload })
  return data
}

/** Every batch change returns the whole batch, freshly loaded. */
export async function batchAction(
  method: 'post' | 'patch' | 'delete',
  path: string,
  payload?: unknown,
): Promise<ProductionBatch> {
  const url = `/store/batches/${path}`
  const { data } =
    method === 'post'
      ? await apiPost<ProductionBatch>(url, payload)
      : method === 'patch'
        ? await apiPatch<ProductionBatch>(url, payload)
        : await apiDelete<ProductionBatch>(url)
  return data
}

// ---- Reports ----

export async function fetchStoreReport(kitchenUuid: string, from: string, to: string): Promise<StoreReport> {
  const { data } = await apiGet<StoreReport>('/store/reports', { kitchen_uuid: kitchenUuid, from, to })
  return data
}

export function downloadStoreReport(kitchenUuid: string, section: ReportSection, from: string, to: string) {
  const name = `kitchen-store-${section}-${from}${from === to ? '' : `-to-${to}`}.csv`
  return apiDownload(`/store/reports/${section}.csv`, { kitchen_uuid: kitchenUuid, from, to }, name)
}
