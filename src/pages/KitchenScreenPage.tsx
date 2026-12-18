import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from 'react'
import { Link } from 'react-router-dom'
import {
  Bell,
  BellOff,
  BellRing,
  ChefHat,
  LogOut,
  Maximize,
  Printer,
  PrinterCheck,
  TriangleAlert,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { logoutKitchenSession } from '../api/client'
import {
  claimKitchenTicket,
  fetchKitchenOrders,
  kitchenView,
  updateOrderStatus,
  type Order,
} from '../api/orders'
import { fetchAllPages } from '../api/pagination'
import {
  fetchKitchenPrintStatus,
  sendKitchenTestPrint,
  type KitchenPrintStatus,
} from '../api/printers'
import { ConfirmDialog } from '../components/patterns/ConfirmDialog'
import { Badge, Button } from '../components/ui'
import { useMe } from '../context/Me'
import { useWorkspaceScope } from '../context/WorkspaceScope'
import { cn } from '../lib/cn'
import { errorMessage } from '../lib/errors'
import { startKitchenAlert, stopKitchenAlert, unlockKitchenAlert } from '../lib/kitchenAlert'
import {
  desktopAlertState,
  enableDesktopAlerts,
  showOrderNotification,
  type DesktopAlertState,
} from '../lib/kitchenNotify'
import { printKitchenTicket, printTestTicket } from '../lib/kitchenTicket'
import { useKitchenOrdersChannel } from '../realtime/useKitchenOrdersChannel'

/** Safety-net refresh: slower when live updates are flowing. */
const POLL_MS = 30_000
const LIVE_POLL_MS = 60_000
const WARN_BEFORE_MS = 5 * 60_000
const PAGE_TITLE = 'Kitchen screen'

const COOKING = new Set(['preparing', 'pending'])

function currentTime() {
  return Date.now()
}

/** Put an order on the board, or take it off once it has left the kitchen. */
function applyOrder(board: Record<string, Order>, order: Order) {
  if (COOKING.has(order.status) || order.status === 'ready') {
    board[order.id] = order
  } else {
    delete board[order.id]
  }
  return board
}

function isHidden() {
  return document.visibilityState === 'hidden'
}

function formatClock(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-NG', { hour: '2-digit', minute: '2-digit' }).format(date)
}

function timeLeft(readyBy: string | null | undefined, now: number) {
  if (!readyBy) return null
  const ms = new Date(readyBy).getTime() - now
  if (Number.isNaN(ms)) return null
  const minutes = Math.round(Math.abs(ms) / 60_000)
  if (ms < 0) return { tone: 'late' as const, text: `${minutes} min late` }
  if (ms <= WARN_BEFORE_MS) return { tone: 'soon' as const, text: `${minutes} min left` }
  return { tone: 'ok' as const, text: `${minutes} min left` }
}

function byReadyBy(a: Order, b: Order) {
  const at = a.ready_by ? new Date(a.ready_by).getTime() : Number.MAX_SAFE_INTEGER
  const bt = b.ready_by ? new Date(b.ready_by).getTime() : Number.MAX_SAFE_INTEGER
  return at - bt
}

function whoFor(order: Order) {
  return order.staff_name || order.customer_name || 'Walk-in'
}

/** What the printer pill and banner say. */
function printerHealth(status: KitchenPrintStatus | null) {
  if (!status?.uses_agents) return null
  const online = status.printers.filter((p) => p.online)
  const problem = status.printers.find((p) => p.last_error)?.last_error ?? null
  if (online.length === 0) {
    return {
      tone: 'danger' as const,
      label: 'Printer offline',
      detail:
        'The kitchen printer is offline. Tickets are waiting and print as soon as it is back. Check the printer is on and the kitchen PC is running.',
    }
  }
  if (status.failed_jobs > 0 || problem) {
    return {
      tone: 'warn' as const,
      label: status.failed_jobs > 0 ? `Printer: ${status.failed_jobs} failed` : 'Printer needs attention',
      detail: [
        problem,
        status.failed_jobs > 0
          ? `${status.failed_jobs} ticket${status.failed_jobs === 1 ? '' : 's'} did not print. Use Reprint on the card, or retry in Organisation → Printers.`
          : null,
      ]
        .filter(Boolean)
        .join(' '),
    }
  }
  return {
    tone: 'success' as const,
    label: `Printer online · ${online.map((p) => p.name).join(', ')}`,
    detail: null,
  }
}

/**
 * Full-screen kitchen station.
 *
 * When the counter confirms payment (order moves to Preparing) this screen
 * sounds an alert and pops a desktop notification, even if the window is
 * minimised. The paper ticket comes from the kitchen's print agent; a
 * kitchen without one prints from this browser instead (see
 * docs/kitchen-print-agent.md). Kitchen staff confirm Ready; the counter is
 * notified.
 */
export function KitchenScreenPage() {
  const { kitchenUuid, kitchenLabel } = useWorkspaceScope()
  const { hasPermission } = useMe()
  const [orders, setOrders] = useState<Record<string, Order>>({})
  const [loadError, setLoadError] = useState<string | null>(null)
  const [now, setNow] = useState(currentTime)
  const [alerting, setAlerting] = useState(false)
  const [unseen, setUnseen] = useState(0)
  const [freshIds, setFreshIds] = useState<Set<string>>(() => new Set())
  const [lastPrinted, setLastPrinted] = useState<{ number: string; at: number } | null>(null)
  const [printedHidden, setPrintedHidden] = useState<Order[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [confirmReady, setConfirmReady] = useState<Order | null>(null)
  const [soundOn, setSoundOn] = useState(false)
  const [desktopAlerts, setDesktopAlerts] = useState<DesktopAlertState>(desktopAlertState)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const [printStatus, setPrintStatus] = useState<KitchenPrintStatus | null>(null)

  const printQueue = useRef<Promise<void>>(Promise.resolve())
  const inFlight = useRef<Set<string>>(new Set())
  // Board loads: a newer load wins, and changes that arrive while a load is
  // running are re-applied on top of its (older) answer.
  const loadGen = useRef(0)
  const loadingKitchen = useRef<string | null>(null)
  const changedDuringLoad = useRef<Map<string, Order>>(new Map())

  const upsert = useCallback((order: Order) => {
    if (loadingKitchen.current) changedDuringLoad.current.set(order.id, order)
    setOrders((current) => applyOrder({ ...current }, order))
  }, [])

  const stopAlert = useCallback(() => {
    stopKitchenAlert()
    setAlerting(false)
    setUnseen(0)
    setFreshIds(new Set())
  }, [])

  // Scheduled on the audio clock, so it repeats on time even when hidden.
  const startAlert = useCallback(() => {
    startKitchenAlert()
    setAlerting(true)
  }, [])

  /**
   * Announce a new order, and print it here when the kitchen has no print
   * agent. The server answers once per order, so two screens never both
   * alert or print. Runs one at a time so tickets come out in order.
   */
  const claimAndPrint = useCallback(
    (order: Order) => {
      if (inFlight.current.has(order.id)) return
      inFlight.current.add(order.id)
      printQueue.current = printQueue.current.then(async () => {
        try {
          const result = await claimKitchenTicket(order.id)
          upsert(result.order)
          if (!result.alert && !result.print) return

          // Alert first: sound and pop-up must not wait for the printer.
          startAlert()
          showOrderNotification(result.order)
          setFreshIds((current) => new Set(current).add(result.order.id))
          setUnseen((count) => count + 1)
          toast.success(`New order ${result.order.order_number}`)

          // With a print agent the ticket is already on its way to the printer.
          if (!result.print) return

          const hiddenWhenPrinted = isHidden()
          await printKitchenTicket(result.order)
          setLastPrinted({ number: result.order.order_number, at: currentTime() })
          if (hiddenWhenPrinted) {
            setPrintedHidden((current) => [...current, result.order])
          }
        } catch (error) {
          toast.error(`Could not print ${order.order_number}`, {
            description: errorMessage(error, 'Use Reprint on the card.'),
          })
        } finally {
          inFlight.current.delete(order.id)
        }
      })
    },
    [startAlert, upsert],
  )

  const loadBoard = useCallback(async () => {
    if (!kitchenUuid) return
    // One load at a time per kitchen: skip this poll if one is still running.
    if (loadingKitchen.current === kitchenUuid) return
    const gen = ++loadGen.current
    loadingKitchen.current = kitchenUuid
    changedDuringLoad.current = new Map()
    const all = (params: { status?: 'pending' | 'preparing' | 'ready'; unprinted?: boolean }) =>
      fetchAllPages((page) =>
        fetchKitchenOrders({ kitchen_uuid: kitchenUuid, ...params, page, perPage: 100 }),
      )
    try {
      const [preparing, pending, ready, unprinted, printers] = await Promise.all([
        all({ status: 'preparing' }),
        all({ status: 'pending' }),
        all({ status: 'ready' }),
        all({ unprinted: true }),
        // Printer health is extra: the board still works if this fails.
        fetchKitchenPrintStatus(kitchenUuid).catch(() => null),
      ])
      // A newer load (e.g. another kitchen) has taken over.
      if (gen !== loadGen.current) return
      if (printers) setPrintStatus(printers)
      const next: Record<string, Order> = {}
      for (const order of [...preparing, ...pending, ...ready]) {
        next[order.id] = order
      }
      // Live updates that landed while we were loading are newer than this answer.
      for (const order of changedDuringLoad.current.values()) applyOrder(next, order)
      setOrders(next)
      setLoadError(null)
      // Catch up on anything confirmed while this screen was closed or offline.
      for (const order of unprinted) claimAndPrint(order)
    } catch (error) {
      if (gen !== loadGen.current) return
      setLoadError(errorMessage(error, 'Could not load the kitchen queue.'))
    } finally {
      if (gen === loadGen.current) {
        loadingKitchen.current = null
        changedDuringLoad.current = new Map()
      }
    }
  }, [kitchenUuid, claimAndPrint])

  const { live } = useKitchenOrdersChannel({
    kitchenUuid: kitchenUuid ?? '',
    enabled: Boolean(kitchenUuid),
    onEvent: (event) => {
      // Drinks and snacks are handed over at the counter: the kitchen
      // never sees an order without food, and sees only the food lines.
      const order = kitchenView(event.order)
      if (!order) return
      upsert(order)
      if (COOKING.has(order.status) && !order.kitchen_printed_at) {
        claimAndPrint(order)
      }
    },
  })

  // Load as soon as the kitchen is known, again whenever the live connection
  // comes back, and on a timer as a safety net (every minute while live
  // updates flow, every 30 seconds without them). Hidden screens skip the
  // timer and catch up as soon as they are shown again.
  useEffect(() => {
    if (!kitchenUuid) return
    const first = window.setTimeout(() => void loadBoard(), 0)
    const poll = window.setInterval(() => {
      if (!isHidden()) void loadBoard()
    }, live ? LIVE_POLL_MS : POLL_MS)
    const onVisible = () => {
      if (!isHidden()) void loadBoard()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [kitchenUuid, live, loadBoard])

  // Sound: works at once with the kiosk autoplay flag; otherwise the first
  // tap or key press anywhere turns it on.
  useEffect(() => {
    let active = true
    const unlock = () => {
      void unlockKitchenAlert().then((on) => {
        if (active) setSoundOn(on)
      })
    }
    unlock()
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      active = false
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  // Coming back to the window counts as having seen the new orders.
  useEffect(() => {
    const onVisible = () => {
      if (!isHidden()) setUnseen(0)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  // The window title shows new orders, so they're visible in the taskbar.
  useEffect(() => {
    if (unseen < 1) {
      document.title = PAGE_TITLE
      return
    }
    const flash = `(${unseen}) New order${unseen === 1 ? '' : 's'}`
    let on = true
    document.title = flash
    const timer = window.setInterval(() => {
      on = !on
      document.title = on ? flash : PAGE_TITLE
    }, 1000)
    return () => {
      window.clearInterval(timer)
      document.title = PAGE_TITLE
    }
  }, [unseen])

  useEffect(() => {
    const tick = window.setInterval(() => setNow(currentTime()), 15_000)
    return () => window.clearInterval(tick)
  }, [])

  useEffect(() => stopAlert, [stopAlert])

  const cooking = useMemo(
    () => Object.values(orders).filter((o) => COOKING.has(o.status)).sort(byReadyBy),
    [orders],
  )
  const ready = useMemo(
    () => Object.values(orders).filter((o) => o.status === 'ready').sort(byReadyBy),
    [orders],
  )

  async function onReady(order: Order) {
    setBusyId(order.id)
    try {
      const updated = await updateOrderStatus(order.id, 'ready')
      upsert(updated)
      setConfirmReady(null)
      toast.success(`${order.order_number} is ready. The counter has been told.`)
    } catch (error) {
      toast.error('Could not mark ready', { description: errorMessage(error, 'Try again.') })
    } finally {
      setBusyId(null)
    }
  }

  async function onReprint(order: Order) {
    setBusyId(order.id)
    try {
      const result = await claimKitchenTicket(order.id, true)
      upsert(result.order)
      setPrintedHidden((current) => current.filter((o) => o.id !== order.id))
      if (!result.print) {
        toast.success(`${order.order_number} sent to the kitchen printer`)
        return
      }
      await printKitchenTicket(result.order, { reprint: true })
      setLastPrinted({ number: result.order.order_number, at: currentTime() })
    } catch (error) {
      toast.error('Could not reprint', { description: errorMessage(error, 'Try again.') })
    } finally {
      setBusyId(null)
    }
  }

  async function onTestPrint() {
    if (!printStatus?.uses_agents || !kitchenUuid) {
      void printTestTicket()
      return
    }
    try {
      const sent = await sendKitchenTestPrint(kitchenUuid)
      toast.success('Test ticket sent to the kitchen printer', {
        description: printStatus.agent_online
          ? `It should print in a few seconds${sent > 1 ? ` on all ${sent} printers` : ''}.`
          : 'The printer is offline; it prints as soon as it is back.',
      })
      setPrintStatus(await fetchKitchenPrintStatus(kitchenUuid))
    } catch (error) {
      toast.error('Could not send a test ticket', { description: errorMessage(error, 'Try again.') })
    }
  }

  const health = printerHealth(printStatus)

  async function onEnableDesktopAlerts() {
    const state = await enableDesktopAlerts()
    setDesktopAlerts(state)
    if (state === 'blocked') {
      toast.error('Desktop alerts are blocked', {
        description: 'Allow notifications for this site in Chrome settings.',
      })
    }
  }

  function onFullScreen() {
    void document.documentElement.requestFullscreen?.().catch(() => undefined)
  }

  async function onLogout() {
    try {
      await logoutKitchenSession()
    } catch {
      window.location.assign('/login')
    }
  }

  return (
    <div className="flex min-h-svh flex-col bg-canvas text-ink">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-border bg-surface px-5 py-3">
        <div className="flex items-center gap-3">
          <ChefHat className="size-7 text-brand" aria-hidden />
          <div>
            <h1 className="text-lg font-semibold leading-tight">Kitchen · {kitchenLabel}</h1>
            <p className="text-xs text-ink-muted">Tap Ready when the food is done.</p>
          </div>
        </div>

        <p className="text-2xl font-semibold tabular-nums" aria-label="Current time">
          {formatClock(now)}
        </p>

        <div className="flex flex-wrap items-center gap-2" role="status">
          <StatusChip
            tone={live ? 'success' : 'warn'}
            icon={live ? Wifi : WifiOff}
            label={live ? 'Live' : 'Reconnecting…'}
          />
          <StatusChip
            tone={soundOn ? 'success' : 'danger'}
            icon={soundOn ? Volume2 : VolumeX}
            label={soundOn ? 'Sound on' : 'Sound off — tap anywhere'}
          />
          {desktopAlerts === 'on' ? (
            <StatusChip tone="success" icon={Bell} label="Desktop alerts on" />
          ) : desktopAlerts === 'off' ? (
            <StatusChip
              tone="danger"
              icon={BellOff}
              label="Desktop alerts off — turn on"
              onClick={() => void onEnableDesktopAlerts()}
            />
          ) : desktopAlerts === 'blocked' ? (
            <StatusChip
              tone="danger"
              icon={BellOff}
              label="Desktop alerts blocked — allow in Chrome settings"
            />
          ) : null}
          {health ? (
            <StatusChip
              tone={health.tone}
              icon={health.tone === 'success' ? PrinterCheck : TriangleAlert}
              label={health.label}
            />
          ) : (
            <StatusChip
              tone="neutral"
              icon={Printer}
              label={`Printing from this browser · last sent: ${
                lastPrinted ? `${lastPrinted.number} at ${formatClock(lastPrinted.at)}` : 'none yet'
              }`}
            />
          )}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {alerting ? (
            <Button type="button" className="h-10 rounded-xl" onClick={stopAlert}>
              <BellRing className="size-4" aria-hidden />
              Seen
            </Button>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            className="h-10 rounded-xl"
            onClick={() => void onTestPrint()}
          >
            <Printer className="size-4" aria-hidden />
            Test print
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="h-10 rounded-xl"
            onClick={onFullScreen}
            aria-label="Full screen"
          >
            <Maximize className="size-4" aria-hidden />
          </Button>
          {hasPermission('kitchen.reports') ? (
            <Link
              to="/kitchen/history"
              className="rounded-xl px-3 py-2 text-sm text-ink-muted hover:bg-brand-muted hover:text-ink"
            >
              History
            </Link>
          ) : null}
          {hasPermission('orders.update_status') ? (
            <Link
              to="/orders"
              className="rounded-xl px-3 py-2 text-sm text-ink-muted hover:bg-brand-muted hover:text-ink"
            >
              Back to admin
            </Link>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            className="h-10 rounded-xl"
            onClick={() => setLogoutOpen(true)}
          >
            <LogOut className="size-4" aria-hidden />
            Log out
          </Button>
        </div>
      </header>

      {desktopAlerts === 'off' && !bannerDismissed ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-danger/30 bg-danger-muted px-5 py-3 text-sm text-danger">
          <BellOff className="size-4" aria-hidden />
          <span className="font-medium">
            Turn on desktop alerts so new orders pop up even when this window is minimised.
          </span>
          <Button
            type="button"
            className="h-8 rounded-full px-4"
            onClick={() => void onEnableDesktopAlerts()}
          >
            Turn on
          </Button>
          <button
            type="button"
            className="ml-auto rounded-full p-1 hover:bg-danger/10"
            aria-label="Dismiss"
            onClick={() => setBannerDismissed(true)}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}

      {health?.detail ? (
        <div
          className={cn(
            'flex items-center gap-3 border-b px-5 py-3 text-sm font-medium',
            health.tone === 'danger'
              ? 'border-danger/30 bg-danger-muted text-danger'
              : 'border-warn/30 bg-warn-muted text-warn',
          )}
          role="alert"
        >
          <TriangleAlert className="size-4 shrink-0" aria-hidden />
          <span>{health.detail}</span>
        </div>
      ) : null}

      {loadError ? (
        <p className="border-b border-danger/30 bg-danger-muted px-5 py-2 text-sm text-danger">
          {loadError} Retrying every 30 seconds.
        </p>
      ) : null}

      {printedHidden.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-warn/30 bg-warn-muted px-5 py-3 text-sm text-warn">
          <span className="font-medium">
            Printed while this window was hidden — check the printer:
          </span>
          {printedHidden.map((order) => (
            <Button
              key={order.id}
              type="button"
              variant="secondary"
              className="h-8 rounded-full px-3"
              disabled={busyId === order.id}
              onClick={() => void onReprint(order)}
            >
              <Printer className="size-4" aria-hidden />
              Reprint {order.order_number}
            </Button>
          ))}
          <Button
            type="button"
            variant="ghost"
            className="h-8 rounded-full px-3"
            onClick={() => setPrintedHidden([])}
          >
            All printed
          </Button>
        </div>
      ) : null}

      <main className="grid flex-1 gap-5 p-5 xl:grid-cols-[1fr_20rem]">
        <section aria-labelledby="cooking-heading">
          <h2
            id="cooking-heading"
            className="mb-3 text-base font-semibold uppercase tracking-wide text-ink-muted"
          >
            Preparing ({cooking.length})
          </h2>
          {cooking.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border px-4 py-16 text-center text-lg text-ink-muted">
              No orders to prepare.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {cooking.map((order) => (
                <KitchenCard
                  key={order.id}
                  order={order}
                  now={now}
                  fresh={freshIds.has(order.id)}
                  busy={busyId === order.id}
                  onReady={() => setConfirmReady(order)}
                  onReprint={() => void onReprint(order)}
                />
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="ready-heading">
          <h2
            id="ready-heading"
            className="mb-3 text-base font-semibold uppercase tracking-wide text-ink-muted"
          >
            Ready for coffe shop ({ready.length})
          </h2>
          {ready.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-ink-muted">
              Nothing waiting for pickup.
            </p>
          ) : (
            <ul className="space-y-2">
              {ready.map((order) => (
                <li
                  key={order.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-success/30 bg-success-muted px-4 py-3"
                >
                  <span className="text-2xl font-bold text-ink">{order.order_number}</span>
                  <span className="truncate text-sm text-ink-muted">{whoFor(order)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <ConfirmDialog
        open={confirmReady !== null}
        title={confirmReady ? `Mark ${confirmReady.order_number} ready?` : 'Mark ready?'}
        description="The counter will be told it's ready to hand over."
        confirmLabel="Yes, it's ready"
        tone="brand"
        busy={confirmReady !== null && busyId === confirmReady.id}
        onCancel={() => setConfirmReady(null)}
        onConfirm={() => {
          if (confirmReady) void onReady(confirmReady)
        }}
      />

      <ConfirmDialog
        open={logoutOpen}
        title="Log out of the kitchen screen?"
        description="New orders won't print or alert until someone signs in again."
        confirmLabel="Log out"
        tone="danger"
        onCancel={() => setLogoutOpen(false)}
        onConfirm={() => void onLogout()}
      />
    </div>
  )
}

const CHIP_TONES = {
  success: 'border-success/30 bg-success-muted text-success',
  warn: 'border-warn/30 bg-warn-muted text-warn',
  danger: 'border-danger/30 bg-danger-muted text-danger',
  neutral: 'border-border bg-surface text-ink-muted',
} as const

/** Status pill coloured by state: green good, amber recovering, red needs action. */
function StatusChip({
  tone,
  icon: Icon,
  label,
  onClick,
}: {
  tone: keyof typeof CHIP_TONES
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
  label: string
  onClick?: () => void
}) {
  const className = cn(
    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm font-medium',
    CHIP_TONES[tone],
    onClick && 'cursor-pointer hover:brightness-95',
  )
  const content = (
    <>
      <Icon className="size-4" aria-hidden />
      {label}
    </>
  )
  return onClick ? (
    <button type="button" className={className} onClick={onClick}>
      {content}
    </button>
  ) : (
    <span className={className}>{content}</span>
  )
}

function KitchenCard({
  order,
  now,
  fresh,
  busy,
  onReady,
  onReprint,
}: {
  order: Order
  now: number
  fresh: boolean
  busy: boolean
  onReady: () => void
  onReprint: () => void
}) {
  const left = timeLeft(order.ready_by, now)

  return (
    <article
      className={cn(
        'flex flex-col rounded-2xl border-2 bg-surface p-5 shadow-sm',
        fresh ? 'animate-pulse border-brand ring-2 ring-brand' : 'border-border',
        left?.tone === 'late' && 'border-danger',
      )}
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-3xl font-bold text-ink">{order.order_number}</p>
          <p className="truncate text-base text-ink-muted">{whoFor(order)}</p>
          {order.delivery_location_name ? (
            <p className="text-sm text-ink-muted">To {order.delivery_location_name}</p>
          ) : null}
        </div>
        {left ? (
          <Badge
            tone={left.tone === 'late' ? 'danger' : left.tone === 'soon' ? 'warn' : 'neutral'}
            className="whitespace-nowrap px-3 py-1 text-base font-semibold"
          >
            {left.text}
          </Badge>
        ) : null}
      </header>

      <ul className="mt-4 flex-1 space-y-1.5">
        {order.items.map((item, index) => (
          <li
            key={`${item.meal_name}-${index}`}
            className="flex gap-3 text-xl font-semibold text-ink"
          >
            <span className="w-10 tabular-nums">{item.quantity}×</span>
            <span>{item.meal_name}</span>
          </li>
        ))}
      </ul>

      {order.notes ? (
        <p className="mt-3 rounded-lg bg-warn-muted px-3 py-2 text-base font-medium text-warn">
          {order.notes}
        </p>
      ) : null}

      <p className="mt-3 text-sm text-ink-muted">
        Ready by {formatClock(order.ready_by)} · started {formatClock(order.preparing_at)}
      </p>

      <div className="mt-4 flex gap-2">
        <Button
          type="button"
          className="h-14 flex-1 rounded-xl text-lg"
          disabled={busy}
          onClick={onReady}
        >
          Ready
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="h-14 rounded-xl px-4"
          disabled={busy}
          aria-label={`Reprint ${order.order_number}`}
          onClick={onReprint}
        >
          <Printer className="size-5" aria-hidden />
          Reprint
        </Button>
      </div>
    </article>
  )
}
