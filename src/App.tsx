import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { Toaster } from './components/ui'
import { DashboardPage } from './pages/DashboardPage'
import { AuthCallbackPage } from './pages/AuthCallbackPage'
import { LoginPage } from './pages/LoginPage'
import { PlaceholderPage } from './pages/PlaceholderPage'
import { MenuPage } from './pages/MenuPage'
import { OrdersPage } from './pages/OrdersPage'
import { OrganisationPage } from './pages/OrganisationPage'
import { RolesPage } from './pages/RolesPage'
import { UsersPage } from './pages/UsersPage'

export default function App() {
  return (
    <BrowserRouter>
      <Toaster />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />

        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/menu" element={<MenuPage />} />
          <Route
            path="/pricing"
            element={
              <PlaceholderPage
                title="Pricing"
                description="Staff discount rules and daily entitlement settings."
              />
            }
          />
          <Route
            path="/packs"
            element={
              <PlaceholderPage
                title="Packs"
                description="Staff packs and company wallet grants."
              />
            }
          />
          <Route
            path="/finance"
            element={
              <PlaceholderPage
                title="Finance"
                description="Reports, refunds, ledger, and wallet liability."
              />
            }
          />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/users/import" element={<Navigate to="/users" replace />} />
          <Route path="/roles" element={<RolesPage />} />
          <Route path="/organisation" element={<OrganisationPage />} />
          <Route
            path="/settings"
            element={
              <PlaceholderPage
                title="Settings"
                description="System defaults such as entitlement and top-up limits."
              />
            }
          />
          <Route
            path="/notifications"
            element={
              <PlaceholderPage
                title="Notifications"
                description="Full inbox (non-archived). Bell shows the last 14 days only; archived_at hides rows from the inbox without immediate hard delete."
              />
            }
          />
          <Route path="/people" element={<Navigate to="/users" replace />} />
        </Route>

        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
