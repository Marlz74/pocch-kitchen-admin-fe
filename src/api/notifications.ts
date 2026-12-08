import { apiGet, apiPost } from './client'

export type InboxNotification = {
  id: string
  type: string
  title: string
  body: string
  href?: string | null
  read: boolean
  read_at?: string | null
  created_at?: string | null
  data?: Record<string, unknown>
}

export async function fetchNotifications(options?: {
  limit?: number
  full?: boolean
}): Promise<{ items: InboxNotification[]; unreadCount: number }> {
  const { data, meta } = await apiGet<InboxNotification[]>('/notifications', {
    limit: options?.limit,
    full: options?.full ? 1 : undefined,
  })

  return {
    items: data ?? [],
    unreadCount: Number((meta as { unread_count?: number } | undefined)?.unread_count ?? 0),
  }
}

export async function fetchUnreadNotificationCount(): Promise<number> {
  const { data } = await apiGet<{ unread_count: number }>('/notifications/unread-count')
  return Number(data?.unread_count ?? 0)
}

export async function markNotificationRead(id: string): Promise<InboxNotification> {
  const { data } = await apiPost<InboxNotification>(`/notifications/${id}/read`)
  return data
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiPost('/notifications/read-all')
}
