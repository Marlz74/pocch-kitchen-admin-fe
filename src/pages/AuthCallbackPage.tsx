import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ensureKitchenSession } from '../api/client'
import {
  completeSignIn,
  isAuthPopup,
  notifyOpenerAuthError,
  notifyOpenerAuthSuccess,
} from '../auth/identity'
import { consumeReturnTo } from '../auth/returnTo'
import { AuthLayout } from '../components/layout/AuthLayout'

export function AuthCallbackPage() {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('Checking the identity token from POCCH.')

  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    const inPopup = isAuthPopup()

    completeSignIn(query)
      .then(async (identity) => {
        try {
          await ensureKitchenSession()
        } catch {
          /* Kitchen /auth/login retries on Access API calls. */
        }
        if (inPopup && notifyOpenerAuthSuccess(identity)) {
          setStatus('Signed in. You can close this window.')
          window.setTimeout(() => window.close(), 150)
          return
        }
        navigate(consumeReturnTo('/dashboard'), { replace: true })
      })
      .catch((reason: unknown) => {
        const message =
          reason instanceof Error ? reason.message : 'Sign-in did not finish.'
        if (inPopup && notifyOpenerAuthError(message)) {
          setError(message)
          setStatus('You can close this window and try again.')
          window.setTimeout(() => window.close(), 400)
          return
        }
        setError(message)
      })
  }, [navigate])

  return (
    <AuthLayout>
      <div className="mx-auto w-full max-w-md">
        <h1 className="text-3xl font-semibold tracking-tight text-auth-text">
          Signing in
        </h1>
        <p
          className="mt-2 text-sm text-auth-muted"
          role={error ? 'alert' : undefined}
        >
          {error ?? status}
        </p>
      </div>
    </AuthLayout>
  )
}
