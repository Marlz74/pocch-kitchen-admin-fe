const returnToKey = 'kitchen.returnTo'

const blockedPrefixes = ['/login', '/auth']

function isSafeReturnPath(path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//')) return false
  return !blockedPrefixes.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  )
}

/** Remember where the user was before being sent to login (FE only). */
export function rememberReturnTo(path: string): void {
  const normalized = path.trim() || '/'
  if (!isSafeReturnPath(normalized)) return
  localStorage.setItem(returnToKey, normalized)
}

/** Consume and clear the saved return path. */
export function consumeReturnTo(fallback = '/dashboard'): string {
  const raw = localStorage.getItem(returnToKey)
  localStorage.removeItem(returnToKey)
  if (raw && isSafeReturnPath(raw)) return raw
  return fallback
}

export function peekReturnTo(): string | null {
  const raw = localStorage.getItem(returnToKey)
  if (raw && isSafeReturnPath(raw)) return raw
  return null
}
