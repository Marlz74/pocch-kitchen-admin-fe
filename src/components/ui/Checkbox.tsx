import { useId, type InputHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

export type CheckboxProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'onChange'
> & {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label: string
  description?: string
}

export function Checkbox({
  id,
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
  className,
  ...props
}: CheckboxProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId

  return (
    <label
      htmlFor={inputId}
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface px-3.5 py-3 shadow-sm transition-[border-color,box-shadow]',
        'hover:border-border-strong',
        checked && 'border-brand/30 bg-brand-muted/40',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <input
        {...props}
        id={inputId}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onCheckedChange(event.target.checked)}
        className={cn(
          'mt-0.5 size-4 shrink-0 cursor-pointer rounded border-border text-brand',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30',
          'disabled:cursor-not-allowed',
        )}
      />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-ink">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-xs text-ink-muted">{description}</span>
        ) : null}
      </span>
    </label>
  )
}
