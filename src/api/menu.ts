import { apiGet, apiPatch, apiPost } from './client'
import { fetchAllPages, mapPageMeta, type Paginated } from './pagination'

/** Only food is discounted for staff; drinks and snacks are always full price. */
export type MenuCategoryType = 'food' | 'snack' | 'drink'

export const CATEGORY_TYPE_OPTIONS: Array<{ value: MenuCategoryType; label: string }> = [
  { value: 'food', label: 'Food' },
  { value: 'drink', label: 'Drink' },
  { value: 'snack', label: 'Snack' },
]

export const DEFAULT_PREP_MINUTES = 30

export type MenuCategory = {
  id: string
  name: string
  type: MenuCategoryType
  sort_order: number
  is_active: boolean
  meal_count?: number
}

export type Meal = {
  id: string
  name: string
  description: string | null
  price_kobo: number
  prep_minutes: number
  is_active: boolean
  kitchen_id: string
  category_id: string
  category_name: string
  category_type?: MenuCategoryType | null
}

export type MealAvailability = {
  meal_id: string
  meal_name: string
  price_kobo?: number
  /** Entitled staff unit price after active discount rules. */
  staff_price_kobo?: number
  staff_discount_bps?: number
  staff_discount_percent?: number
  category_id?: string | null
  category_name?: string | null
  category_sort_order?: number | null
  category_type?: MenuCategoryType
  /** False for drinks and snacks: they never get the staff discount. */
  discountable?: boolean
  prep_minutes?: number
  available_on: string
  portions_total: number
  portions_remaining: number
  is_available: boolean
  inventory_linked?: boolean
  quantity_per_sale?: number | null
  stock_remaining?: number | null
  /** Effective servings left (stock-based when linked, else daily portions). */
  sellable_remaining?: number
}

export async function fetchCategories(params: {
  kitchen_uuid: string
  search?: string
  active_only?: boolean
  page?: number
  perPage?: number
  signal?: AbortSignal
}): Promise<Paginated<MenuCategory>> {
  const { data, meta } = await apiGet<MenuCategory[]>(
    '/menu/categories',
    {
      kitchen_uuid: params.kitchen_uuid,
      search: params.search,
      active_only: params.active_only ? 1 : undefined,
      page: params.page,
      per_page: params.perPage ?? 15,
    },
    { signal: params.signal },
  )
  return {
    items: data,
    meta: mapPageMeta(meta, data.length, params.perPage ?? 15),
  }
}

/** Every category of a kitchen (all pages), for filters and pickers. */
export async function fetchAllCategories(params: {
  kitchen_uuid: string
  active_only?: boolean
}): Promise<MenuCategory[]> {
  return fetchAllPages((page) => fetchCategories({ ...params, page, perPage: 100 }))
}

export async function createCategory(payload: {
  kitchen_uuid: string
  name: string
  type?: MenuCategoryType
}): Promise<MenuCategory> {
  const { data } = await apiPost<MenuCategory>('/menu/categories', payload)
  return data
}

export async function updateCategory(
  id: string,
  payload: Partial<{
    name: string
    type: MenuCategoryType
    sort_order: number
    is_active: boolean
  }>,
): Promise<MenuCategory> {
  const { data } = await apiPatch<MenuCategory>(`/menu/categories/${id}`, payload)
  return data
}

export async function fetchMeals(params: {
  kitchen_uuid?: string
  category_uuid?: string
  search?: string
  active_only?: boolean
  is_active?: boolean
  page?: number
  perPage?: number
  signal?: AbortSignal
}): Promise<Paginated<Meal>> {
  const { data, meta } = await apiGet<Meal[]>(
    '/menu/meals',
    {
      kitchen_uuid: params.kitchen_uuid,
      category_uuid: params.category_uuid,
      search: params.search,
      active_only: params.active_only ? 1 : undefined,
      is_active:
        params.is_active === undefined ? undefined : params.is_active ? 1 : 0,
      page: params.page,
      per_page: params.perPage ?? 15,
    },
    { signal: params.signal },
  )
  return {
    items: data,
    meta: mapPageMeta(meta, data.length, params.perPage ?? 15),
  }
}

export async function createMeal(payload: {
  kitchen_uuid: string
  category_uuid: string
  name: string
  description?: string
  price_kobo: number
  prep_minutes?: number
  is_active?: boolean
}): Promise<Meal> {
  const { data } = await apiPost<Meal>('/menu/meals', payload)
  return data
}

export async function updateMeal(
  id: string,
  payload: Partial<{
    name: string
    description: string | null
    price_kobo: number
    prep_minutes: number
    is_active: boolean
    category_uuid: string
  }>,
): Promise<Meal> {
  const { data } = await apiPatch<Meal>(`/menu/meals/${id}`, payload)
  return data
}

export async function fetchAvailability(params: {
  kitchenUuid: string
  availableOn: string
  search?: string
  categoryUuid?: string
  availableOnly?: boolean
  page?: number
  perPage?: number
}): Promise<Paginated<MealAvailability>> {
  const { data, meta } = await apiGet<MealAvailability[]>('/menu/availability', {
    kitchen_uuid: params.kitchenUuid,
    available_on: params.availableOn,
    search: params.search,
    category_uuid: params.categoryUuid,
    available_only: params.availableOnly ? 1 : undefined,
    page: params.page,
    per_page: params.perPage ?? 20,
  })
  return {
    items: data,
    meta: mapPageMeta(meta, data.length, params.perPage ?? 20),
  }
}

export async function upsertAvailability(payload: {
  available_on: string
  items: Array<{
    meal_uuid: string
    portions_total: number
    is_available?: boolean
  }>
}): Promise<MealAvailability[]> {
  const { data } = await apiPost<MealAvailability[]>('/menu/availability', payload)
  return data
}
