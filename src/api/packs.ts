import { apiDelete, apiGet, apiPatch, apiPost } from './client'
import { mapPageMeta, type Paginated } from './pagination'

export type PackAvailability = 'purchasable' | 'grant_only'

export type StaffPack = {
  id: string
  code: string
  name: string
  price_kobo: number
  load_kobo: number
  display_meal_count: number | null
  currency_code: string
  availability: PackAvailability
  is_active: boolean
  sort_order: number
}

export type StaffPackDetail = StaffPack & {
  recipient_count: number
  grant_count: number
  total_issued_kobo: number
}

export type WalletGrant = {
  id: string
  user_id: string
  user_name: string | null
  employee_number: string | null
  staff_pack_id: string | null
  staff_pack_name: string | null
  amount_kobo: number
  currency_code: string
  reason: string
  issued_by_id: string | null
  issued_by_name: string | null
  created_at: string | null
  balance_kobo?: number
}

/** Match backend StaffPackService::slugFromName */
export function packCodeFromName(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase()
  return (slug || 'PACK').slice(0, 40)
}

export async function fetchPacks(params: {
  search?: string
  availability?: string
  active_only?: boolean
  page?: number
  perPage?: number
  signal?: AbortSignal
}): Promise<Paginated<StaffPack>> {
  const perPage = params.perPage ?? 20
  const { data, meta } = await apiGet<StaffPack[]>(
    '/packs',
    {
      search: params.search,
      availability: params.availability,
      active_only: params.active_only ? 1 : undefined,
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

export async function fetchPack(id: string): Promise<StaffPackDetail> {
  const { data } = await apiGet<StaffPackDetail>(`/packs/${id}`)
  return data
}

export async function fetchPackRecipients(
  id: string,
  params?: { page?: number; perPage?: number },
): Promise<Paginated<WalletGrant>> {
  const perPage = params?.perPage ?? 20
  const { data, meta } = await apiGet<WalletGrant[]>(`/packs/${id}/recipients`, {
    page: params?.page,
    per_page: perPage,
  })
  return {
    items: data,
    meta: mapPageMeta(meta, data.length, perPage),
  }
}

export async function createPack(payload: {
  name: string
  price_kobo: number
  load_kobo?: number
  currency_code?: string
  availability?: PackAvailability
  is_active?: boolean
  sort_order?: number
}): Promise<StaffPack> {
  const { data } = await apiPost<StaffPack>('/packs', {
    ...payload,
    load_kobo: payload.load_kobo ?? payload.price_kobo,
  })
  return data
}

export async function updatePack(
  id: string,
  payload: Partial<{
    name: string
    price_kobo: number
    load_kobo: number
    currency_code: string
    availability: PackAvailability
    is_active: boolean
    sort_order: number
  }>,
): Promise<StaffPack> {
  const body = { ...payload }
  if (body.price_kobo != null && body.load_kobo == null) {
    body.load_kobo = body.price_kobo
  }
  const { data } = await apiPatch<StaffPack>(`/packs/${id}`, body)
  return data
}

export async function deletePack(id: string): Promise<void> {
  await apiDelete(`/packs/${id}`)
}

export async function fetchWalletGrants(params: {
  user_uuid?: string
  staff_pack_uuid?: string
  page?: number
  perPage?: number
}): Promise<Paginated<WalletGrant>> {
  const perPage = params.perPage ?? 20
  const { data, meta } = await apiGet<WalletGrant[]>('/wallet/grants', {
    user_uuid: params.user_uuid,
    staff_pack_uuid: params.staff_pack_uuid,
    page: params.page,
    per_page: perPage,
  })
  return {
    items: data,
    meta: mapPageMeta(meta, data.length, perPage),
  }
}

export async function issueWalletGrant(payload: {
  user_uuid: string
  amount_kobo?: number
  staff_pack_uuid?: string
  reason: string
  currency_code?: string
}): Promise<WalletGrant> {
  const { data } = await apiPost<WalletGrant>('/wallet/grants', payload)
  return data
}
