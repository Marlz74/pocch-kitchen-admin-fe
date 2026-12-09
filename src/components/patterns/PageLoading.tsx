import type { ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { cn } from '../../lib/cn'

export type PageLoadingProps = {
  /** Spoken / visible status text, e.g. "Loading menu…" */
  label: string
  /** Page-shaped skeleton content (optional for chip-only loaders) */
  children?: ReactNode
  className?: string
  /** Position of the floating status chip */
  chipClassName?: string
}

/**
 * Skeleton layout + floating status chip.
 * Keep PageHeader outside this wrapper so the page title stays stable.
 */
export function PageLoading({
  label,
  children,
  className,
  chipClassName = 'top-24',
}: PageLoadingProps) {
  return (
    <div
      className={cn('relative', className)}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
    >
      {children}
      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 flex justify-center',
          chipClassName,
        )}
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/95 px-4 py-2 text-sm text-ink-muted shadow-md backdrop-blur">
          <LoaderCircle className="size-4 animate-spin text-brand" aria-hidden />
          {label}
        </div>
      </div>
    </div>
  )
}
