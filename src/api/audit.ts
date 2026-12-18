import { apiGet } from './client'
import { mapPageMeta, type Paginated } from './pagination'

export type AuditLog = {
  id: string
  action: string
  action_label: string
  subject_type: string | null
  subject_id: string | null
  kitchen_id: string | null
  kitchen_name: string | null
  actor_id: string | null
  actor_name: string | null
  actor_email: string | null
  meta: Record<string, unknown> | null
  ip: string | null
  created_at: string | null
}

export type AuditActionOption = {
  value: string
  label: string
}

export async function fetchAuditLogs(params: {
  action?: string
  subject_type?: string
  search?: string
  page?: number
  perPage?: number
  signal?: AbortSignal
}): Promise<Paginated<AuditLog>> {
  const perPage = params.perPage ?? 20
  const { data, meta } = await apiGet<AuditLog[]>(
    '/audit-logs',
    {
      action: params.action,
      subject_type: params.subject_type,
      search: params.search,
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

export async function fetchAuditActions(): Promise<AuditActionOption[]> {
  const { data } = await apiGet<AuditActionOption[]>('/audit-logs/actions')
  return data
}
