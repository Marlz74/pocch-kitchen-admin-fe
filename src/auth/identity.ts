const issuer = import.meta.env.VITE_OIDC_ISSUER ?? 'http://localhost:8000'
const clientId = import.meta.env.VITE_OIDC_CLIENT_ID ?? 'kitchen-admin'
const redirectUri =
  import.meta.env.VITE_OIDC_REDIRECT_URI ?? 'http://localhost:5175/auth/callback'

const storageKey = 'kitchen.identity'
const verifierKey = 'kitchen.pkce'
const stateKey = 'kitchen.oidc.state'
const forceLoginKey = 'kitchen.force_login'
const authMessageSource = 'kitchen-admin-auth'
/** Refresh access token this many ms before expiry. */
const accessSkewMs = 60_000

const postLogoutRedirectUri =
  import.meta.env.VITE_OIDC_POST_LOGOUT_REDIRECT_URI ??
  `${window.location.origin}/login`

export type KitchenIdentity = {
  sub: string
  name: string | null
  staff: boolean
  patient: boolean
  accessToken: string
  refreshToken: string
  /** Used as id_token_hint for RP-initiated logout. */
  idToken?: string | null
  expiresAt: number
}

type AuthSuccessMessage = {
  source: typeof authMessageSource
  type: 'success'
  identity: KitchenIdentity
}

type AuthErrorMessage = {
  source: typeof authMessageSource
  type: 'error'
  message: string
}

type AuthMessage = AuthSuccessMessage | AuthErrorMessage

function readStoredRaw(): string | null {
  const fromLocal = localStorage.getItem(storageKey)
  if (fromLocal) return fromLocal

  // One-time migrate from older sessionStorage sessions (per-tab).
  const legacy = sessionStorage.getItem(storageKey)
  if (legacy) {
    localStorage.setItem(storageKey, legacy)
    sessionStorage.removeItem(storageKey)
    return legacy
  }
  return null
}

function parseIdentity(raw: string): KitchenIdentity | null {
  try {
    const parsed = JSON.parse(raw) as KitchenIdentity
    if (
      !parsed.sub ||
      !parsed.accessToken ||
      !parsed.refreshToken ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

/** Sync read for UI gates. Does not wipe on access expiry (refresh handles that). */
export function readIdentity(): KitchenIdentity | null {
  const raw = readStoredRaw()
  if (!raw) return null
  const parsed = parseIdentity(raw)
  if (!parsed) {
    clearIdentity()
    return null
  }
  return parsed
}

export function clearIdentity(): void {
  localStorage.removeItem(storageKey)
  sessionStorage.removeItem(storageKey)
  localStorage.removeItem(verifierKey)
  localStorage.removeItem(stateKey)
}

/**
 * End the POCCH Identity browser session so the next sign-in asks for
 * employee ID and password instead of silently reusing SSO cookies.
 *
 * Uses RP-initiated logout (GET) so Identity can clear its HttpOnly SSO
 * cookie. An id_token_hint skips the confirmation screen when present.
 */
export function endIdentitySession(idToken?: string | null): void {
  sessionStorage.setItem(forceLoginKey, '1')

  const url = new URL('/oauth/logout', issuer)
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('post_logout_redirect_uri', postLogoutRedirectUri)
  if (idToken) {
    url.searchParams.set('id_token_hint', idToken)
  }
  window.location.assign(url.toString())
}

function persistIdentity(identity: KitchenIdentity): void {
  localStorage.setItem(storageKey, JSON.stringify(identity))
  sessionStorage.removeItem(storageKey)
}

function accessTokenFresh(identity: KitchenIdentity): boolean {
  return identity.expiresAt > Date.now() + accessSkewMs
}

let refreshInFlight: Promise<KitchenIdentity | null> | null = null

/**
 * Ensure Identity access token is usable, refreshing via OIDC refresh_token when needed.
 * Shared in-flight promise so parallel API calls only refresh once.
 */
export async function ensureIdentity(): Promise<KitchenIdentity | null> {
  const current = readIdentity()
  if (!current) return null
  if (accessTokenFresh(current)) return current
  return refreshIdentity(current)
}

async function refreshIdentity(
  current: KitchenIdentity,
): Promise<KitchenIdentity | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const response = await fetch(new URL('/oauth/token', issuer), {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'refresh_token',
            client_id: clientId,
            refresh_token: current.refreshToken,
          }),
        })

        if (!response.ok) {
          clearIdentity()
          return null
        }

        const tokens = (await response.json()) as {
          access_token: string
          id_token?: string
          refresh_token?: string
          expires_in: number
        }

        const next: KitchenIdentity = {
          ...current,
          accessToken: tokens.access_token,
          refreshToken: tokens.refresh_token || current.refreshToken,
          idToken: tokens.id_token || current.idToken,
          expiresAt: Date.now() + tokens.expires_in * 1000,
        }

        if (tokens.id_token) {
          try {
            const claims = await verifiedClaims(tokens.id_token)
            next.name = claims.name ?? next.name
            next.staff = claims.staff === true
            next.patient = claims.patient === true
          } catch {
            /* keep prior claims if id_token verify fails on refresh */
          }
        }

        persistIdentity(next)
        return next
      } catch {
        clearIdentity()
        return null
      } finally {
        refreshInFlight = null
      }
    })()
  }

  return refreshInFlight
}

/** Open POCCH authorize in a popup when possible; fall back to full-page redirect. */
export async function beginSignIn(): Promise<KitchenIdentity> {
  // Must open in the same user-gesture turn (before any await) to avoid blockers.
  const popup = window.open('about:blank', 'pocch-auth', popupFeatures())

  try {
    const authorizeUrl = await buildAuthorizeUrl()

    if (!popup) {
      window.location.assign(authorizeUrl)
      return new Promise<KitchenIdentity>(() => {
        /* full-page navigation — never settles */
      })
    }

    popup.location.assign(authorizeUrl)
    return waitForPopupAuth(popup)
  } catch (error) {
    popup?.close()
    throw error
  }
}

export function notifyOpenerAuthSuccess(identity: KitchenIdentity): boolean {
  if (!window.opener || window.opener.closed) return false
  const message: AuthSuccessMessage = {
    source: authMessageSource,
    type: 'success',
    identity,
  }
  window.opener.postMessage(message, window.location.origin)
  return true
}

export function notifyOpenerAuthError(message: string): boolean {
  if (!window.opener || window.opener.closed) return false
  const payload: AuthErrorMessage = {
    source: authMessageSource,
    type: 'error',
    message,
  }
  window.opener.postMessage(payload, window.location.origin)
  return true
}

export function isAuthPopup(): boolean {
  try {
    return Boolean(window.opener && !window.opener.closed)
  } catch {
    return false
  }
}

function waitForPopupAuth(popup: Window): Promise<KitchenIdentity> {
  return new Promise((resolve, reject) => {
    let settled = false

    function finish(
      result: { ok: true; identity: KitchenIdentity } | { ok: false; error: Error },
    ) {
      if (settled) return
      settled = true
      window.removeEventListener('message', onMessage)
      window.clearInterval(closePoll)
      if (result.ok) {
        persistIdentity(result.identity)
        resolve(result.identity)
      } else {
        reject(result.error)
      }
    }

    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return
      if (!isAuthMessage(event.data)) return

      if (event.data.type === 'success') {
        finish({ ok: true, identity: event.data.identity })
        return
      }

      finish({
        ok: false,
        error: new Error(event.data.message || 'Sign-in did not finish.'),
      })
    }

    const closePoll = window.setInterval(() => {
      if (!popup.closed) return
      const existing = readIdentity()
      if (existing) {
        finish({ ok: true, identity: existing })
        return
      }
      finish({
        ok: false,
        error: new Error('Sign-in window was closed before finishing.'),
      })
    }, 400)

    window.addEventListener('message', onMessage)
  })
}

function isAuthMessage(value: unknown): value is AuthMessage {
  if (!value || typeof value !== 'object') return false
  const data = value as Partial<AuthMessage>
  if (data.source !== authMessageSource) return false
  if (data.type === 'success') {
    return Boolean(
      data.identity &&
        typeof data.identity === 'object' &&
        typeof data.identity.accessToken === 'string',
    )
  }
  return data.type === 'error' && typeof data.message === 'string'
}

function popupFeatures(): string {
  const width = 520
  const height = 680
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2))
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2))
  return [
    `width=${width}`,
    `height=${height}`,
    `left=${left}`,
    `top=${top}`,
    'menubar=no',
    'toolbar=no',
    'location=yes',
    'status=no',
    'resizable=yes',
    'scrollbars=yes',
  ].join(',')
}

async function buildAuthorizeUrl(): Promise<string> {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)))
  const state = base64Url(crypto.getRandomValues(new Uint8Array(16)))
  localStorage.setItem(verifierKey, verifier)
  localStorage.setItem(stateKey, state)

  const challenge = base64Url(
    new Uint8Array(
      await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(verifier),
      ),
    ),
  )
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'openid profile',
    state,
    nonce: base64Url(crypto.getRandomValues(new Uint8Array(16))),
    code_challenge: challenge,
    code_challenge_method: 'S256',
  })
  if (sessionStorage.getItem(forceLoginKey) === '1') {
    params.set('prompt', 'login')
    sessionStorage.removeItem(forceLoginKey)
  }
  const url = new URL('/oauth/authorize', issuer)
  url.search = params.toString()
  return url.toString()
}

let signInInFlight: Promise<KitchenIdentity> | null = null

export function completeSignIn(query: URLSearchParams): Promise<KitchenIdentity> {
  signInInFlight ??= finishSignIn(query).finally(() => {
    signInInFlight = null
  })

  return signInInFlight
}

async function finishSignIn(query: URLSearchParams): Promise<KitchenIdentity> {
  const expectedState = localStorage.getItem(stateKey)
  const verifier = localStorage.getItem(verifierKey)

  if (query.get('error')) {
    throw new Error('POCCH did not sign you in.')
  }

  if (
    !verifier ||
    !expectedState ||
    query.get('state') !== expectedState ||
    !query.get('code')
  ) {
    const existing = readIdentity()
    if (existing) return existing
    throw new Error('This sign-in link is no longer valid. Start again.')
  }

  const response = await fetch(new URL('/oauth/token', issuer), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      redirect_uri: redirectUri,
      code: query.get('code') ?? '',
      code_verifier: verifier,
    }),
  })

  if (!response.ok) {
    throw new Error('POCCH rejected the sign-in code.')
  }

  const tokens = (await response.json()) as {
    access_token: string
    id_token: string
    refresh_token: string
    expires_in: number
  }

  const claims = await verifiedClaims(tokens.id_token)
  const identity: KitchenIdentity = {
    sub: claims.sub,
    name: claims.name ?? null,
    staff: claims.staff === true,
    patient: claims.patient === true,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    idToken: tokens.id_token,
    expiresAt: Date.now() + tokens.expires_in * 1000,
  }
  localStorage.removeItem(stateKey)
  localStorage.removeItem(verifierKey)
  persistIdentity(identity)
  return identity
}

async function verifiedClaims(
  idToken: string,
): Promise<{ sub: string; name?: string; staff?: boolean; patient?: boolean }> {
  const [headerPart, payloadPart, signaturePart] = idToken.split('.')
  if (!headerPart || !payloadPart || !signaturePart) {
    throw new Error('The identity token is incomplete.')
  }

  const header = JSON.parse(
    new TextDecoder().decode(base64UrlDecode(headerPart)),
  ) as { kid?: string; alg?: string }
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('The identity token is not signed the way Kitchen expects.')
  }

  const jwks = (await (
    await fetch(new URL('/.well-known/jwks.json', issuer))
  ).json()) as {
    keys: Array<{ kid: string; kty: string; n: string; e: string; alg?: string }>
  }
  const jwk = jwks.keys.find((key) => key.kid === header.kid)
  if (!jwk) {
    throw new Error('POCCH has no signing key for this token.')
  }

  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256' },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const signature = base64UrlDecode(signaturePart)
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    signature.buffer.slice(
      signature.byteOffset,
      signature.byteOffset + signature.byteLength,
    ) as ArrayBuffer,
    new TextEncoder().encode(`${headerPart}.${payloadPart}`),
  )
  if (!valid) {
    throw new Error('The identity token signature does not match POCCH.')
  }

  const claims = JSON.parse(
    new TextDecoder().decode(base64UrlDecode(payloadPart)),
  ) as {
    iss?: string
    aud?: string | string[]
    exp?: number
    sub?: string
    name?: string
    staff?: boolean
    patient?: boolean
  }
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
  const issuerMatches =
    claims.iss?.replace(/\/$/, '') === issuer.replace(/\/$/, '')

  if (
    !issuerMatches ||
    !audience.includes(clientId) ||
    !claims.sub ||
    !claims.exp ||
    claims.exp * 1000 <= Date.now()
  ) {
    throw new Error('The identity token is not for Kitchen.')
  }

  return {
    sub: claims.sub,
    name: typeof claims.name === 'string' && claims.name !== '' ? claims.name : undefined,
    staff: claims.staff,
    patient: claims.patient,
  }
}

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlDecode(value: string): Uint8Array {
  const padded =
    value.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - (value.length % 4)) % 4)
  const binary = atob(padded)
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}
