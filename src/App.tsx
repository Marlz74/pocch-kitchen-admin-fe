import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { Toaster } from './components/ui'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'
import { PlaceholderPage } from './pages/PlaceholderPage'

export default function App() {
  return (
    <BrowserRouter>
      <Toaster />
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route
            path="/orders"
            element={
              <PlaceholderPage
                title="Orders"
                description="Staff and counter order activity across kitchens."
              />
            }
          />
          <Route
            path="/menu"
            element={
              <PlaceholderPage
                title="Menu"
                description="Meals, categories, and daily availability."
              />
            }
          />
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
          <Route
            path="/users"
            element={
              <PlaceholderPage
                title="Users"
                description="Staff directory, registry import, and account status. Job title is profile data — access comes from roles."
              />
            }
          />
          <Route
            path="/roles"
            element={
              <PlaceholderPage
                title="Roles"
                description="Access roles use a display name in the UI and a slug internally (admin, finance, staff, …). Visitor is a counter customer type, not a login role."
              />
            }
          />
          <Route
            path="/organisation"
            element={
              <PlaceholderPage
                title="Organisation"
                description="Branches, kitchens, delivery locations, and POS terminals."
              />
            }
          />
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
