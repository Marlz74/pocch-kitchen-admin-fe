import { ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '../../lib/cn'

/**
 * "Show all 25" / "Show fewer" under a list that is cut short.
 * Renders nothing when everything already fits.
 */
export function ShowMore({
  total,
  limit,
  expanded,
  onToggle,
  noun = 'items',
  className,
}: {
  total: number
  limit: number
  expanded: boolean
  onToggle: () => void
  noun?: string
  className?: string
}) {
  if (total <= limit) return null

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      className={cn(
        'inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-muted',
        className,
      )}
    >
      {expanded ? (
        <>
          Show fewer <ChevronUp className="size-3.5" aria-hidden />
        </>
      ) : (
        <>
          Show all {total} {noun} <ChevronDown className="size-3.5" aria-hidden />
        </>
      )}
    </button>
  )
}
