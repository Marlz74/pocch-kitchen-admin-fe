import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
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

type MenuPlacement = {
  top: number
  left: number
  width: number
  maxHeight: number
  openUp: boolean
}

const MENU_MAX = 240
const VIEWPORT_GAP = 8

function computePlacement(trigger: HTMLElement): MenuPlacement {
  const rect = trigger.getBoundingClientRect()
  const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_GAP
  const spaceAbove = rect.top - VIEWPORT_GAP
  const openUp = spaceBelow < Math.min(MENU_MAX, 160) && spaceAbove > spaceBelow
  const available = openUp ? spaceAbove : spaceBelow
  const maxHeight = Math.max(120, Math.min(MENU_MAX, available))

  return {
    top: openUp ? rect.top - VIEWPORT_GAP : rect.bottom + VIEWPORT_GAP,
    left: rect.left,
    width: rect.width,
    maxHeight,
    openUp,
  }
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
  const [placement, setPlacement] = useState<MenuPlacement | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLUListElement>(null)

  const selected = options.find((option) => option.value === value)
  const display = selected?.label ?? placeholder ?? label

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) {
      setPlacement(null)
      return
    }

    function update() {
      if (!buttonRef.current) return
      setPlacement(computePlacement(buttonRef.current))
    }

    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, options.length])

  useEffect(() => {
    if (!open) return

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return
      }
      setOpen(false)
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
  }, [open])

  const menu =
    open && placement
      ? createPortal(
          <ul
            ref={menuRef}
            role="listbox"
            aria-label={label}
            style={{
              position: 'fixed',
              left: placement.left,
              width: Math.max(placement.width, 140),
              maxHeight: placement.maxHeight,
              ...(placement.openUp
                ? { bottom: window.innerHeight - placement.top, top: 'auto' }
                : { top: placement.top }),
            }}
            className="z-[90] overflow-y-auto overscroll-contain rounded-xl border border-border bg-surface py-1 shadow-lg animate-rise"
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
          </ul>,
          document.body,
        )
      : null

  return (
    <div ref={rootRef} className={cn('relative', fullWidth && 'w-full', className)}>
      <label htmlFor={selectId} className="sr-only">
        {label}
      </label>
      <button
        ref={buttonRef}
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
      {menu}
    </div>
  )
}
