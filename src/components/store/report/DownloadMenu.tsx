import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Download } from 'lucide-react'
import type { ReportSection } from '../../../api/store'
import { Button } from '../../ui'

const SECTIONS: Array<{ id: ReportSection; label: string }> = [
  { id: 'production', label: 'What the kitchen produced' },
  { id: 'destinations', label: 'Where it went' },
  { id: 'usage', label: 'Dry stock used in cooking' },
  { id: 'store', label: 'Store balance' },
]

/** One Download button with a short menu of CSV files. */
export function DownloadMenu({ onDownload }: { onDownload: (sections: ReportSection[]) => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  async function pick(sections: ReportSection[]) {
    setOpen(false)
    setBusy(true)
    try {
      await onDownload(sections)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div ref={root} className="relative">
      <Button type="button" variant="secondary" className="h-10 rounded-full px-4" aria-haspopup="menu" aria-expanded={open} disabled={busy} onClick={() => setOpen((v) => !v)}>
        <Download className="size-4" aria-hidden />
        {busy ? 'Downloading…' : 'Download'}
        <ChevronDown className="size-4 text-ink-muted" aria-hidden />
      </Button>
      {open ? (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-64 overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-lg animate-rise">
          <button type="button" role="menuitem" className="block w-full px-4 py-2.5 text-left text-sm font-semibold text-ink hover:bg-brand-muted" onClick={() => void pick(SECTIONS.map((s) => s.id))}>
            Everything
            <span className="block text-xs font-normal text-ink-muted">4 spreadsheet files (CSV)</span>
          </button>
          <div className="my-1 border-t border-border" />
          {SECTIONS.map((section) => (
            <button key={section.id} type="button" role="menuitem" className="block w-full px-4 py-2 text-left text-sm text-ink hover:bg-brand-muted" onClick={() => void pick([section.id])}>
              {section.label}
            </button>
          ))}
          <p className="border-t border-border px-4 py-2 text-[11px] text-ink-faint">Quantities only. Voided batches are left out.</p>
        </div>
      ) : null}
    </div>
  )
}
