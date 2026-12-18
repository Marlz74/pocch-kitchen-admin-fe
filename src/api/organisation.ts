import { apiDelete, apiGet, apiPatch, apiPost } from './client'
import { emptyPageMeta, fetchAllPages, mapPageMeta, type Paginated } from './pagination'

export type Kitchen = {
  id: string
  code: string
  name: string
  opens_at: string
  closes_at: string
  payout_account_name?: string | null
  payout_account_number?: string | null
  payout_bank_name?: string | null
  has_payout_account?: boolean
  is_active: boolean
}

export async function fetchKitchens(params?: {
  search?: string
  active?: boolean
  page?: number
  perPage?: number
}): Promise<Paginated<Kitchen>> {
  const { data, meta } = await apiGet<Kitchen[]>('/kitchens', {
    search: params?.search,
    active:
      params?.active === undefined ? undefined : params.active ? 1 : 0,
    page: params?.page,
    per_page: params?.perPage ?? 15,
  })
  return {
    items: data,
    meta: mapPageMeta(meta, data.length, params?.perPage ?? 15),
  }
}

/** Every active kitchen, for selectors and the workspace switcher. */
export async function fetchAllActiveKitchens(): Promise<Kitchen[]> {
  return fetchAllPages((page) => fetchKitchens({ active: true, perPage: 100, page }))
}

export async function createKitchen(payload: {
  name: string
  opens_at?: string
  closes_at?: string
  payout_account_name?: string | null
  payout_account_number?: string | null
  payout_bank_name?: string | null
  is_active?: boolean
}): Promise<Kitchen> {
  const { data } = await apiPost<Kitchen>('/kitchens', payload)
  return data
}

export async function updateKitchen(
  id: string,
  payload: Partial<{
    name: string
    opens_at: string
    closes_at: string
    payout_account_name: string | null
    payout_account_number: string | null
    payout_bank_name: string | null
    is_active: boolean
  }>,
): Promise<Kitchen> {
  const { data } = await apiPatch<Kitchen>(`/kitchens/${id}`, payload)
  return data
}

export async function deleteKitchen(id: string): Promise<void> {
  await apiDelete(`/kitchens/${id}`)
}

export { emptyPageMeta }
