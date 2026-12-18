import { Suspense, useState, type ReactNode } from 'react'
import { ChevronRight, Menu, X, LogOut } from 'lucide-react'
import {
  NavLink,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { logoutKitchenSession } from '../../api/client'
import { readIdentity } from '../../auth/identity'
import { rememberReturnTo } from '../../auth/returnTo'
import { toast } from 'sonner'
import logo from '../../assets/pocch-logo-light.png'
import { navSections } from '../../config/navigation'
import { MeProvider, useMe } from '../../context/Me'
import { NotificationsProvider } from '../../context/Notifications'
import { WorkspaceScopeProvider } from '../../context/WorkspaceScope'
import { ConfirmDialog } from '../patterns/ConfirmDialog'
import { NotificationBell } from '../patterns/NotificationBell'
import { RouteFallback } from '../patterns/RouteFallback'
import { WorkspaceScopeControls } from './WorkspaceScopeControls'
import { cn } from '../../lib/cn'

/** More groups than this and the sidebar folds them. */
const FOLD_AFTER_GROUPS = 4
const NAV_OPEN_KEY = 'pocch.nav.open'

function readOpenGroups(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(NAV_OPEN_KEY) ?? '{}') as Record<string, boolean>
  } catch {
    return {}
  }
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { hasAnyPermission, loading } = useMe()
  const { pathname } = useLocation()
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(readOpenGroups)

  const sections = navSections
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => !item.permission || hasAnyPermission(item.permission),
      ),
    }))
    .filter((section) => section.items.length > 0)

  // Admins see every group; fold them so the list stays short.
  const headed = sections.filter((section) => section.label)
  const folding = headed.length > FOLD_AFTER_GROUPS

  function holdsCurrentPage(items: (typeof sections)[number]['items']) {
    return items.some(
      (item) => pathname === item.to || (!item.end && pathname.startsWith(`${item.to}/`)),
    )
  }

  function toggleGroup(id: string, open: boolean) {
    setOpenGroups((current) => {
      const next = { ...current, [id]: !open }
      try {
        localStorage.setItem(NAV_OPEN_KEY, JSON.stringify(next))
      } catch {
        /* private mode: just don't remember */
      }
      return next
    })
  }

  return (
    <nav
      className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      aria-label="Primary"
    >
      {loading ? (
        <p className="px-3 text-xs text-ink-muted">Loading access…</p>
      ) : null}
      <div className={cn('flex flex-col', folding ? 'gap-1.5' : 'gap-5')}>
        {sections.map((section) => {
          const current = holdsCurrentPage(section.items)
          const foldable = folding && Boolean(section.label)
          // The group with the current page is always open.
          const open = !foldable || current || Boolean(openGroups[section.id])

          return (
            <div key={section.id} className="flex flex-col gap-1">
              {section.label && foldable ? (
                <button
                  type="button"
                  aria-expanded={open}
                  disabled={current}
                  onClick={() => toggleGroup(section.id, open)}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-3 py-1.5 text-left text-[0.65rem] font-semibold uppercase tracking-[0.14em] transition-colors',
                    current ? 'cursor-default text-ink-muted' : 'cursor-pointer text-ink-faint hover:text-ink',
                  )}
                >
                  <ChevronRight
                    className={cn('size-3 shrink-0 transition-transform', open && 'rotate-90')}
                    aria-hidden
                  />
                  <span className="flex-1">{section.label}</span>
                  {!open ? (
                    <span className="font-medium tracking-normal normal-case">
                      {section.items.length}
                    </span>
                  ) : null}
                </button>
              ) : section.label ? (
                <p className="px-3 pb-1 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">
                  {section.label}
                </p>
              ) : null}
              {open
                ? section.items.map(({ to, label, icon: Icon, end }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={end}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-brand-muted text-brand'
                            : 'text-ink-muted hover:bg-canvas hover:text-ink',
                        )
                      }
                    >
                      <Icon className="size-4 shrink-0" aria-hidden />
                      {label}
                    </NavLink>
                  ))
                : null}
            </div>
          )
        })}
      </div>
    </nav>
  )
}

function titleCase(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function appRoleLabel(me: ReturnType<typeof useMe>['me']): string {
  const names = [...new Set((me?.roles ?? []).map((role) => role.role_name).filter(Boolean))]
  if (names.length === 0) return 'No role assigned'
  return names.join(' · ')
}

function UserCard() {
  const { me } = useMe()
  const identity = readIdentity()
  const name = titleCase(
    [me?.first_name, me?.last_name].filter(Boolean).join(' ').trim() ||
      identity?.name?.trim() ||
      'Signed in',
  )
  const role = appRoleLabel(me)
  const initial = name.slice(0, 1).toUpperCase()

  return (
    <div className="flex items-center gap-3 rounded-full border border-border bg-surface px-3 py-2 shadow-sm">
      <div
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white shadow-sm"
        aria-hidden
      >
        {initial}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-ink">{name}</p>
        <p className="truncate text-xs text-ink-muted">{role}</p>
      </div>
    </div>
  )
}

function AppShellFrame({ children }: { children?: ReactNode }) {
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  async function confirmLogout() {
    setLoggingOut(true)
    try {
      toast.success('Signed out', {
        description: 'You have left Kitchen Admin.',
      })
      setLogoutOpen(false)
      // Ends Kitchen + Identity sessions; browser leaves this page.
      await logoutKitchenSession()
    } catch {
      setLoggingOut(false)
      navigate('/login', { replace: true })
    }
  }

  return (
    <div className="flex h-svh overflow-hidden bg-canvas text-ink">
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 bg-ink/30 lg:hidden"
          aria-hidden
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-surface shadow-md transition-transform duration-200 lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div className="hidden shrink-0 px-5 py-5 lg:block">
          <img
            src={logo}
            alt="Pocch"
            className="h-10 w-auto object-contain object-left"
          />
        </div>
        <div className="flex shrink-0 items-center justify-between px-4 py-4 lg:hidden">
          <img src={logo} alt="Pocch" className="h-8 w-auto object-contain" />
          <button
            type="button"
            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-ink-muted"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <SidebarNav onNavigate={() => setMobileOpen(false)} />

        <div className="mt-auto shrink-0 space-y-2 border-t border-border px-3 py-3">
          <UserCard />
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false)
              setLogoutOpen(true)
            }}
            className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:bg-danger-muted hover:text-danger"
          >
            <LogOut className="size-4 shrink-0" aria-hidden />
            Log out
          </button>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-30 shrink-0 border-b border-border bg-surface/95 shadow-sm backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface text-ink shadow-sm"
                aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen((open) => !open)}
              >
                {mobileOpen ? (
                  <X className="size-5" aria-hidden />
                ) : (
                  <Menu className="size-5" aria-hidden />
                )}
              </button>
              <img
                src={logo}
                alt="Pocch"
                className="h-8 w-auto object-contain"
              />
            </div>
            <NotificationBell />
          </div>
          <div className="border-t border-border px-4 py-2.5">
            <WorkspaceScopeControls />
          </div>
        </header>

        <header className="sticky top-0 z-20 hidden shrink-0 items-center justify-between gap-3 border-b border-border bg-canvas/90 px-6 py-3 backdrop-blur lg:flex lg:px-8">
          <WorkspaceScopeControls />
          <NotificationBell />
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <main className="mx-auto w-full max-w-7xl px-4 py-6 pb-16 sm:px-6 lg:px-8">
            <Suspense fallback={<RouteFallback />}>
              {children ?? <Outlet />}
            </Suspense>
          </main>
        </div>
      </div>

      <ConfirmDialog
        open={logoutOpen}
        title="Log out?"
        description="You will need to sign in again to manage kitchens, packs, and finance."
        confirmLabel="Log out"
        tone="danger"
        busy={loggingOut}
        onCancel={() => setLogoutOpen(false)}
        onConfirm={confirmLogout}
      />
    </div>
  )
}

function AdminPortalGate({
  children,
  bare = false,
}: {
  children?: ReactNode
  bare?: boolean
}) {
  const { loading, canAccessAdminPortal } = useMe()

  if (loading) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-canvas text-sm text-ink-muted">
        Checking access…
      </div>
    )
  }

  if (!canAccessAdminPortal) {
    return <Navigate to="/no-access" replace />
  }

  return (
    <WorkspaceScopeProvider>
      <NotificationsProvider>
        {bare ? (
          <Suspense fallback={<RouteFallback fullScreen />}>
            {children ?? <Outlet />}
          </Suspense>
        ) : (
          <AppShellFrame>{children}</AppShellFrame>
        )}
      </NotificationsProvider>
    </WorkspaceScopeProvider>
  )
}

/**
 * Signed-in admin pages. `bare` keeps the same login and access checks but
 * drops the sidebar and top bar (used by the full-screen Kitchen screen).
 */
export function AppShell({
  children,
  bare = false,
}: {
  children?: ReactNode
  bare?: boolean
}) {
  const location = useLocation()

  if (!readIdentity()) {
    rememberReturnTo(`${location.pathname}${location.search}`)
    return <Navigate to="/login" replace />
  }

  return (
    <MeProvider>
      <AdminPortalGate bare={bare}>{children}</AdminPortalGate>
    </MeProvider>
  )
}
