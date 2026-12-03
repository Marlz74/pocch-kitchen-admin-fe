import type { InputHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  invalid?: boolean
  tone?: 'light' | 'dark'
}

export function Input({
  className,
  invalid,
  tone = 'light',
  ...props
}: InputProps) {
  const dark = tone === 'dark'

  return (
    <input
      className={cn(
        'h-12 w-full rounded-xl border px-3.5 text-sm transition-[border-color,box-shadow,background-color] duration-150',
        'focus-visible:outline-none focus-visible:ring-2',
        dark
          ? 'border-auth-border bg-auth-elevated text-auth-text placeholder:text-auth-muted/75 hover:border-white/25 focus-visible:border-brand focus-visible:ring-brand-soft/40'
          : 'border-border bg-surface text-ink placeholder:text-ink-faint hover:border-border-strong focus-visible:border-brand focus-visible:ring-brand-soft',
        invalid &&
          (dark
            ? 'border-danger focus-visible:ring-danger/40'
            : 'border-danger focus-visible:ring-danger/30'),
        className,
      )}
      {...props}
    />
  )
}
