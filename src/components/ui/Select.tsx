import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'

export type SelectOption = {
  value: string
  label: string
}

export type SelectProps = {
  id?: string
  label: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  className?: string
  placeholder?: string
  fullWidth?: boolean
}

export function Select({
  id,
  label,
  value,
  options,
  onChange,
  className,
  placeholder,
  fullWidth,
}: SelectProps) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const selected = options.find((option) => option.value === value)
  const display = selected?.label ?? placeholder ?? label

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <div ref={rootRef} className={cn('relative', fullWidth && 'w-full', className)}>
      <label htmlFor={selectId} className="sr-only">
        {label}
      </label>
      <button
        id={selectId}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          'inline-flex h-10 min-w-[8.5rem] cursor-pointer items-center justify-between gap-2 rounded-full border bg-surface px-3.5 text-sm text-ink shadow-sm transition-[border-color,box-shadow,transform]',
          'hover:-translate-y-px hover:shadow-md',
          fullWidth && 'w-full',
          open
            ? 'border-brand shadow-md'
            : 'border-border hover:border-border-strong',
        )}
      >
        <span className="truncate font-medium">{display}</span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-ink-muted transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </button>

      {open ? (
        <ul
          role="listbox"
          aria-label={label}
          className="absolute right-0 z-40 mt-2 min-w-full overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-lg animate-rise"
        >
          {options.map((option) => {
            const active = option.value === value
            return (
              <li key={option.value} role="option" aria-selected={active}>
                <button
                  type="button"
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm transition-colors',
                    active
                      ? 'bg-brand-muted text-brand'
                      : 'text-ink hover:bg-canvas',
                  )}
                  onClick={() => {
                    onChange(option.value)
                    setOpen(false)
                  }}
                >
                  <span>{option.label}</span>
                  {active ? <Check className="size-4" aria-hidden /> : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
