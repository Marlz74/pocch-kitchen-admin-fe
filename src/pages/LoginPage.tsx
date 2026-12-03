import { useState, type SubmitEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { AuthLayout } from '../components/layout/AuthLayout'
import { Button, Input } from '../components/ui'
import { cn } from '../lib/cn'

export function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!email.trim() || !password) {
      setError('Enter your email and password to continue.')
      return
    }

    setSubmitting(true)
    // UI shell only — wire to /api/v1 auth in week 2.
    window.setTimeout(() => {
      setSubmitting(false)
      navigate('/dashboard', { replace: true })
    }, 450)
  }

  return (
    <AuthLayout>
      <div className="mx-auto w-full max-w-md animate-rise">
        <h1 className="text-3xl font-semibold tracking-tight text-auth-text sm:text-[2rem]">
          Sign in
        </h1>
        <p className="mt-2 text-sm text-auth-muted">
          Kitchen Admin for operations, packs, and finance.
        </p>

        <form onSubmit={onSubmit} className="mt-9 space-y-4" noValidate>
          <div>
            <label htmlFor="email" className="sr-only">
              Email
            </label>
            <Input
              id="email"
              name="email"
              type="email"
              tone="dark"
              autoComplete="username"
              inputMode="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              invalid={Boolean(error) && !email.trim()}
            />
          </div>

          <div className="relative">
            <label htmlFor="password" className="sr-only">
              Password
            </label>
            <Input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              tone="dark"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              invalid={Boolean(error) && !password}
              className="pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className={cn(
                'absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-auth-muted',
                'transition-colors hover:text-auth-text',
              )}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden />
              ) : (
                <Eye className="size-4" aria-hidden />
              )}
            </button>
          </div>

          {error ? (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            size="lg"
            fullWidth
            disabled={submitting}
            className="mt-2 h-12 rounded-xl text-[0.95rem]"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </div>
    </AuthLayout>
  )
}
