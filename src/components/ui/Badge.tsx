import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

type Tone = 'neutral' | 'brand' | 'success' | 'warn' | 'info' | 'danger'

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: Tone
}

const tones: Record<Tone, string> = {
  neutral: 'bg-canvas text-ink-muted border-border',
  brand: 'bg-brand-muted text-brand border-brand/20',
  success: 'bg-success-muted text-success border-success/20',
  warn: 'bg-warn-muted text-warn border-warn/20',
  info: 'bg-info-muted text-info border-info/20',
  danger: 'bg-danger-muted text-danger border-danger/20',
}

export function Badge({ className, tone = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        tones[tone],
        className,
      )}
      {...props}
    />
  )
}
