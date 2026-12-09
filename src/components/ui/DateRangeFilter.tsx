import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, Check, ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'
import { Button } from './Button'
import { Input } from './Input'

export type DatePreset = 'today' | 'week' | 'month' | 'custom'

export type DateRangeValue = {
  preset: DatePreset
  from?: string
  to?: string
}

const presets: Array<{ value: DatePreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom date' },
]

const PANEL_WIDTH = 288
const VIEWPORT_GAP = 8

type PanelPlacement = {
  top: number
  left: number
  openUp: boolean
}

function formatLabel(value: DateRangeValue) {
  if (value.preset !== 'custom') {
    return presets.find((item) => item.value === value.preset)?.label ?? 'Date'
  }
  if (value.from && value.to) return `${value.from} → ${value.to}`
  if (value.from) return `From ${value.from}`
  return 'Custom date'
}

function computePlacement(trigger: HTMLElement): PanelPlacement {
  const rect = trigger.getBoundingClientRect()
  const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_GAP
  const spaceAbove = rect.top - VIEWPORT_GAP
  const openUp = spaceBelow < 220 && spaceAbove > spaceBelow

  let left = rect.left
  if (left + PANEL_WIDTH > window.innerWidth - VIEWPORT_GAP) {
    left = Math.max(VIEWPORT_GAP, rect.right - PANEL_WIDTH)
  }

  return {
    top: openUp ? rect.top - VIEWPORT_GAP : rect.bottom + VIEWPORT_GAP,
    left,
    openUp,
  }
}

export type DateRangeFilterProps = {
  value: DateRangeValue
  onChange: (value: DateRangeValue) => void
  className?: string
}

export function DateRangeFilter({
  value,
  onChange,
  className,
}: DateRangeFilterProps) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [placement, setPlacement] = useState<PanelPlacement | null>(null)
  const [draftFrom, setDraftFrom] = useState(value.from ?? '')
  const [draftTo, setDraftTo] = useState(value.to ?? '')
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setDraftFrom(value.from ?? '')
    setDraftTo(value.to ?? '')
  }, [value.from, value.to])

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
  }, [open, value.preset])

  useEffect(() => {
    if (!open) return

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) {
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

  const panel =
    open && placement
      ? createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Date range"
            style={{
              position: 'fixed',
              left: placement.left,
              width: PANEL_WIDTH,
              zIndex: 90,
              ...(placement.openUp
                ? { bottom: window.innerHeight - placement.top, top: 'auto' }
                : { top: placement.top }),
            }}
            className="overflow-hidden rounded-xl border border-border bg-surface p-2 shadow-lg animate-rise"
          >
            <ul className="space-y-0.5">
              {presets.map((preset) => {
                const active = value.preset === preset.value
                return (
                  <li key={preset.value}>
                    <button
                      type="button"
                      className={cn(
                        'flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors',
                        active
                          ? 'bg-brand-muted text-brand'
                          : 'text-ink hover:bg-canvas',
                      )}
                      onClick={() => {
                        if (preset.value === 'custom') {
                          onChange({
                            preset: 'custom',
                            from: draftFrom || value.from,
                            to: draftTo || value.to,
                          })
                          return
                        }
                        onChange({ preset: preset.value })
                        setOpen(false)
                      }}
                    >
                      <span>{preset.label}</span>
                      {active ? <Check className="size-4" aria-hidden /> : null}
                    </button>
                  </li>
                )
              })}
            </ul>

            {value.preset === 'custom' ? (
              <div className="mt-2 space-y-3 border-t border-border px-2 pt-3 pb-1">
                <div>
                  <label
                    htmlFor={`${id}-from`}
                    className="mb-1.5 block text-xs font-medium text-ink-muted"
                  >
                    From
                  </label>
                  <Input
                    id={`${id}-from`}
                    type="date"
                    value={draftFrom}
                    onChange={(event) => setDraftFrom(event.target.value)}
                    className="h-10 rounded-xl"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${id}-to`}
                    className="mb-1.5 block text-xs font-medium text-ink-muted"
                  >
                    To
                  </label>
                  <Input
                    id={`${id}-to`}
                    type="date"
                    value={draftTo}
                    onChange={(event) => setDraftTo(event.target.value)}
                    className="h-10 rounded-xl"
                  />
                </div>
                <Button
                  type="button"
                  fullWidth
                  className="h-10 rounded-xl"
                  disabled={!draftFrom || !draftTo}
                  onClick={() => {
                    onChange({
                      preset: 'custom',
                      from: draftFrom,
                      to: draftTo,
                    })
                    setOpen(false)
                  }}
                >
                  Apply range
                </Button>
              </div>
            ) : null}
          </div>,
          document.body,
        )
      : null

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          'inline-flex h-10 min-w-[9.5rem] cursor-pointer items-center justify-between gap-2 rounded-full border bg-surface px-3.5 text-sm text-ink shadow-sm transition-[border-color,box-shadow,transform]',
          'hover:-translate-y-px hover:shadow-md',
          open || value.preset === 'custom'
            ? 'border-brand shadow-md'
            : 'border-border hover:border-border-strong',
        )}
      >
        <span className="inline-flex min-w-0 items-center gap-2 truncate font-medium">
          <CalendarDays className="size-4 shrink-0 text-ink-muted" aria-hidden />
          <span className="truncate">{formatLabel(value)}</span>
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-ink-muted transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </button>
      {panel}
    </div>
  )
}
