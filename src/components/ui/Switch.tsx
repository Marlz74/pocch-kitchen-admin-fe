import { useId } from 'react'
import { cn } from '../../lib/cn'

export type SwitchProps = {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label?: string
  /** Accessible name when `label` is omitted from the visual layout. */
  ariaLabel?: string
  onLabel?: string
  offLabel?: string
  disabled?: boolean
  id?: string
  className?: string
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  ariaLabel,
  onLabel = 'On',
  offLabel = 'Off',
  disabled,
  id,
  className,
}: SwitchProps) {
  const generatedId = useId()
  const switchId = id ?? generatedId
  const stateLabel = checked ? onLabel : offLabel

  return (
    <div className={cn('inline-flex items-center gap-2.5', className)}>
      {label ? (
        <span className="text-xs font-medium text-ink-muted">{label}</span>
      ) : null}
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel ?? label ?? stateLabel}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-[background-color,border-color,box-shadow] duration-150',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft',
          'disabled:cursor-not-allowed disabled:opacity-50',
          checked
            ? 'border-brand bg-brand shadow-sm'
            : 'border-border bg-canvas',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform duration-150',
            checked ? 'left-0.5 translate-x-5' : 'left-0.5 translate-x-0',
          )}
        />
      </button>
      <span
        className={cn(
          'min-w-7 text-sm font-semibold',
          checked ? 'text-brand' : 'text-ink-muted',
        )}
      >
        {stateLabel}
      </span>
    </div>
  )
}
