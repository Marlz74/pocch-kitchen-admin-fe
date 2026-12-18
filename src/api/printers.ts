import { apiDelete, apiGet, apiPatch, apiPost } from './client'
import type { MenuCategoryType } from './menu'
import { mapPageMeta, type Paginated } from './pagination'

/** How the print agent talks to the printer. */
export type PrinterMode = 'driver' | 'escpos' | 'tspl'

export const PRINTER_MODE_OPTIONS: { value: PrinterMode; label: string; hint: string }[] = [
  {
    value: 'driver',
    label: 'Printer driver (any printer)',
    hint: 'Prints through the driver installed on the kitchen PC. Use for office printers, or any printer whose driver prints well.',
  },
  {
    value: 'escpos',
    label: 'Raw ESC/POS (receipt printers)',
    hint: 'For receipt printers with one long roll of paper (80 or 58 mm). The ticket comes out as one strip, then the paper is cut.',
  },
  {
    value: 'tspl',
    label: 'Label printer (TSPL)',
    hint: 'For sticker printers (Xprinter, TSC, Gprinter) in label mode, with small stickers separated by gaps. A long ticket uses several stickers, each with the order number.',
  },
]

/** Common sticker sizes, width x height in mm. */
export const LABEL_SIZE_PRESETS = [
  { value: '40x30', label: '40 × 30 mm' },
  { value: '50x30', label: '50 × 30 mm (most common)' },
  { value: '50x40', label: '50 × 40 mm' },
  { value: '51x29', label: '51 × 29 mm' },
  { value: '58x40', label: '58 × 40 mm' },
  { value: '60x40', label: '60 × 40 mm' },
  { value: '80x50', label: '80 × 50 mm' },
  { value: 'custom', label: 'Other size…' },
]

/** Default sticker when none is set. */
export const DEFAULT_LABEL = { width: 50, height: 30, gap: 2 }

export const PAPER_WIDTH_OPTIONS = [
  { value: '80', label: '80 mm roll' },
  { value: '58', label: '58 mm roll' },
  { value: '210', label: 'A4 / office paper' },
]

export type KitchenPrinter = {
  id: string
  kitchen_id: string | null
  name: string
  mode: PrinterMode
  mode_label: string
  paper_width_mm: number
  /** Label printers only: one sticker, without the gap. */
  label_width_mm: number | null
  label_height_mm: number | null
  label_gap_mm: number | null
  /** null = every category type. */
  category_types: MenuCategoryType[] | null
  copies: number
  is_active: boolean
  online: boolean
  last_seen_at: string | null
  last_error: string | null
  agent_version: string | null
  agent_host: string | null
  os_printer_name: string | null
  failed_jobs?: number
  waiting_jobs?: number
  created_at: string | null
}

export type PrintJobStatus = 'pending' | 'printing' | 'printed' | 'failed' | 'skipped'

export type KitchenPrintJob = {
  id: string
  kind: 'order' | 'test' | 'size_check'
  order_id: string | null
  order_number: string | null
  printer_id: string | null
  status: PrintJobStatus
  status_label: string
  reprint: boolean
  attempts: number
  last_error: string | null
  claimed_at: string | null
  printed_at: string | null
  created_at: string | null
}

export type PrinterPayload = {
  name?: string
  mode?: PrinterMode
  paper_width_mm?: number
  label_width_mm?: number | null
  label_height_mm?: number | null
  label_gap_mm?: number | null
  category_types?: MenuCategoryType[] | null
  copies?: number
  is_active?: boolean
}

/** Printer health for the kitchen screen. */
export type KitchenPrintStatus = {
  uses_agents: boolean
  agent_online: boolean
  failed_jobs: number
  waiting_jobs: number
  printers: {
    id: string
    name: string
    online: boolean
    last_seen_at: string | null
    last_error: string | null
    failed_jobs: number
    waiting_jobs: number
  }[]
}

export async function fetchPrinters(kitchenId: string): Promise<KitchenPrinter[]> {
  const { data } = await apiGet<KitchenPrinter[]>(`/kitchens/${kitchenId}/printers`)
  return data
}

export async function createPrinter(
  kitchenId: string,
  payload: PrinterPayload & { name: string },
): Promise<{ printer: KitchenPrinter; api_key: string }> {
  const { data } = await apiPost<{ printer: KitchenPrinter; api_key: string }>(
    `/kitchens/${kitchenId}/printers`,
    payload,
  )
  return data
}

export async function updatePrinter(id: string, payload: PrinterPayload): Promise<KitchenPrinter> {
  const { data } = await apiPatch<KitchenPrinter>(`/printers/${id}`, payload)
  return data
}

export async function removePrinter(id: string): Promise<void> {
  await apiDelete(`/printers/${id}`)
}

export async function rotatePrinterKey(id: string): Promise<string> {
  const { data } = await apiPost<{ api_key: string }>(`/printers/${id}/rotate-key`)
  return data.api_key
}

/** `size_check` (label printers only) prints a box at the label size instead of a ticket. */
export async function sendPrinterTest(id: string, kind: 'test' | 'size_check' = 'test'): Promise<void> {
  await apiPost(`/printers/${id}/test`, { kind })
}

export async function fetchPrinterJobs(
  id: string,
  params: { search?: string; status?: PrintJobStatus; page?: number; perPage?: number } = {},
): Promise<Paginated<KitchenPrintJob>> {
  const perPage = params.perPage ?? 10
  const { data, meta } = await apiGet<KitchenPrintJob[]>(`/printers/${id}/jobs`, {
    search: params.search || undefined,
    status: params.status,
    page: params.page,
    per_page: perPage,
  })
  return { items: data, meta: mapPageMeta(meta, data.length, perPage) }
}

export async function retryPrintJob(id: string): Promise<KitchenPrintJob> {
  const { data } = await apiPost<KitchenPrintJob>(`/print-jobs/${id}/retry`)
  return data
}

export async function fetchKitchenPrintStatus(kitchenId: string): Promise<KitchenPrintStatus> {
  const { data } = await apiGet<KitchenPrintStatus>('/kitchen-screen/printers', {
    kitchen_uuid: kitchenId,
  })
  return data
}

export async function sendKitchenTestPrint(kitchenId: string): Promise<number> {
  const { data } = await apiPost<{ printers: number }>('/kitchen-screen/test-print', {
    kitchen_uuid: kitchenId,
  })
  return data.printers
}

/** The server address the print agent should use (the API origin). */
export function agentServerUrl(): string {
  const api = import.meta.env.VITE_KITCHEN_API_URL ?? 'http://localhost:8001/api/v1'
  try {
    return new URL(api, window.location.origin).origin
  } catch {
    return api.replace(/\/api\/v1\/?$/, '')
  }
}

export type AgentOs = 'windows' | 'mac' | 'linux'

export type InstallSteps = {
  /** Tab label. */
  label: string
  /** The print program, served by this app from public/downloads/print-agent. */
  downloadUrl: string
  /** One plain line about opening an unsigned download on this kind of computer. */
  safetyNote: string
  /** The folder we suggest keeping it in, as people see it. */
  folder: string
  /** How to open the window the command is pasted into. */
  openApp: string
  /** The one line to paste: goes to the folder, readies the program, installs it. */
  command: string
}

/**
 * Install steps for the print program on each kind of computer. The command
 * assumes the program was moved to the suggested folder.
 */
export function installSteps(os: AgentOs, server: string, key: string): InstallSteps {
  const base = agentDownloadsBase()
  const install = `install --server ${server} --key "${key}"`
  switch (os) {
    case 'windows':
      return {
        label: 'Windows',
        downloadUrl: `${base}/windows/pocch-print-agent.exe`,
        safetyNote: 'If Windows says it protected your PC, click "More info", then "Run anyway".',
        folder: 'C:\\Program Files\\POCCH Print Agent',
        openApp:
          'Command Prompt as administrator: open the Start menu, type "cmd", right-click Command Prompt and choose "Run as administrator"',
        command: `cd /d "C:\\Program Files\\POCCH Print Agent" && pocch-print-agent.exe ${install}`,
      }
    case 'mac':
      return {
        label: 'Mac',
        downloadUrl: `${base}/macos/pocch-print-agent`,
        safetyNote: 'Works on every Mac. The command in step 4 lets your Mac open it.',
        folder: 'A folder called "POCCH Print Agent" inside Applications',
        openApp: 'Terminal: open Launchpad, type "Terminal" and open it',
        command: `cd "/Applications/POCCH Print Agent" && chmod +x pocch-print-agent && xattr -dr com.apple.quarantine pocch-print-agent; ./pocch-print-agent ${install}`,
      }
    case 'linux':
      return {
        label: 'Linux',
        downloadUrl: `${base}/linux/pocch-print-agent`,
        safetyNote: 'For 64-bit Intel or AMD computers.',
        folder: 'A folder called "pocch-print-agent" inside your Home folder',
        openApp: 'Terminal',
        command: `cd ~/pocch-print-agent && chmod +x pocch-print-agent && ./pocch-print-agent ${install} && loginctl enable-linger $USER`,
      }
  }
}

/** The folder this app serves the print agent downloads from (`make release` fills it). */
function agentDownloadsBase(): string {
  return `${import.meta.env.BASE_URL.replace(/\/+$/, '')}/downloads/print-agent`
}

export type AgentRelease = { version: string; released_at: string | null }

/** The print agent version on offer for download, or null if it can't be read. */
export async function fetchAgentRelease(): Promise<AgentRelease | null> {
  try {
    const res = await fetch(`${agentDownloadsBase()}/version.json`, { cache: 'no-cache' })
    if (!res.ok) return null
    const body = (await res.json()) as Partial<AgentRelease>
    return typeof body.version === 'string' ? { version: body.version, released_at: body.released_at ?? null } : null
  } catch {
    return null
  }
}

/** True when version `a` (like "1.1.0") is older than `b`. */
export function isOlderVersion(a: string, b: string): boolean {
  const parse = (v: string) => v.replace(/^v/, '').split('.').map((n) => Number.parseInt(n, 10) || 0)
  const [x, y] = [parse(a), parse(b)]
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0)
  }
  return false
}
