import { apiGet, apiPost } from './client'
import { mapPageMeta, type Paginated } from './pagination'

export type TicketMessage = {
  id: string
  body: string
  is_staff_reply: boolean
  user_name?: string | null
  created_at?: string | null
}

export type Ticket = {
  id: string
  category: string
  subject: string
  status: string
  status_label?: string
  order_id?: string | null
  order_number?: string | null
  kitchen_name?: string | null
  user_name?: string | null
  latest_message?: string | null
  created_at?: string | null
  updated_at?: string | null
  messages?: TicketMessage[]
}

export async function fetchTickets(query?: {
  status?: string
  search?: string
  page?: number
  perPage?: number
}): Promise<Paginated<Ticket>> {
  const res = await apiGet<Ticket[]>('/tickets', {
    status: query?.status,
    search: query?.search,
    page: query?.page,
    per_page: query?.perPage,
  })
  return {
    items: res.data,
    meta: mapPageMeta(res.meta, res.data.length, query?.perPage ?? 20),
  }
}

export async function fetchTicket(uuid: string) {
  return apiGet<Ticket>(`/tickets/${uuid}`)
}

export async function replyToTicket(uuid: string, message: string) {
  return apiPost<Ticket>(`/tickets/${uuid}/messages`, { message })
}

export async function updateTicketStatus(uuid: string, status: 'open' | 'closed') {
  return apiPost<Ticket>(`/tickets/${uuid}/status`, { status })
}
