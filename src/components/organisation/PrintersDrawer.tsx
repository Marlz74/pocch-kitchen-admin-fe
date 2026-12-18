import { useCallback, useEffect, useRef, useState } from 'react'
import { Copy, Download, KeyRound, Plus, Printer, RotateCcw, Search, Send, SquareDashed, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { CATEGORY_TYPE_OPTIONS, type MenuCategoryType } from '../../api/menu'
import {
  DEFAULT_LABEL,
  LABEL_SIZE_PRESETS,
  PAPER_WIDTH_OPTIONS,
  PRINTER_MODE_OPTIONS,
  agentServerUrl,
  createPrinter,
  fetchAgentRelease,
  fetchPrinterJobs,
  installSteps,
  isOlderVersion,
  fetchPrinters,
  removePrinter,
  retryPrintJob,
  rotatePrinterKey,
  sendPrinterTest,
  updatePrinter,
  type AgentOs,
  type AgentRelease,
  type KitchenPrintJob,
  type PrintJobStatus,
  type KitchenPrinter,
  type PrinterMode,
} from '../../api/printers'
import { emptyPageMeta, type PageMeta } from '../../api/pagination'
import { cn } from '../../lib/cn'
import { formatDateTime } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { Badge, Button, Checkbox, Input, Select } from '../ui'
import { ConfirmDialog } from '../patterns/ConfirmDialog'
import { Drawer } from '../patterns/Drawer'
import { FormField } from '../patterns/FormField'
import { Pagination } from '../patterns/Pagination'

type PrinterForm = {
  name: string
  mode: PrinterMode
  paper: string
  /** A LABEL_SIZE_PRESETS value, or 'custom'. */
  labelPreset: string
  labelWidth: string
  labelHeight: string
  labelGap: string
  types: MenuCategoryType[]
  copies: string
}

function presetFor(width: number, height: number): string {
  const value = `${width}x${height}`
  return LABEL_SIZE_PRESETS.some((p) => p.value === value) ? value : 'custom'
}

const emptyForm = (): PrinterForm => ({
  name: '',
  mode: 'driver',
  paper: '80',
  labelPreset: presetFor(DEFAULT_LABEL.width, DEFAULT_LABEL.height),
  labelWidth: String(DEFAULT_LABEL.width),
  labelHeight: String(DEFAULT_LABEL.height),
  labelGap: String(DEFAULT_LABEL.gap),
  // The kitchen cooks food; drinks and snacks are handed over at the counter.
  types: ['food'],
  copies: '1',
})

function formFor(printer: KitchenPrinter): PrinterForm {
  const width = printer.label_width_mm ?? DEFAULT_LABEL.width
  const height = printer.label_height_mm ?? DEFAULT_LABEL.height
  return {
    name: printer.name,
    mode: printer.mode,
    paper: String(printer.paper_width_mm),
    labelPreset: presetFor(width, height),
    labelWidth: String(width),
    labelHeight: String(height),
    labelGap: String(printer.label_gap_mm ?? DEFAULT_LABEL.gap),
    types: printer.category_types ?? [],
    copies: String(printer.copies),
  }
}

/** "Label 51 × 29 mm", "80 mm" or "A4", for the printer card. */
function sizeLabel(printer: KitchenPrinter): string {
  if (printer.mode === 'tspl') {
    const w = printer.label_width_mm ?? DEFAULT_LABEL.width
    const h = printer.label_height_mm ?? DEFAULT_LABEL.height
    return `Label ${w} × ${h} mm`
  }
  return printer.paper_width_mm === 210 ? 'A4' : `${printer.paper_width_mm} mm`
}

function typesLabel(types: MenuCategoryType[] | null): string {
  if (!types || types.length === 0) return 'Everything'
  return types
    .map((t) => CATEGORY_TYPE_OPTIONS.find((o) => o.value === t)?.label ?? t)
    .join(', ')
}

export function PrintersDrawer({
  kitchen,
  onClose,
}: {
  kitchen: { id: string; name: string } | null
  onClose: () => void
}) {
  return (
    <Drawer
      open={Boolean(kitchen)}
      title={kitchen ? `Printers — ${kitchen.name}` : 'Printers'}
      description="Kitchen tickets print through the POCCH Print Agent, a small program on the computer the printer is plugged into."
      onClose={onClose}
      widthClassName="max-w-2xl"
    >
      {kitchen ? <PrintersPanel key={kitchen.id} kitchenId={kitchen.id} /> : null}
    </Drawer>
  )
}

const LOAD_ERROR_TOAST = 'printers-load-error'

function PrintersPanel({ kitchenId }: { kitchenId: string }) {
  const [printers, setPrinters] = useState<KitchenPrinter[] | null>(null)
  const [editing, setEditing] = useState<KitchenPrinter | 'new' | null>(null)
  const [form, setForm] = useState<PrinterForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [revealedKey, setRevealedKey] = useState<{ name: string; key: string } | null>(null)
  const [confirm, setConfirm] = useState<
    { printer: KitchenPrinter; action: 'remove' | 'rotate' } | null
  >(null)
  const [jobsFor, setJobsFor] = useState<string | null>(null)
  const [release, setRelease] = useState<AgentRelease | null>(null)

  useEffect(() => {
    let alive = true
    void fetchAgentRelease().then((r) => {
      if (alive) setRelease(r)
    })
    return () => {
      alive = false
    }
  }, [])

  // Warn once when loading fails; stay quiet on repeat failures until it works again.
  const loadFailed = useRef(false)

  const load = useCallback(async () => {
    try {
      const rows = await fetchPrinters(kitchenId)
      setPrinters(rows)
      if (loadFailed.current) {
        loadFailed.current = false
        toast.dismiss(LOAD_ERROR_TOAST)
      }
    } catch (error) {
      setPrinters((prev) => prev ?? [])
      if (!loadFailed.current) {
        loadFailed.current = true
        toast.error('Could not load printers', {
          id: LOAD_ERROR_TOAST,
          description: errorMessage(error, 'Try again.'),
        })
      }
    }
  }, [kitchenId])

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    // Keep online / offline fresh while the panel is open and on screen.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 15_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  function openNew() {
    setForm(emptyForm())
    setEditing('new')
  }

  function openEdit(printer: KitchenPrinter) {
    setForm(formFor(printer))
    setEditing(printer)
  }

  async function save() {
    if (saving || !editing) return
    const name = form.name.trim()
    if (name.length < 2) {
      toast.error('Give the printer a name', { description: 'For example "Kitchen bucket" or "Bar".' })
      return
    }
    const isLabel = form.mode === 'tspl'
    const labelWidth = Math.round(Number(form.labelWidth))
    const labelHeight = Math.round(Number(form.labelHeight))
    const labelGap = Number(form.labelGap)
    if (
      isLabel &&
      (!(labelWidth >= 20 && labelWidth <= 120) ||
        !(labelHeight >= 15 && labelHeight <= 300) ||
        !(labelGap >= 0 && labelGap <= 10))
    ) {
      toast.error('Check the label size', { description: 'Width 20–120 mm, height 15–300 mm, gap 0–10 mm.' })
      return
    }
    const label = isLabel
      ? { label_width_mm: labelWidth, label_height_mm: labelHeight, label_gap_mm: labelGap }
      : {}
    const payload = {
      name,
      mode: form.mode,
      paper_width_mm: Number(form.paper),
      ...label,
      category_types: form.types.length === 0 ? null : form.types,
      copies: Number(form.copies),
    }
    setSaving(true)
    try {
      if (editing === 'new') {
        const { printer, api_key } = await createPrinter(kitchenId, payload)
        setRevealedKey({ name: printer.name, key: api_key })
        toast.success('Printer added')
      } else {
        await updatePrinter(editing.id, payload)
        toast.success('Printer updated', { description: 'The printer uses the new settings within 5 minutes.' })
      }
      setEditing(null)
      await load()
    } catch (error) {
      toast.error('Could not save the printer', { description: errorMessage(error, 'Try again.') })
    } finally {
      setSaving(false)
    }
  }

  async function applyConfirm() {
    if (!confirm || saving) return
    setSaving(true)
    try {
      if (confirm.action === 'remove') {
        await removePrinter(confirm.printer.id)
        toast.success('Printer removed')
      } else {
        const key = await rotatePrinterKey(confirm.printer.id)
        setRevealedKey({ name: confirm.printer.name, key })
        toast.success('New key created')
      }
      setConfirm(null)
      await load()
    } catch (error) {
      toast.error('That did not work', { description: errorMessage(error, 'Try again.') })
    } finally {
      setSaving(false)
    }
  }

  async function test(printer: KitchenPrinter, kind: 'test' | 'size_check' = 'test') {
    try {
      await sendPrinterTest(printer.id, kind)
      toast.success(kind === 'size_check' ? 'Label size check sent' : 'Test ticket sent', {
        description: !printer.online
          ? `${printer.name} is offline. It will print when that computer is back on.`
          : kind === 'size_check'
            ? 'A box should print just inside the edges of one sticker. If it runs off or a second sticker comes out blank, the size is wrong.'
            : `It should print on ${printer.name} in a few seconds.`,
      })
      await load()
    } catch (error) {
      toast.error('Could not send a test ticket', { description: errorMessage(error, 'Try again.') })
    }
  }

  if (printers === null) {
    return <p className="text-sm text-ink-muted">Loading printers…</p>
  }

  return (
    <div className="space-y-5">
      {revealedKey ? (
        <KeyReveal
          name={revealedKey.name}
          apiKey={revealedKey.key}
          release={release}
          onDone={() => setRevealedKey(null)}
        />
      ) : null}

      {editing ? (
        <PrinterFormCard
          form={form}
          isNew={editing === 'new'}
          saving={saving}
          onChange={setForm}
          onCancel={() => setEditing(null)}
          onSave={() => void save()}
        />
      ) : (
        <Button type="button" className="h-10 rounded-full px-4" onClick={openNew}>
          <Plus className="size-4" aria-hidden />
          Add printer
        </Button>
      )}

      {printers.length === 0 && !editing ? (
        <div className="rounded-2xl border border-dashed border-border p-5 text-sm text-ink-muted">
          No printers yet. Until you add one, the Kitchen screen prints from the browser.
        </div>
      ) : null}

      <ul className="space-y-3">
        {printers.map((printer) => (
          <li key={printer.id} className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Printer className="size-4 text-ink-muted" aria-hidden />
                  <p className="font-semibold text-ink">{printer.name}</p>
                  <Badge tone={!printer.is_active ? 'neutral' : printer.online ? 'success' : 'danger'}>
                    {!printer.is_active ? 'Switched off' : printer.online ? 'Online' : 'Offline'}
                  </Badge>
                  {printer.failed_jobs ? (
                    <Badge tone="danger">{printer.failed_jobs} failed</Badge>
                  ) : null}
                  {printer.waiting_jobs ? (
                    <Badge tone="warn">{printer.waiting_jobs} waiting</Badge>
                  ) : null}
                  {release && printer.agent_version && isOlderVersion(printer.agent_version, release.version) ? (
                    <Badge tone="warn">Update available: {release.version}</Badge>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-ink-muted">
                  {printer.mode_label} · {sizeLabel(printer)} ·{' '}
                  {typesLabel(printer.category_types)}
                  {printer.copies > 1 ? ` · ${printer.copies} copies` : ''}
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {printer.last_seen_at
                    ? `On ${printer.agent_host ?? 'the kitchen computer'} → ${printer.os_printer_name ?? 'its default printer'} · last seen ${formatDateTime(printer.last_seen_at)}${printer.agent_version ? ` · version ${printer.agent_version}` : ''}`
                    : 'Not set up yet. Follow the setup steps on the computer the printer is plugged into.'}
                </p>
                {printer.last_error ? (
                  <p className="mt-2 rounded-lg bg-danger-muted px-2.5 py-1.5 text-xs text-danger">
                    {printer.last_error}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" className="h-9 rounded-xl px-3" onClick={() => void test(printer)}>
                  <Send className="size-4" aria-hidden />
                  Test
                </Button>
                {printer.mode === 'tspl' ? (
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-9 rounded-xl px-3"
                    title="Print a box at the label size, to check it fits one sticker"
                    onClick={() => void test(printer, 'size_check')}
                  >
                    <SquareDashed className="size-4" aria-hidden />
                    Label size check
                  </Button>
                ) : null}
                <Button type="button" variant="secondary" className="h-9 rounded-xl px-3" onClick={() => openEdit(printer)}>
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="h-9 rounded-xl px-3"
                  onClick={() => setJobsFor(jobsFor === printer.id ? null : printer.id)}
                >
                  Tickets
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="h-9 rounded-xl px-3"
                  title="Make a new key (the old one stops working)"
                  onClick={() => setConfirm({ printer, action: 'rotate' })}
                >
                  <KeyRound className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="h-9 rounded-xl border-danger/30 bg-danger-muted px-3 text-danger"
                  title="Remove printer"
                  onClick={() => setConfirm({ printer, action: 'remove' })}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
            </div>
            {jobsFor === printer.id ? <PrinterJobs printerId={printer.id} onChanged={() => void load()} /> : null}
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={
          confirm?.action === 'remove'
            ? `Remove ${confirm.printer.name}?`
            : `New key for ${confirm?.printer.name ?? 'printer'}?`
        }
        description={
          confirm?.action === 'remove'
            ? 'Its key stops working and tickets waiting for it are skipped. If it was the last printer, the Kitchen screen prints from the browser again.'
            : 'The old key stops working at once. You will get new setup steps to run again on the kitchen computer.'
        }
        confirmLabel={saving ? 'Working…' : confirm?.action === 'remove' ? 'Remove' : 'Make new key'}
        tone="danger"
        busy={saving}
        onCancel={() => {
          if (!saving) setConfirm(null)
        }}
        onConfirm={() => void applyConfirm()}
      />
    </div>
  )
}

function PrinterFormCard({
  form,
  isNew,
  saving,
  onChange,
  onCancel,
  onSave,
}: {
  form: PrinterForm
  isNew: boolean
  saving: boolean
  onChange: (next: PrinterForm) => void
  onCancel: () => void
  onSave: () => void
}) {
  const modeHint = PRINTER_MODE_OPTIONS.find((o) => o.value === form.mode)?.hint

  function toggleType(type: MenuCategoryType, on: boolean) {
    const next = on ? [...form.types, type] : form.types.filter((t) => t !== type)
    onChange({ ...form, types: next })
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-canvas p-4">
      <p className="font-semibold text-ink">{isNew ? 'Add printer' : 'Edit printer'}</p>
      <FormField label="Name" htmlFor="printer-name" required hint="What staff call it, e.g. Kitchen bucket or Bar.">
        <Input
          id="printer-name"
          value={form.name}
          onChange={(e) => onChange({ ...form, name: e.target.value })}
          placeholder="Kitchen bucket"
          className="h-10 rounded-xl"
          autoFocus
        />
      </FormField>
      <div>
        <Select
          label="How it prints"
          value={form.mode}
          options={PRINTER_MODE_OPTIONS.map(({ value, label }) => ({ value, label }))}
          onChange={(mode) => onChange({ ...form, mode: mode as PrinterMode })}
          fullWidth
        />
        {modeHint ? <p className="mt-1.5 text-xs text-ink-muted">{modeHint}</p> : null}
        <p className="mt-1 text-xs text-ink-muted">
          Not sure? Print the printer&apos;s self-test page. If it mentions SIZE, GAP or TSPL, choose Label printer.
        </p>
      </div>
      {form.mode === 'tspl' ? <LabelSizeFields form={form} onChange={onChange} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        {form.mode !== 'tspl' ? (
          <Select
            label="Paper"
            value={form.paper}
            options={PAPER_WIDTH_OPTIONS}
            onChange={(paper) => onChange({ ...form, paper })}
            fullWidth
          />
        ) : null}
        <Select
          label="Copies per order"
          value={form.copies}
          options={[
            { value: '1', label: '1 copy' },
            { value: '2', label: '2 copies' },
            { value: '3', label: '3 copies' },
          ]}
          onChange={(copies) => onChange({ ...form, copies })}
          fullWidth
        />
      </div>
      <div>
        <p className="text-sm font-medium text-ink">Prints</p>
        <p className="text-xs text-ink-muted">
          The kitchen prints food. Tick Drink or Snack only for a bar printer.
          Leave all unticked to print everything.
        </p>
        <div className="mt-2 flex flex-wrap gap-4">
          {CATEGORY_TYPE_OPTIONS.map((option) => (
            <Checkbox
              key={option.value}
              label={option.label}
              checked={form.types.includes(option.value)}
              onCheckedChange={(on) => toggleType(option.value, on)}
            />
          ))}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" className="h-10 rounded-xl px-4" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="button" className="h-10 rounded-xl px-4" onClick={onSave} disabled={saving}>
          {saving ? 'Saving…' : isNew ? 'Add printer' : 'Save'}
        </Button>
      </div>
    </div>
  )
}

function LabelSizeFields({
  form,
  onChange,
}: {
  form: PrinterForm
  onChange: (next: PrinterForm) => void
}) {
  function pick(preset: string) {
    if (preset === 'custom') {
      onChange({ ...form, labelPreset: preset })
      return
    }
    const [width, height] = preset.split('x')
    onChange({ ...form, labelPreset: preset, labelWidth: width, labelHeight: height })
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface p-3">
      <Select
        label="Label size"
        value={form.labelPreset}
        options={LABEL_SIZE_PRESETS}
        onChange={pick}
        fullWidth
      />
      {form.labelPreset === 'custom' ? (
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Width (mm)" htmlFor="label-width" hint="Across, side to side.">
            <Input
              id="label-width"
              type="number"
              inputMode="numeric"
              min={20}
              max={120}
              value={form.labelWidth}
              onChange={(e) => onChange({ ...form, labelWidth: e.target.value })}
              className="h-10 rounded-xl"
            />
          </FormField>
          <FormField label="Height (mm)" htmlFor="label-height" hint="Top to bottom, as it comes out.">
            <Input
              id="label-height"
              type="number"
              inputMode="numeric"
              min={15}
              max={300}
              value={form.labelHeight}
              onChange={(e) => onChange({ ...form, labelHeight: e.target.value })}
              className="h-10 rounded-xl"
            />
          </FormField>
        </div>
      ) : null}
      <FormField label="Gap (mm)" htmlFor="label-gap" hint="The blank space between two stickers. Almost always 2.">
        <Input
          id="label-gap"
          type="number"
          inputMode="decimal"
          min={0}
          max={10}
          step={0.5}
          value={form.labelGap}
          onChange={(e) => onChange({ ...form, labelGap: e.target.value })}
          className="h-10 rounded-xl"
        />
      </FormField>
      <p className="text-xs text-ink-muted">
        Size of one sticker, not counting the gap. The printer&apos;s self-test page shows it as SIZE, e.g.
        &quot;SIZE: 51 mm, 29 mm&quot;. Not sure? Pick 50 × 30, save, then use Label size check.
      </p>
    </div>
  )
}

const OS_TABS: AgentOs[] = ['windows', 'mac', 'linux']

function KeyReveal({
  name,
  apiKey,
  release,
  onDone,
}: {
  name: string
  apiKey: string
  release: AgentRelease | null
  onDone: () => void
}) {
  const [os, setOs] = useState<AgentOs>('windows')
  const steps = installSteps(os, agentServerUrl(), apiKey)

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`${what} copied`)
    } catch {
      toast.error('Could not copy', { description: 'Select the text and copy it by hand.' })
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-success/30 bg-success-muted p-4">
      <div>
        <p className="font-semibold text-ink">Set up {name}</p>
        <p className="mt-1 text-sm text-ink-muted">
          Do this on the computer the printer is plugged into. The command below is shown only once,
          so finish these steps before you click Done.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Computer type"
        className="inline-flex flex-wrap rounded-full border border-border bg-surface p-1 shadow-sm"
      >
        {OS_TABS.map((id) => {
          const active = os === id
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setOs(id)}
              className={cn(
                'cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold transition',
                active ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink',
              )}
            >
              {installSteps(id, '', '').label}
            </button>
          )
        })}
      </div>

      <ol className="space-y-3 text-sm text-ink" role="tabpanel">
        <li>
          <p className="font-medium">1. Download the POCCH Print Agent for {steps.label}.</p>
          <a
            href={steps.downloadUrl}
            download
            className="mt-1.5 inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-semibold text-ink shadow-sm hover:bg-canvas"
          >
            <Download className="size-4" aria-hidden />
            Download for {steps.label}
          </a>
          <p className="mt-1 text-xs text-ink-muted">
            {release ? `Version ${release.version}. ` : ''}
            {steps.safetyNote}
          </p>
        </li>
        <li>
          <p className="font-medium">2. Move it to a folder.</p>
          <p className="mt-0.5 text-ink-muted">
            We recommend: <span className="font-medium text-ink">{steps.folder}</span>
          </p>
        </li>
        <li>
          <p className="font-medium">3. Open {steps.openApp}.</p>
        </li>
        <li>
          <p className="font-medium">4. Copy this command, paste it in, and press Enter.</p>
          <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap break-all rounded-xl bg-surface p-3 font-mono text-xs text-ink">
            {steps.command}
          </pre>
          <Button
            type="button"
            className="mt-2 h-9 rounded-xl px-3"
            onClick={() => void copy(steps.command, 'Command')}
          >
            <Copy className="size-4" aria-hidden />
            Copy command
          </Button>
        </li>
      </ol>

      <p className="text-sm text-ink-muted">
        When it says <span className="font-medium text-ink">Installed</span>, you're done. Tickets will print on
        this computer's default printer. Click <span className="font-medium text-ink">Test</span> on the printer
        below to check.
      </p>
      <p className="text-xs text-ink-muted">
        Using a different printer from the computer's default? Ask your administrator to set it up.
      </p>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" className="h-9 rounded-xl px-3" onClick={() => void copy(apiKey, 'Key')}>
          <Copy className="size-4" aria-hidden />
          Copy key only
        </Button>
        <Button type="button" variant="secondary" className="h-9 rounded-xl px-3" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  )
}

const JOB_STATUS_FILTERS: { value: string; label: string }[] = [
  { value: '', label: 'All tickets' },
  { value: 'failed', label: 'Failed' },
  { value: 'pending', label: 'Waiting' },
  { value: 'printed', label: 'Printed' },
  { value: 'skipped', label: 'Skipped' },
]

const JOBS_PER_PAGE = 10

function PrinterJobs({ printerId, onChanged }: { printerId: string; onChanged: () => void }) {
  const [jobs, setJobs] = useState<KitchenPrintJob[] | null>(null)
  const [meta, setMeta] = useState<PageMeta>(() => emptyPageMeta(JOBS_PER_PAGE))
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')

  // Search after typing stops, from the first page.
  useEffect(() => {
    const id = window.setTimeout(() => {
      setSearch(query.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(id)
  }, [query])

  const load = useCallback(async () => {
    try {
      const result = await fetchPrinterJobs(printerId, {
        search,
        status: (status || undefined) as PrintJobStatus | undefined,
        page,
        perPage: JOBS_PER_PAGE,
      })
      setJobs(result.items)
      setMeta(result.meta)
    } catch (error) {
      setJobs([])
      toast.error('Could not load tickets', { description: errorMessage(error, 'Try again.') })
    }
  }, [printerId, search, status, page])

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(first)
  }, [load])

  async function retry(job: KitchenPrintJob) {
    try {
      await retryPrintJob(job.id)
      toast.success('Ticket sent to print again')
      await load()
      onChanged()
    } catch (error) {
      toast.error('Could not print it again', { description: errorMessage(error, 'Try again.') })
    }
  }

  const tone = (s: KitchenPrintJob['status']) =>
    s === 'printed' ? 'success' : s === 'failed' ? 'danger' : s === 'skipped' ? 'neutral' : 'warn'
  const filtered = search !== '' || status !== ''

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-border">
      <div className="flex flex-wrap items-end gap-2 border-b border-border bg-canvas p-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order number"
            aria-label="Search order number"
            className="h-9 rounded-lg pl-8 text-sm"
          />
        </div>
        <Select
          value={status}
          options={JOB_STATUS_FILTERS}
          onChange={(value) => {
            setStatus(value)
            setPage(1)
          }}
          label="Show"
        />
      </div>

      {jobs === null ? (
        <p className="p-3 text-xs text-ink-muted">Loading tickets…</p>
      ) : jobs.length === 0 ? (
        <p className="p-3 text-xs text-ink-muted">{filtered ? 'No tickets match.' : 'No tickets yet.'}</p>
      ) : (
        <table className="w-full text-left text-xs">
          <thead className="bg-canvas text-ink-muted">
            <tr>
              <th className="px-3 py-2 font-medium">Ticket</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Time</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <tr key={job.id} className="border-t border-border align-top">
                <td className="px-3 py-2 font-medium text-ink">
                  {job.kind === 'test'
                    ? 'Test ticket'
                    : job.kind === 'size_check'
                      ? 'Label size check'
                      : `#${job.order_number ?? '—'}`}
                  {job.reprint ? <span className="ml-1 text-ink-muted">(reprint)</span> : null}
                </td>
                <td className="px-3 py-2">
                  <Badge tone={tone(job.status)}>{job.status_label}</Badge>
                  {job.last_error && job.status !== 'printed' ? (
                    <p className="mt-1 max-w-xs text-danger">{job.last_error}</p>
                  ) : null}
                </td>
                <td className="px-3 py-2 text-ink-muted">
                  {job.printed_at
                    ? formatDateTime(job.printed_at)
                    : job.created_at
                      ? formatDateTime(job.created_at)
                      : '—'}
                </td>
                <td className="px-3 py-2 text-right">
                  {job.status === 'failed' || job.status === 'skipped' ? (
                    <Button type="button" variant="secondary" className="h-8 rounded-lg px-2.5" onClick={() => void retry(job)}>
                      <RotateCcw className="size-3.5" aria-hidden />
                      Print again
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {meta.total > JOBS_PER_PAGE ? (
        <Pagination
          page={meta.currentPage}
          pageSize={meta.perPage}
          total={meta.total}
          onPageChange={setPage}
          className="px-3 py-2"
        />
      ) : null}
    </div>
  )
}
