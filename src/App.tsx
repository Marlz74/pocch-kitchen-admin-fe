import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { RequirePermission } from './components/layout/RequirePermission'
import { RouteFallback } from './components/patterns/RouteFallback'
import { Toaster } from './components/ui'
import { AuthCallbackPage } from './pages/AuthCallbackPage'
import { LoginPage } from './pages/LoginPage'
import { NoAccessPage } from './pages/NoAccessPage'

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)
const KitchenHistoryPage = lazy(() =>
  import('./pages/KitchenHistoryPage').then((m) => ({ default: m.KitchenHistoryPage })),
)
const KitchenStorePage = lazy(() =>
  import('./pages/KitchenStorePage').then((m) => ({ default: m.KitchenStorePage })),
)
const KitchenScreenPage = lazy(() =>
  import('./pages/KitchenScreenPage').then((m) => ({ default: m.KitchenScreenPage })),
)
const MenuPage = lazy(() =>
  import('./pages/MenuPage').then((m) => ({ default: m.MenuPage })),
)
const OrdersPage = lazy(() =>
  import('./pages/OrdersPage').then((m) => ({ default: m.OrdersPage })),
)
const OrganisationPage = lazy(() =>
  import('./pages/OrganisationPage').then((m) => ({ default: m.OrganisationPage })),
)
const AuditLogsPage = lazy(() =>
  import('./pages/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage })),
)
const ExportLinksPage = lazy(() =>
  import('./pages/ExportLinksPage').then((m) => ({ default: m.ExportLinksPage })),
)
const FinancePage = lazy(() =>
  import('./pages/FinancePage').then((m) => ({ default: m.FinancePage })),
)
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })),
)
const PacksPage = lazy(() =>
  import('./pages/PacksPage').then((m) => ({ default: m.PacksPage })),
)
const InventoryPage = lazy(() =>
  import('./pages/InventoryPage').then((m) => ({ default: m.InventoryPage })),
)
const PricingPage = lazy(() =>
  import('./pages/PricingPage').then((m) => ({ default: m.PricingPage })),
)
const PublicSalesSharePage = lazy(() =>
  import('./pages/PublicSalesSharePage').then((m) => ({ default: m.PublicSalesSharePage })),
)
const RolesPage = lazy(() =>
  import('./pages/RolesPage').then((m) => ({ default: m.RolesPage })),
)
const TicketsPage = lazy(() =>
  import('./pages/TicketsPage').then((m) => ({ default: m.TicketsPage })),
)
const UsersPage = lazy(() =>
  import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })),
)

export default function App() {
  return (
    <BrowserRouter>
      <Toaster />
      <Suspense fallback={<RouteFallback fullScreen />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/no-access" element={<NoAccessPage />} />
          <Route path="/share/sales/:token" element={<PublicSalesSharePage />} />

          {/* Full-screen kitchen station: same sign-in, no sidebar. */}
          <Route element={<AppShell bare />}>
            <Route
              path="/kitchen"
              element={
                <RequirePermission permission="orders.kitchen">
                  <KitchenScreenPage />
                </RequirePermission>
              }
            />
          </Route>

          <Route element={<AppShell />}>
            <Route
              path="/kitchen/store"
              element={
                <RequirePermission permission={['store.view', 'store.production', 'store.manage']}>
                  <KitchenStorePage />
                </RequirePermission>
              }
            />
            <Route
              path="/kitchen/history"
              element={
                <RequirePermission permission="kitchen.reports">
                  <KitchenHistoryPage />
                </RequirePermission>
              }
            />
            <Route
              path="/dashboard"
              element={
                <RequirePermission permission="analytics.view" redirect>
                  <DashboardPage />
                </RequirePermission>
              }
            />
            <Route
              path="/orders"
              element={
                <RequirePermission permission="orders.view">
                  <OrdersPage />
                </RequirePermission>
              }
            />
            <Route
              path="/menu"
              element={
                <RequirePermission permission={['menu.manage', 'menu.availability']}>
                  <MenuPage />
                </RequirePermission>
              }
            />
            <Route
              path="/inventory"
              element={
                <RequirePermission permission="inventory.manage">
                  <InventoryPage />
                </RequirePermission>
              }
            />
            <Route
              path="/pricing"
              element={
                <RequirePermission permission="pricing.manage">
                  <PricingPage />
                </RequirePermission>
              }
            />
            <Route
              path="/packs"
              element={
                <RequirePermission permission="packs.manage">
                  <PacksPage />
                </RequirePermission>
              }
            />
            <Route
              path="/finance"
              element={
                <RequirePermission permission="finance.view">
                  <FinancePage />
                </RequirePermission>
              }
            />
            <Route
              path="/tickets"
              element={
                <RequirePermission permission="tickets.manage">
                  <TicketsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/export-links"
              element={
                <RequirePermission permission="exports.manage">
                  <ExportLinksPage />
                </RequirePermission>
              }
            />
            <Route
              path="/users"
              element={
                <RequirePermission permission="users.manage">
                  <UsersPage />
                </RequirePermission>
              }
            />
            <Route path="/users/import" element={<Navigate to="/users" replace />} />
            <Route
              path="/roles"
              element={
                <RequirePermission permission="roles.manage">
                  <RolesPage />
                </RequirePermission>
              }
            />
            <Route
              path="/organisation"
              element={
                <RequirePermission permission="organisation.manage">
                  <OrganisationPage />
                </RequirePermission>
              }
            />
            <Route
              path="/audit"
              element={
                <RequirePermission permission="audit.view">
                  <AuditLogsPage />
                </RequirePermission>
              }
            />
            <Route path="/settings" element={<Navigate to="/dashboard" replace />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/people" element={<Navigate to="/users" replace />} />
          </Route>

          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
