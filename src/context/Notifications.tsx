import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type InboxNotification,
} from '../api/notifications'
import { useMe } from './Me'
import {
  useUserNotificationsChannel,
  type NotificationCreatedPayload,
} from '../realtime/useUserNotificationsChannel'

export type AppNotification = {
  id: string
  title: string
  body: string
  time: string
  read: boolean
  href?: string
  createdAt?: string | null
}

type NotificationsContextValue = {
  items: AppNotification[]
  unreadCount: number
  live: boolean
  refresh: () => Promise<void>
  push: (notification: Omit<AppNotification, 'id' | 'time' | 'read'> & {
    id?: string
    time?: string
    read?: boolean
  }) => string
  upsert: (notification: AppNotification) => void
  markRead: (id: string) => void
  markAllRead: () => void
}

const NotificationsContext = createContext<NotificationsContextValue | null>(
  null,
)

const FALLBACK_POLL_MS = 180_000

function relativeTime(iso?: string | null): string {
  if (!iso) return 'Just now'
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return 'Just now'
  const diffSec = Math.max(0, Math.round((Date.now() - then) / 1000))
  if (diffSec < 45) return 'Just now'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} min ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} hr ago`
  return new Date(iso).toLocaleDateString()
}

function mapRemote(row: InboxNotification): AppNotification {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    href: row.href ?? undefined,
    read: row.read,
    createdAt: row.created_at,
    time: relativeTime(row.created_at),
  }
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { me } = useMe()
  const [remote, setRemote] = useState<AppNotification[]>([])
  const [local, setLocal] = useState<AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)

  const refresh = useCallback(async () => {
    try {
      const result = await fetchNotifications({ limit: 20 })
      setRemote(result.items.map(mapRemote))
      setUnreadCount(result.unreadCount)
    } catch {
      /* keep last good inbox */
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const onLiveNotification = useCallback((payload: NotificationCreatedPayload) => {
    const mapped = mapRemote(payload.notification)
    setRemote((current) => {
      if (current.some((item) => item.id === mapped.id)) {
        return current.map((item) => (item.id === mapped.id ? mapped : item))
      }
      return [mapped, ...current].slice(0, 20)
    })
    setUnreadCount(payload.unread_count)
  }, [])

  const { live } = useUserNotificationsChannel({
    userUuid: me?.id,
    enabled: Boolean(me?.id),
    onEvent: onLiveNotification,
  })

  // Fallback poll only when the websocket is not connected.
  useEffect(() => {
    if (live) return
    const id = window.setInterval(() => void refresh(), FALLBACK_POLL_MS)
    return () => window.clearInterval(id)
  }, [live, refresh])

  const items = useMemo(() => {
    const map = new Map<string, AppNotification>()
    for (const item of remote) map.set(item.id, item)
    for (const item of local) map.set(item.id, item)
    return [...map.values()].sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0
      return bTime - aTime
    })
  }, [remote, local])

  const push = useCallback<NotificationsContextValue['push']>((notification) => {
    const id = notification.id ?? `local-${crypto.randomUUID()}`
    const row: AppNotification = {
      id,
      title: notification.title,
      body: notification.body,
      href: notification.href,
      time: notification.time ?? 'Just now',
      read: notification.read ?? false,
      createdAt: new Date().toISOString(),
    }
    setLocal((current) => [row, ...current.filter((item) => item.id !== id)])
    if (!row.read) setUnreadCount((count) => count + 1)
    return id
  }, [])

  const upsert = useCallback((notification: AppNotification) => {
    setLocal((current) => {
      const index = current.findIndex((item) => item.id === notification.id)
      if (index === -1) return [notification, ...current]
      const next = [...current]
      next[index] = notification
      return next
    })
  }, [])

  const markRead = useCallback((id: string) => {
    setRemote((current) =>
      current.map((item) => (item.id === id ? { ...item, read: true } : item)),
    )
    setLocal((current) =>
      current.map((item) => (item.id === id ? { ...item, read: true } : item)),
    )
    setUnreadCount((count) => Math.max(0, count - 1))
    if (!id.startsWith('local-') && !id.startsWith('staff-sync-')) {
      void markNotificationRead(id).catch(() => undefined)
    }
  }, [])

  const markAllRead = useCallback(() => {
    setRemote((current) => current.map((item) => ({ ...item, read: true })))
    setLocal((current) => current.map((item) => ({ ...item, read: true })))
    setUnreadCount(0)
    void markAllNotificationsRead().catch(() => undefined)
  }, [])

  const value = useMemo(
    () => ({
      items,
      unreadCount,
      live,
      refresh,
      push,
      upsert,
      markRead,
      markAllRead,
    }),
    [items, unreadCount, live, refresh, push, upsert, markRead, markAllRead],
  )

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components -- hook lives beside its provider
export function useNotifications() {
  const value = useContext(NotificationsContext)
  if (!value) {
    throw new Error('useNotifications must be used within NotificationsProvider')
  }
  return value
}
