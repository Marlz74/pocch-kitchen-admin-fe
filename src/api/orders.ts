import { apiGet, apiPost } from './client'
import { mapPageMeta, type Paginated } from './pagination'

export type OrderItem = {
  meal_name: string
  unit_base_price_kobo?: number
  discount_bps?: number
  discount_percent?: number
  unit_discount_kobo?: number
  unit_price_kobo: number
  quantity: number
  line_total_kobo: number
}

export type OrderPayment = {
  id: string
  reference: string
  provider_reference?: string | null
  status: string | null
  purpose?: string | null
  amount_kobo: number
  currency_code?: string | null
  gateway?: string | null
  gateway_driver?: string | null
  paid_at?: string | null
  created_at?: string | null
  updated_at?: string | null
  order_id?: string | null
}

export type Order = {
  id: string
  order_number: string
  kitchen_id: string
  kitchen_name: string
  /** Till: pos; staff app: wallet | bank_transfer | gateway (legacy) */
  channel: string
  channel_label?: string
  /** Concrete provider when channel is gateway (e.g. Paystack). */
  payment_gateway?: string | null
  payment_reference?: string | null
  payment?: OrderPayment | null
  payments?: OrderPayment[]
  payout_account_name?: string | null
  payout_account_number?: string | null
  payout_bank_name?: string | null
  payment_declared_at?: string | null
  payment_verified_at?: string | null
  payment_verified_by_name?: string | null
  refund?: {
    id: string
    amount_kobo: number
    method: string | null
    method_label?: string | null
    status: string | null
    status_label?: string | null
    approved_at?: string | null
  } | null
  buyer_type: 'guest' | 'staff'
  staff_id: string | null
  staff_name: string | null
  status: string
  pricing_mode?: 'staff_discount' | 'base_price'
  customer_name: string | null
  customer_phone: string | null
  customer_id: string | null
  subtotal_kobo?: number
  discount_kobo?: number
  total_kobo: number
  notes: string | null
  ordered_at: string
  completed_at: string | null
  items: OrderItem[]
}

export type OrderQuoteItem = {
  meal_id: string
  meal_name: string
  quantity: number
  unit_base_price_kobo: number
  discount_bps: number
  discount_percent: number
  unit_discount_kobo: number
  unit_price_kobo: number
  line_total_kobo: number
}

export type OrderQuote = {
  pricing_mode: 'staff_discount' | 'base_price'
  staff_discount_applied: boolean
  daily_discount_remaining: number | null
  daily_discount_limit: number | null
  subtotal_kobo: number
  discount_kobo: number
  total_kobo: number
  items: OrderQuoteItem[]
}

export type CustomerHit = {
  id: string
  phone: string
  name: string
  last_ordered_at: string | null
}

export type StaffHit = {
  id: string
  name: string
  employee_number: string | null
  phone: string | null
  email: string
}

export async function fetchOrders(params: {
  kitchen_uuid?: string
  scope?: 'active' | 'history'
  status?: string
  channel?: string
  search?: string
  /** Y-m-d — board Completed column (today only) */
  completed_on?: string
  page?: number
  perPage?: number
}): Promise<Paginated<Order>> {
  const perPage = params.perPage ?? 20
  const { data, meta } = await apiGet<Order[]>('/orders', {
    kitchen_uuid: params.kitchen_uuid,
    scope: params.scope,
    status: params.status,
    channel: params.channel,
    search: params.search,
    completed_on: params.completed_on,
    page: params.page,
    per_page: perPage,
  })
  return {
    items: data,
    meta: mapPageMeta(meta, data.length, perPage),
  }
}

export async function quoteOrder(payload: {
  kitchen_uuid: string
  user_uuid?: string
  available_on?: string
  items: Array<{ meal_uuid: string; quantity: number }>
}): Promise<OrderQuote> {
  const { data } = await apiPost<OrderQuote>('/orders/quote', payload)
  return data
}

export async function createOrder(payload: {
  kitchen_uuid: string
  /** Till payment only — staff buyer is user_uuid */
  channel: 'pos'
  customer_name?: string
  customer_phone?: string
  user_uuid?: string
  available_on?: string
  items: Array<{ meal_uuid: string; quantity: number }>
}): Promise<Order> {
  const { data } = await apiPost<Order>('/orders', payload)
  return data
}

export async function lookupCustomers(params: {
  kitchen_uuid: string
  q: string
  limit?: number
}): Promise<CustomerHit[]> {
  const { data } = await apiGet<CustomerHit[]>('/customers/lookup', {
    kitchen_uuid: params.kitchen_uuid,
    q: params.q,
    limit: params.limit ?? 8,
  })
  return data
}

export async function lookupStaff(params: {
  q: string
  limit?: number
}): Promise<StaffHit[]> {
  const { data } = await apiGet<StaffHit[]>('/staff/lookup', {
    q: params.q,
    limit: params.limit ?? 8,
  })
  return data
}

export async function updateOrderStatus(
  id: string,
  status: string,
): Promise<Order> {
  const { data } = await apiPost<Order>(`/orders/${id}/status`, { status })
  return data
}

export async function confirmBankTransferPayment(id: string): Promise<Order> {
  const { data } = await apiPost<Order>(`/orders/${id}/verify-payment`)
  return data
}

export async function fetchOrder(id: string): Promise<Order> {
  const { data } = await apiGet<Order>(`/orders/${id}`)
  return data
}

export async function verifyOrderPayment(reference: string): Promise<{
  payment: OrderPayment
  order: Order | null
}> {
  const { data } = await apiPost<{
    payment: OrderPayment
    order: Order | null
  }>(`/payments/${encodeURIComponent(reference)}/verify`)
  return data
}
