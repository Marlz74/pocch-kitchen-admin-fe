import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { cn } from '../../lib/cn'

/** Bell inbox: last 14 days, capped list. Archived rows never appear (API filters archived_at). */
export const NOTIFICATION_INBOX_DAYS = 14
export const NOTIFICATION_BELL_LIMIT = 20

export type AppNotification = {
  id: string
  title: string
  body: string
  time: string
  read: boolean
  href?: string
}

const sampleNotifications: AppNotification[] = [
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
  {
    id: 'n3',
    title: 'Export ready',
    body: 'Your orders CSV finished generating.',
    time: '1 hr ago',
    read: true,
  },
  {
    id: 'n4',
    title: 'Low portions',
    body: 'Jollof rice is under the daily limit.',
    time: '2 hr ago',
    read: true,
    href: '/menu',
  },
]

type NotificationBellProps = {
  className?: string
}

export function NotificationBell({ className }: NotificationBellProps) {
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState(sampleNotifications)

  const unread = items.filter((item) => !item.read).length

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  function markAllRead() {
    setItems((current) => current.map((item) => ({ ...item, read: true })))
  }

  function markRead(id: string) {
    setItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, read: true } : item,
      ),
    )
  }

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        type="button"
        aria-label={
          unread > 0
            ? `Notifications, ${unread} unread`
            : 'Notifications'
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'relative inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-ink shadow-sm transition hover:-translate-y-px hover:shadow-md',
          open && 'border-brand shadow-md',
        )}
      >
        <Bell className="size-4" aria-hidden />
        {unread > 0 ? (
          <span className="absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-full bg-brand text-[0.625rem] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 z-50 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-border bg-surface shadow-lg animate-rise"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-ink">Notifications</p>
              <p className="text-xs text-ink-muted">
                {unread > 0 ? `${unread} unread` : 'You’re up to date'}
              </p>
            </div>
            <button
              type="button"
              className="cursor-pointer text-xs font-semibold text-brand disabled:cursor-not-allowed disabled:opacity-40"
              disabled={unread === 0}
              onClick={markAllRead}
            >
              Mark all read
            </button>
          </div>

          <ul className="max-h-80 overflow-y-auto">
            {items.length === 0 ? (
              <li className="px-4 py-10 text-center text-sm text-ink-muted">
                No recent notifications.
              </li>
            ) : (
              items.slice(0, NOTIFICATION_BELL_LIMIT).map((item) => (
                <li key={item.id} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    className={cn(
                      'flex w-full cursor-pointer flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-canvas',
                      !item.read && 'bg-brand-muted/40',
                    )}
                    onClick={() => {
                      markRead(item.id)
                      setOpen(false)
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-ink">
                        {item.title}
                      </p>
                      {!item.read ? (
                        <span
                          className="mt-1 size-2 shrink-0 rounded-full bg-brand"
                          aria-label="Unread"
                        />
                      ) : null}
                    </div>
                    <p className="text-sm text-ink-muted">{item.body}</p>
                    <p className="text-xs text-ink-faint">{item.time}</p>
                  </button>
                </li>
              ))
            )}
          </ul>

          <div className="flex items-center justify-between gap-3 border-t border-border bg-canvas/60 px-4 py-2.5">
            <p className="text-xs text-ink-muted">
              Showing last {NOTIFICATION_INBOX_DAYS} days
            </p>
            <Link
              to="/notifications"
              className="text-xs font-semibold text-brand hover:text-brand-hover"
              onClick={() => setOpen(false)}
            >
              View all
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  )
}
