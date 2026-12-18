import {
  clearIdentity,
  endIdentitySession,
  ensureIdentity,
  readIdentity,
} from '../auth/identity'

const apiBase =
  import.meta.env.VITE_KITCHEN_API_URL ?? 'http://localhost:8001/api/v1'
const apiOrigin = new URL(apiBase, window.location.origin).origin

export type ApiEnvelope<T> = {
  status: 'success' | 'error'
  message: string
  data: T
  meta?: Record<string, unknown>
  errors?: Record<string, string[]>
}

export class ApiError extends Error {
  status: number
  errors: Record<string, string[]>

  constructor(
    message: string,
    status: number,
    errors: Record<string, string[]> = {},
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors
  }
}

/** In-memory flag: Kitchen SPA cookie session exists for this page life. */
let kitchenSessionReady = false
let loginInFlight: Promise<void> | null = null
let csrfReady = false

function readXsrfToken(): string | null {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/)
  if (!match?.[1]) return null
  try {
    return decodeURIComponent(match[1])
  } catch {
    return match[1]
  }
}

async function ensureCsrfCookie(): Promise<void> {
  if (csrfReady && readXsrfToken()) return
  const response = await fetch(`${apiOrigin}/sanctum/csrf-cookie`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    throw new ApiError('Could not start a secure Kitchen session.', response.status)
  }
  csrfReady = true
}

export function resetKitchenSessionFlag(): void {
  kitchenSessionReady = false
  csrfReady = false
}

/** Exchange a verified Identity access token for a Kitchen Sanctum cookie. */
export async function loginKitchenSession(accessToken: string): Promise<void> {
  await ensureCsrfCookie()
  await requestRaw<{ authenticated: boolean; user_id: string }>(
    '/auth/login',
    {
      method: 'POST',
      json: { access_token: accessToken },
      auth: false,
    },
  )
  kitchenSessionReady = true
}

/** Ensure Identity is fresh and a Kitchen cookie session exists. */
export async function ensureKitchenSession(): Promise<void> {
  const identity = await ensureIdentity()
  if (!identity) {
    throw new ApiError('Sign in with POCCH first.', 401)
  }

  if (kitchenSessionReady) return

  if (!loginInFlight) {
    loginInFlight = loginKitchenSession(identity.accessToken).finally(() => {
      loginInFlight = null
    })
  }
  await loginInFlight
}

export async function logoutKitchenSession(): Promise<void> {
  const idToken = readIdentity()?.idToken ?? null
  try {
    await ensureCsrfCookie()
    await requestRaw<null>('/auth/logout', {
      method: 'POST',
      auth: false,
    })
  } catch {
    /* still clear local state */
  } finally {
    resetKitchenSessionFlag()
    clearIdentity()
  }
  // Full-page Identity logout clears SSO cookies, then returns to /login.
  endIdentitySession(idToken)
}

export async function apiGet<T>(
  path: string,
  query?: Record<string, string | number | undefined | null>,
  options?: { signal?: AbortSignal },
): Promise<{ data: T; meta?: Record<string, unknown>; message: string }> {
  const qs = new URLSearchParams()
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue
      qs.set(key, String(value))
    }
  }
  const suffix = qs.size > 0 ? `?${qs}` : ''
  return request<T>(`${path}${suffix}`, { method: 'GET', signal: options?.signal })
}

/** Unauthenticated GET (public share pages). */
export async function apiGetPublic<T>(
  path: string,
  query?: Record<string, string | number | undefined | null>,
): Promise<{ data: T; meta?: Record<string, unknown>; message: string }> {
  const qs = new URLSearchParams()
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue
      qs.set(key, String(value))
    }
  }
  const suffix = qs.size > 0 ? `?${qs}` : ''
  return request<T>(`${path}${suffix}`, { method: 'GET', auth: false })
}

export async function apiPost<T>(
  path: string,
  json?: unknown,
): Promise<{ data: T; meta?: Record<string, unknown>; message: string }> {
  return request<T>(path, { method: 'POST', json })
}

export async function apiPatch<T>(
  path: string,
  json?: unknown,
): Promise<{ data: T; meta?: Record<string, unknown>; message: string }> {
  return request<T>(path, { method: 'PATCH', json })
}

export async function apiDelete<T = null>(
  path: string,
): Promise<{ data: T; meta?: Record<string, unknown>; message: string }> {
  return request<T>(path, { method: 'DELETE' })
}

type ApiRequestInit = {
  method: string
  json?: unknown
  auth?: boolean
  /** Lets a caller cancel a request it no longer needs. */
  signal?: AbortSignal
}

async function request<T>(
  path: string,
  init: ApiRequestInit = { method: 'GET' },
): Promise<{ data: T; meta?: Record<string, unknown>; message: string }> {
  if (init.auth !== false) {
    await ensureKitchenSession()
  }
  try {
    return await requestRaw<T>(path, init)
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      error.status !== 401 ||
      init.auth === false
    ) {
      throw error
    }

    // Session cookie may have expired — refresh Identity and re-login once.
    resetKitchenSessionFlag()
    const identity = await ensureIdentity()
    if (!identity) {
      clearIdentity()
      throw error
    }
    await loginKitchenSession(identity.accessToken)
    return requestRaw<T>(path, init)
  }
}

async function requestRaw<T>(
  path: string,
  init: ApiRequestInit = { method: 'GET' },
): Promise<{ data: T; meta?: Record<string, unknown>; message: string }> {
  const method = init.method.toUpperCase()
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  }
  if (init.json !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    await ensureCsrfCookie()
    const xsrf = readXsrfToken()
    if (xsrf) headers['X-XSRF-TOKEN'] = xsrf
  }

  const response = await fetch(`${apiBase}${path}`, {
    method: init.method,
    headers,
    credentials: 'include',
    body: init.json !== undefined ? JSON.stringify(init.json) : undefined,
    signal: init.signal,
  })

  let envelope: ApiEnvelope<T> | null
  try {
    envelope = (await response.json()) as ApiEnvelope<T>
  } catch {
    envelope = null
  }

  if (!response.ok || !envelope || envelope.status === 'error') {
    if (response.status === 401 && !readIdentity()) {
      clearIdentity()
    }
    throw new ApiError(
      envelope?.message ?? `Request failed (${response.status})`,
      response.status,
      envelope?.errors ?? {},
    )
  }

  return {
    data: envelope.data,
    meta: envelope.meta,
    message: envelope.message,
  }
}

/** Download a file (e.g. a CSV report) with the signed-in session and save it. */
export async function apiDownload(
  path: string,
  query: Record<string, string | number | undefined | null>,
  filename: string,
): Promise<void> {
  await ensureKitchenSession()
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') qs.set(key, String(value))
  }
  const response = await fetch(`${apiBase}${path}${qs.size ? `?${qs}` : ''}`, {
    headers: { Accept: 'text/csv, application/json', 'X-Requested-With': 'XMLHttpRequest' },
    credentials: 'include',
  })
  if (!response.ok) {
    throw new ApiError(`Download failed (${response.status})`, response.status)
  }
  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
