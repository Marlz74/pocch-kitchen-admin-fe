import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search } from 'lucide-react'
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
  /** Show a search field and filter options (or drive parent search via onSearchChange). */
  searchable?: boolean
  searchPlaceholder?: string
  /** When set, search is controlled by the parent (e.g. server-side meal search). */
  onSearchChange?: (query: string) => void
  emptyMessage?: string
}

type MenuPlacement = {
  top: number
  left: number
  width: number
  maxHeight: number
  openUp: boolean
}

const MENU_MAX = 240
const MENU_MAX_SEARCHABLE = 320
const VIEWPORT_GAP = 8

function computePlacement(trigger: HTMLElement, searchable: boolean): MenuPlacement {
  const rect = trigger.getBoundingClientRect()
  const menuCap = searchable ? MENU_MAX_SEARCHABLE : MENU_MAX
  const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_GAP
  const spaceAbove = rect.top - VIEWPORT_GAP
  const openUp = spaceBelow < Math.min(menuCap, 160) && spaceAbove > spaceBelow
  const available = openUp ? spaceAbove : spaceBelow
  const maxHeight = Math.max(160, Math.min(menuCap, available))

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
  searchable = false,
  searchPlaceholder = 'Search…',
  onSearchChange,
  emptyMessage = 'No matches',
}: SelectProps) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [placement, setPlacement] = useState<MenuPlacement | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const selected = options.find((option) => option.value === value)
  const display = selected?.label ?? placeholder ?? label

  const filtered = useMemo(() => {
    if (!searchable || onSearchChange) {
      return options
    }
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((option) => option.label.toLowerCase().includes(q))
  }, [options, query, searchable, onSearchChange])

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) {
      setPlacement(null)
      return
    }

    function update() {
      if (!buttonRef.current) return
      setPlacement(computePlacement(buttonRef.current, searchable))
    }

    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, options.length, searchable])

  useEffect(() => {
    if (!open) {
      setQuery('')
      onSearchChange?.('')
      return
    }
    if (searchable) {
      searchRef.current?.focus()
    }
  }, [open, searchable, onSearchChange])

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

  function handleQueryChange(next: string) {
    setQuery(next)
    onSearchChange?.(next)
  }

  const listMaxHeight = placement
    ? Math.max(96, placement.maxHeight - (searchable ? 56 : 0))
    : 160

  const menu =
    open && placement
      ? createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              left: placement.left,
              width: Math.max(placement.width, 180),
              maxHeight: placement.maxHeight,
              ...(placement.openUp
                ? { bottom: window.innerHeight - placement.top, top: 'auto' }
                : { top: placement.top }),
            }}
            className="z-[90] flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-lg animate-rise"
          >
            {searchable ? (
              <div className="relative shrink-0 border-b border-border p-2">
                <Search
                  className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden
                />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(event) => handleQueryChange(event.target.value)}
                  placeholder={searchPlaceholder}
                  className="h-9 w-full rounded-lg border border-border bg-canvas pl-10 pr-3 text-sm text-ink outline-none focus:border-brand/40 focus:ring-2 focus:ring-brand/20"
                  aria-label={`Search ${label.toLowerCase()}`}
                />
              </div>
            ) : null}
            <ul
              role="listbox"
              aria-label={label}
              style={{ maxHeight: listMaxHeight }}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1"
            >
              {filtered.length === 0 ? (
                <li className="px-3.5 py-2.5 text-sm text-ink-muted">{emptyMessage}</li>
              ) : (
                filtered.map((option) => {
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
                        <span className="truncate">{option.label}</span>
                        {active ? <Check className="size-4 shrink-0" aria-hidden /> : null}
                      </button>
                    </li>
                  )
                })
              )}
            </ul>
          </div>,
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
