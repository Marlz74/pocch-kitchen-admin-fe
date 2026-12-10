import { apiGet } from './client'
import type { Order, OrderPayment } from './orders'
import { mapPageMeta, type Paginated } from './pagination'

export type FinanceSummary = {
  currency_code: string
  from: string
  to: string
  stats: {
    sales_kobo: number
    order_count: number
    awaiting_approval_count?: number
    discount_kobo?: number
    ledger_sales_posted_kobo: number
    wallet_liability_kobo: number
    grant_expense_kobo: number
    cash_till_kobo: number
    pos_clearing_kobo: number
    gateway_clearing_kobo?: number
  }
  sales_by_channel: Array<{
    channel: string
    order_count: number
    sales_kobo: number
  }>
  recent_confirmed_payments?: Array<{
    id: string
    order_number: string
    staff_name: string | null
    total_kobo: number
    channel: string
    verified_at: string | null
  }>
  generated_at: string
}

export type WalletLiability = {
  currency_code: string
  ledger_liability_kobo: number
  wallets_sum_kobo: number
  variance_kobo: number
  wallets: Array<{
    wallet_id: string
    user_id: string | null
    user_name: string
    employee_number: string | null
    balance_kobo: number
  }>
}

export type LedgerEntryLine = {
  account_code: string | null
  account_name: string | null
  direction: string
  amount_kobo: number
}

export type LedgerTransaction = {
  id: string
  reference: string
  type: string
  type_label: string
  description: string | null
  posted_at: string | null
  order_number: string | null
  order_id: string | null
  created_by_name: string | null
  entries: LedgerEntryLine[]
}

export type LedgerTypeOption = { value: string; label: string }

export async function fetchFinanceSummary(params: {
  kitchen_uuid?: string
  from?: string
  to?: string
}): Promise<FinanceSummary> {
  const { data } = await apiGet<FinanceSummary>('/finance/summary', params)
  return data
}

export async function fetchWalletLiability(): Promise<WalletLiability> {
  const { data } = await apiGet<WalletLiability>('/finance/wallet-liability')
  return data
}

export async function fetchFinanceDashboard(params: {
  kitchen_uuid?: string
  type?: string
  from?: string
  to?: string
  search?: string
  page?: number
  perPage?: number
}): Promise<{
  summary: FinanceSummary
  liability: WalletLiability
  transactions: Paginated<LedgerTransaction>
}> {
  const { data, meta } = await apiGet<{
    summary: FinanceSummary
    liability: WalletLiability
    transactions: LedgerTransaction[]
  }>('/finance/dashboard', {
    kitchen_uuid: params.kitchen_uuid,
    type: params.type,
    from: params.from,
    to: params.to,
    search: params.search,
    page: params.page,
    per_page: params.perPage,
  })

  return {
    summary: data.summary,
    liability: data.liability,
    transactions: {
      items: data.transactions ?? [],
      meta: mapPageMeta(meta, data.transactions?.length ?? 0, params.perPage ?? 20),
    },
  }
}

export async function fetchLedgerTransactions(params: {
  kitchen_uuid?: string
  type?: string
  from?: string
  to?: string
  search?: string
  page?: number
  perPage?: number
}): Promise<Paginated<LedgerTransaction>> {
  const { data, meta } = await apiGet<LedgerTransaction[]>(
    '/finance/ledger/transactions',
    {
      kitchen_uuid: params.kitchen_uuid,
      type: params.type,
      from: params.from,
      to: params.to,
      search: params.search,
      page: params.page,
      per_page: params.perPage,
    },
  )

  return {
    items: data ?? [],
    meta: mapPageMeta(meta, data?.length ?? 0, params.perPage ?? 20),
  }
}

export async function fetchLedgerTypes(): Promise<LedgerTypeOption[]> {
  const { data } = await apiGet<LedgerTypeOption[]>('/finance/ledger/types')
  return data ?? []
}

export type PaymentIssue = {
  issue: string
  issue_label: string
  payment: OrderPayment
  order: Order | null
  pack_name?: string | null
  staff_name?: string | null
  employee_number?: string | null
  declared_at?: string | null
  status?: string | null
  status_label?: string | null
}

export async function fetchPaymentIssues(params?: {
  kitchen_uuid?: string
  search?: string
  page?: number
  perPage?: number
}): Promise<Paginated<PaymentIssue>> {
  const perPage = Math.min(Math.max(params?.perPage ?? 10, 1), 50)
  const { data, meta } = await apiGet<PaymentIssue[]>('/finance/payment-issues', {
    kitchen_uuid: params?.kitchen_uuid,
    search: params?.search,
    page: params?.page,
    per_page: perPage,
  })

  return {
    items: data ?? [],
    meta: mapPageMeta(meta, data?.length ?? 0, perPage),
  }
}
