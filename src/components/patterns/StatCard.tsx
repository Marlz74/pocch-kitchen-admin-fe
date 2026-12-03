import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export type StatCardProps = {
  label: string
  value: ReactNode
  hint?: string
  emphasize?: boolean
  className?: string
}

export function StatCard({
  label,
  value,
  hint,
  emphasize,
  className,
}: StatCardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border bg-surface p-4 shadow-md transition-[box-shadow,transform] duration-150',
        'hover:-translate-y-0.5 hover:shadow-lg',
        emphasize
          ? 'border-brand/25 bg-brand-muted'
          : 'border-border',
        className,
      )}
    >
      <p className="text-sm text-ink-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-ink">
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-ink-faint">{hint}</p> : null}
    </div>
  )
}
