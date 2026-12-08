import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ensureKitchenSession } from '../api/client'
import { beginSignIn, readIdentity } from '../auth/identity'
import { consumeReturnTo } from '../auth/returnTo'
import { AuthLayout } from '../components/layout/AuthLayout'
import { Button } from '../components/ui'
import pocchIconBg from '../assets/favicon-bg.png'

export function LoginPage() {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const alreadySignedIn = Boolean(readIdentity())

  useEffect(() => {
    if (!alreadySignedIn) return
    navigate(consumeReturnTo('/dashboard'), { replace: true })
  }, [alreadySignedIn, navigate])

  async function onSignIn() {
    setError(null)
    setSubmitting(true)
    try {
      await beginSignIn()
      try {
        await ensureKitchenSession()
      } catch {
        /* Access APIs bootstrap on first call if needed; Identity session is enough to enter. */
      }
      navigate(consumeReturnTo('/dashboard'), { replace: true })
    } catch (reason) {
      setSubmitting(false)
      setError(
        reason instanceof Error
          ? reason.message
          : 'Could not reach POCCH. Try again.',
      )
    }
  }

  if (alreadySignedIn) {
    return (
      <AuthLayout>
        <div className="mx-auto w-full max-w-md animate-rise">
          <h1 className="text-3xl font-semibold tracking-tight text-auth-text sm:text-[2rem]">
            Signing in
          </h1>
          <p className="mt-2 text-sm text-auth-muted">Taking you back…</p>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <div className="mx-auto w-full max-w-md animate-rise">
        <h1 className="text-3xl font-semibold tracking-tight text-auth-text sm:text-[2rem]">
          Sign in
        </h1>

        {error ? (
          <p className="mt-6 text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}

        <div className="mt-8">
          <Button
            type="button"
            className="h-12 w-full rounded-full"
            disabled={submitting}
            onClick={() => void onSignIn()}
          >
            <img
              src={pocchIconBg}
              alt=""
              className="size-5 rounded-sm object-cover"
              aria-hidden
            />
            {submitting ? 'Opening POCCH…' : 'Continue with POCCH'}
          </Button>
        </div>
      </div>
    </AuthLayout>
  )
}
