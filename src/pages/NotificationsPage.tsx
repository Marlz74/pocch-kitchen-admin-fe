import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ApiError } from '../api/client'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type InboxNotification,
} from '../api/notifications'
import { EmptyState } from '../components/patterns/EmptyState'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { ListPageSkeleton } from '../components/patterns/pageSkeletons'
import { useNotifications } from '../context/Notifications'
import { cn } from '../lib/cn'

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}

function formatWhen(iso?: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString()
}

export function NotificationsPage() {
  const { refresh } = useNotifications()
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState<InboxNotification[]>([])

  async function load() {
    setLoading(true)
    try {
      const result = await fetchNotifications({ limit: 100, full: true })
      setRows(result.items)
    } catch (error) {
      toast.error('Could not load notifications', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function onMarkRead(id: string) {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, read: true } : row)),
    )
    try {
      await markNotificationRead(id)
      await refresh()
    } catch {
      /* optimistic */
    }
  }

  async function onMarkAll() {
    setRows((current) => current.map((row) => ({ ...row, read: true })))
    try {
      await markAllNotificationsRead()
      await refresh()
    } catch (error) {
      toast.error('Could not mark all read', {
        description: errorMessage(error, 'Try again.'),
      })
    }
  }

  const unread = rows.filter((row) => !row.read).length

  return (
    <div className="space-y-6 animate-fade">
      {loading && rows.length === 0 ? (
        <PageLoading label="Loading notifications…">
          <ListPageSkeleton />
        </PageLoading>
      ) : (
        <>
          <PageHeader
            title="Notifications"
            description="Personal inbox. Bell shows the last 14 days; archived rows stay out of the inbox."
            actions={
              <button
                type="button"
                className="cursor-pointer rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-brand shadow-sm disabled:cursor-not-allowed disabled:opacity-40"
                disabled={unread === 0}
                onClick={() => void onMarkAll()}
              >
                Mark all read
              </button>
            }
          />

          {rows.length === 0 ? (
            <EmptyState
              title="No notifications"
              description="Order alerts, grants, and sync updates will land here."
            />
          ) : (
            <ul className="overflow-hidden rounded-xl border border-border bg-surface shadow-md">
              {rows.map((row) => {
                const content = (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-ink">{row.title}</p>
                      {!row.read ? (
                        <span className="mt-1 size-2 shrink-0 rounded-full bg-brand" />
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm text-ink-muted">{row.body}</p>
                    <p className="mt-2 text-xs text-ink-faint">
                      {formatWhen(row.created_at)}
                    </p>
                  </>
                )

                return (
                  <li key={row.id} className="border-b border-border last:border-0">
                    {row.href ? (
                      <Link
                        to={row.href}
                        className={cn(
                          'block px-5 py-4 transition hover:bg-canvas',
                          !row.read && 'bg-brand-muted/30',
                        )}
                        onClick={() => void onMarkRead(row.id)}
                      >
                        {content}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className={cn(
                          'block w-full cursor-pointer px-5 py-4 text-left transition hover:bg-canvas',
                          !row.read && 'bg-brand-muted/30',
                        )}
                        onClick={() => void onMarkRead(row.id)}
                      >
                        {content}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
