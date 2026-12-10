import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { Toaster } from './components/ui'
import { DashboardPage } from './pages/DashboardPage'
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

        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/menu" element={<MenuPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/packs" element={<PacksPage />} />
          <Route path="/finance" element={<FinancePage />} />
          <Route path="/tickets" element={<TicketsPage />} />
          <Route path="/export-links" element={<ExportLinksPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/users/import" element={<Navigate to="/users" replace />} />
          <Route path="/roles" element={<RolesPage />} />
          <Route path="/organisation" element={<OrganisationPage />} />
          <Route path="/audit" element={<AuditLogsPage />} />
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
