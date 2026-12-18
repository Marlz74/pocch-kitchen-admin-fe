import type { ReactNode } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { navSections } from '../../config/navigation'
import { useMe } from '../../context/Me'
import { EmptyState } from '../patterns/EmptyState'

function useFirstAllowedPath(): string | null {
  const { hasAnyPermission } = useMe()
  for (const section of navSections) {
    for (const item of section.items) {
      if (!item.permission || hasAnyPermission(item.permission)) return item.to
    }
  }
  return null
}


export function RequirePermission({
  permission,
  redirect = false,
  children,
}: {
  /** One key, or a list where any one is enough. */
  permission: string | string[]
  redirect?: boolean
  children: ReactNode
}) {
  const { hasAnyPermission } = useMe()
  const fallback = useFirstAllowedPath()

  if (hasAnyPermission(permission)) return <>{children}</>

  if (redirect) {
    return <Navigate to={fallback ?? '/notifications'} replace />
  }

  return (
    <EmptyState
      title="You don't have access to this page"
      description="Request access if you need it."
      action={
        fallback ? (
          <Link
            to={fallback}
            className="inline-flex h-10 items-center rounded-full border border-border bg-surface px-5 text-sm font-semibold text-ink"
          >
            Go to an allowed page
          </Link>
        ) : undefined
      }
    />
  )
}
