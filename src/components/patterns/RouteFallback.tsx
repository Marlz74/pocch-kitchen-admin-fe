import { LoaderCircle } from 'lucide-react'
import { cn } from '../../lib/cn'

/** Shown for a moment while a page's code is downloading. */
export function RouteFallback({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div
      className={cn(
        'flex items-center justify-center',
        fullScreen ? 'min-h-svh bg-canvas' : 'min-h-[40vh]',
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/95 px-4 py-2 text-sm text-ink-muted shadow-md">
        <LoaderCircle className="size-4 animate-spin text-brand" aria-hidden />
        Loading…
      </div>
    </div>
  )
}
