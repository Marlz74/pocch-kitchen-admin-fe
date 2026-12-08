import { apiGet } from './client'
import { mapPageMeta, type Paginated } from './pagination'
import type { VisitorRecord } from '../data/access'

type ApiVisitor = {
  id: string
  user_type: 'visitor'
  visitor_code: string
  first_name: string
  last_name: string
  name: string
  email: string | null
  phone: string | null
  kitchen_id: string | null
  kitchen_name: string | null
  order_count: number
  last_ordered_at: string | null
  sponsor_name: string | null
}

function formatDateTime(value: string | null): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function mapVisitor(row: ApiVisitor): VisitorRecord {
  return {
    id: row.id,
    userType: 'visitor',
    visitorCode: row.visitor_code,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    phone: row.phone,
    orderCount: row.order_count,
    lastOrderAt: formatDateTime(row.last_ordered_at),
    sponsorName: row.sponsor_name,
    kitchenName: row.kitchen_name,
  }
}

export async function fetchVisitors(params: {
  search?: string
  kitchen_uuid?: string
  page?: number
  perPage?: number
}): Promise<Paginated<VisitorRecord>> {
  const { data, meta } = await apiGet<ApiVisitor[]>('/customers', {
    search: params.search,
    kitchen_uuid: params.kitchen_uuid,
    page: params.page,
    per_page: params.perPage,
  })

  return {
    items: (data ?? []).map(mapVisitor),
    meta: mapPageMeta(meta, data?.length ?? 0, params.perPage ?? 20),
  }
}
