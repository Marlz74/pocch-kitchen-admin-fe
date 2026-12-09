import { useState, type ReactNode } from 'react'
import { Menu, X, LogOut } from 'lucide-react'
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
import { WorkspaceScopeControls } from './WorkspaceScopeControls'
import { cn } from '../../lib/cn'

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { hasPermission, loading } = useMe()

  const sections = navSections
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => !item.permission || hasPermission(item.permission),
      ),
    }))
    .filter((section) => section.items.length > 0)

  return (
    <nav
      className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      aria-label="Primary"
    >
      {loading ? (
        <p className="px-3 text-xs text-ink-muted">Loading access…</p>
      ) : null}
      {sections.map((section) => (
        <div key={section.id} className="flex flex-col gap-1">
          {section.label ? (
            <p className="px-3 pb-1 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">
              {section.label}
            </p>
          ) : null}
          {section.items.map(({ to, label, icon: Icon, end }) => (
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
          ))}
        </div>
      ))}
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
            {children ?? <Outlet />}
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

function AdminPortalGate({ children }: { children?: ReactNode }) {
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
        <AppShellFrame>{children}</AppShellFrame>
      </NotificationsProvider>
    </WorkspaceScopeProvider>
  )
}

export function AppShell({ children }: { children?: ReactNode }) {
  const location = useLocation()

  if (!readIdentity()) {
    rememberReturnTo(`${location.pathname}${location.search}`)
    return <Navigate to="/login" replace />
  }

  return (
    <MeProvider>
      <AdminPortalGate>{children}</AdminPortalGate>
    </MeProvider>
  )
}
