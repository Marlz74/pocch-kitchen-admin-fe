import { ApiError } from '../api/client'

/** Human message for a failed request or thrown error, with a fallback. */
export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}
