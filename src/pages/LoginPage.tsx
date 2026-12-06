import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { beginSignIn, readIdentity } from '../auth/identity'
import { AuthLayout } from '../components/layout/AuthLayout'
import { Button } from '../components/ui'
import pocchIconBg from '../assets/favicon-bg.png'

export function LoginPage() {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (readIdentity()) {
    return <Navigate to="/dashboard" replace />
  }

  async function onSignIn() {
    setError(null)
    setSubmitting(true)
    try {
      await beginSignIn()
      navigate('/dashboard', { replace: true })
    } catch (reason) {
      setSubmitting(false)
      setError(
        reason instanceof Error
          ? reason.message
          : 'Could not reach POCCH. Try again.',
      )
    }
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

        <Button
          type="button"
          size="lg"
          fullWidth
          disabled={submitting}
          className="mt-9 h-12 rounded-xl text-[0.95rem]"
          onClick={() => void onSignIn()}
        >
          <img
            src={pocchIconBg}
            alt=""
            className="size-5 rounded-sm"
            aria-hidden
          />
          {submitting ? 'Waiting for POCCH…' : 'Continue with POCCH'}
        </Button>
      </div>
    </AuthLayout>
  )
}
