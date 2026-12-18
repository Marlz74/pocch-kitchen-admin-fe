import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { RequirePermission } from './components/layout/RequirePermission'
import { Toaster } from './components/ui'
import { DashboardPage } from './pages/DashboardPage'
import { KitchenHistoryPage } from './pages/KitchenHistoryPage'
import { KitchenStorePage } from './pages/KitchenStorePage'
import { KitchenScreenPage } from './pages/KitchenScreenPage'
import { AuthCallbackPage } from './pages/AuthCallbackPage'
import { LoginPage } from './pages/LoginPage'
import { NoAccessPage } from './pages/NoAccessPage'
import { MenuPage } from './pages/MenuPage'
import { OrdersPage } from './pages/OrdersPage'
import { OrganisationPage } from './pages/OrganisationPage'
import { AuditLogsPage } from './pages/AuditLogsPage'
import { ExportLinksPage } from './pages/ExportLinksPage'
import { FinancePage } from './pages/FinancePage'
import { NotificationsPage } from './pages/NotificationsPage'
import { PacksPage } from './pages/PacksPage'
import { InventoryPage } from './pages/InventoryPage'
import { PricingPage } from './pages/PricingPage'
import { PublicSalesSharePage } from './pages/PublicSalesSharePage'
import { RolesPage } from './pages/RolesPage'
import { TicketsPage } from './pages/TicketsPage'
import { UsersPage } from './pages/UsersPage'

export default function App() {
  return (
    <BrowserRouter>
      <Toaster />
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
    </BrowserRouter>
  )
}
