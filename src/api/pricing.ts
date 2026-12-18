import { apiDelete, apiGet, apiPatch, apiPost } from './client'
import { mapPageMeta, type Paginated } from './pagination'

export type DiscountScopeType =
  | 'global'
  | 'kitchen'
  | 'category'
  | 'category_type'
  | 'kitchen_category'
  | 'meal'

export type DiscountType = 'percent' | 'flat'

export type DiscountRule = {
  id: string
  scope_type: DiscountScopeType
  kitchen_id: string | null
  kitchen_name: string | null
  category_id: string | null
  category_name: string | null
  meal_id: string | null
  meal_name: string | null
  /** Set on "all food" rules. */
  category_type?: 'food' | 'snack' | 'drink' | null
  discount_type: DiscountType
  discount_bps: number
  discount_percent: number
  discount_flat_kobo: number | null
  effective_from: string
  effective_to: string | null
  is_active: boolean
  created_at: string | null
}

export type EntitlementSettings = {
  staff_daily_discount_limit: number
  default_flat_subsidy_kobo?: number
}

export async function fetchDiscountRules(params: {
  scope_type?: string
  kitchen_uuid?: string
  active_only?: boolean
  page?: number
  perPage?: number
}): Promise<Paginated<DiscountRule>> {
  const perPage = params.perPage ?? 20
  const { data, meta } = await apiGet<DiscountRule[]>('/pricing/discount-rules', {
    scope_type: params.scope_type,
    kitchen_uuid: params.kitchen_uuid,
    active_only: params.active_only ? 1 : undefined,
    page: params.page,
    per_page: perPage,
  })
  return {
    items: data,
    meta: mapPageMeta(meta, data.length, perPage),
  }
}

export async function createDiscountRule(payload: {
  scope_type: DiscountScopeType
  kitchen_uuid?: string
  category_uuid?: string
  meal_uuid?: string
  category_type?: 'food'
  discount_type: DiscountType
  discount_bps?: number
  discount_flat_kobo?: number
  effective_from: string
  effective_to?: string
  is_active?: boolean
}): Promise<DiscountRule> {
  const { data } = await apiPost<DiscountRule>('/pricing/discount-rules', payload)
  return data
}

export async function updateDiscountRule(
  id: string,
  payload: {
    discount_type?: DiscountType
    discount_bps?: number
    discount_flat_kobo?: number | null
    effective_to?: string | null
    is_active?: boolean
  },
): Promise<DiscountRule> {
  const { data } = await apiPatch<DiscountRule>(
    `/pricing/discount-rules/${id}`,
    payload,
  )
  return data
}

export async function deleteDiscountRule(id: string): Promise<void> {
  await apiDelete(`/pricing/discount-rules/${id}`)
}

export async function fetchEntitlementSettings(): Promise<EntitlementSettings> {
  const { data } = await apiGet<EntitlementSettings>(
    '/pricing/entitlement-settings',
  )
  return data
}

export async function updateEntitlementSettings(payload: {
  staff_daily_discount_limit: number
}): Promise<EntitlementSettings> {
  const { data } = await apiPatch<EntitlementSettings>(
    '/pricing/entitlement-settings',
    payload,
  )
  return data
}
