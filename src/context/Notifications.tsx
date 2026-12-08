import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

export type AppNotification = {
  id: string
  title: string
  body: string
  time: string
  read: boolean
  href?: string
}

type NotificationsContextValue = {
  items: AppNotification[]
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

const seed: AppNotification[] = [
  {
    id: 'n1',
    title: 'Refund awaiting approval',
    body: 'Staff requested a refund for order #1021.',
    time: '12 min ago',
    read: false,
    href: '/finance',
  },
  {
    id: 'n2',
    title: 'Ticket reply',
    body: 'Kitchen responded on “late delivery”.',
    time: '34 min ago',
    read: false,
    href: '/orders',
  },
]

function nowLabel() {
  return 'Just now'
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<AppNotification[]>(seed)

  const push = useCallback<NotificationsContextValue['push']>((notification) => {
    const id = notification.id ?? `n-${crypto.randomUUID()}`
    setItems((current) => [
      {
        id,
        title: notification.title,
        body: notification.body,
        href: notification.href,
        time: notification.time ?? nowLabel(),
        read: notification.read ?? false,
      },
      ...current,
    ])
    return id
  }, [])

  const upsert = useCallback((notification: AppNotification) => {
    setItems((current) => {
      const index = current.findIndex((item) => item.id === notification.id)
      if (index === -1) return [notification, ...current]
      const next = [...current]
      next[index] = notification
      return next
    })
  }, [])

  const markRead = useCallback((id: string) => {
    setItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, read: true } : item,
      ),
    )
  }, [])

  const markAllRead = useCallback(() => {
    setItems((current) => current.map((item) => ({ ...item, read: true })))
  }, [])

  const value = useMemo(
    () => ({ items, push, upsert, markRead, markAllRead }),
    [items, push, upsert, markRead, markAllRead],
  )

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  )
}

export function useNotifications() {
  const value = useContext(NotificationsContext)
  if (!value) {
    throw new Error('useNotifications must be used within NotificationsProvider')
  }
  return value
}
