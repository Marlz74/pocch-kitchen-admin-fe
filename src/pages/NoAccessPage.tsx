import { useNavigate } from 'react-router-dom'
import { logoutKitchenSession } from '../api/client'
import { AuthLayout } from '../components/layout/AuthLayout'
import { Button } from '../components/ui'

export function NoAccessPage() {
  const navigate = useNavigate()

  async function onSignOut() {
    try {
      await logoutKitchenSession()
    } catch {
      navigate('/login', { replace: true })
    }
  }

  return (
    <AuthLayout>
      <div className="mx-auto w-full max-w-md animate-rise">
        <h1 className="text-3xl font-semibold tracking-tight text-auth-text">
          No access
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-auth-muted" role="alert">
          You do not have access to this resource. Kitchen Admin is for
          operations and administration roles. Use the staff ordering app if you
          need to order meals.
        </p>
        <div className="mt-8">
          <Button
            type="button"
            size="lg"
            fullWidth
            className="rounded-full"
            onClick={() => void onSignOut()}
          >
            Sign out
          </Button>
        </div>
      </div>
    </AuthLayout>
  )
}
