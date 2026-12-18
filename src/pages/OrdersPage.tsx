import { useEffect, useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { fetchAllActiveKitchens, type Kitchen } from '../api/organisation'
import {
  fetchOrder,
  fetchOrders,
  confirmBankTransferPayment,
  updateOrderStatus,
  type Order,
  type OrderPayment,
} from '../api/orders'
import { emptyPageMeta, type PageMeta } from '../api/pagination'
import { CounterCheckout } from '../components/orders/CounterCheckout'
import { OrdersQueueBoard } from '../components/orders/OrdersQueueBoard'
import { ConfirmDialog } from '../components/patterns/ConfirmDialog'
import { Drawer } from '../components/patterns/Drawer'
import { EmptyState } from '../components/patterns/EmptyState'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { Pagination } from '../components/patterns/Pagination'
import { ListPageSkeleton } from '../components/patterns/pageSkeletons'
import { Badge, Button, Input, Select } from '../components/ui'
import { useMe } from '../context/Me'
import { useWorkspaceScope } from '../context/WorkspaceScope'
import { cn } from '../lib/cn'
import { formatNaira } from '../lib/money'
import {
  ORDER_CHANNEL_FILTER_OPTIONS,
  orderPaymentLabel,
  tillChannelTone,
  type OrderChannelFilter,
} from '../lib/orderChannels'
import { allowedTransitions, canTransitionTo } from '../lib/orderStatus'
import { errorMessage } from '../lib/errors'
import { formatDateTime } from '../lib/dates'

function itemsSummary(order: Order) {
  return order.items
    .map((item) => `${item.quantity}× ${item.meal_name}`)
    .join(', ')
}

function nextStatusAction(
  status: string,
): { label: string; status: string } | null {
  if (status === 'awaiting_approval') {
    return { label: 'Confirm payment', status: 'preparing' }
  }
  if (status === 'pending' || status === 'preparing') {
    return { label: 'Mark ready', status: 'ready' }
  }
  if (status === 'ready') return { label: 'Complete', status: 'completed' }
  return null
}

function canJumpComplete(status: string) {
  return canTransitionTo(status, 'completed') && status !== 'completed'
}

function canCancelOrder(status: string) {
  return allowedTransitions(status).includes('cancelled')
}

const PAGE_SIZE = 20

const statusTone: Record<
  string,
  'brand' | 'info' | 'success' | 'warn' | 'neutral' | 'danger'
> = {
  awaiting_payment: 'neutral',
  awaiting_approval: 'warn',
  pending: 'warn',
  preparing: 'info',
  ready: 'brand',
  completed: 'success',
  cancelled: 'danger',
}

const HISTORY_CHIPS = [
  { value: 'all', label: 'All history' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
] as const

type Tab = 'queue' | 'history' | 'counter'

function tabFromParam(value: string | null): Tab {
  return value === 'history' || value === 'counter' ? value : 'queue'
}

export function OrdersPage() {
  const { kitchen: workspaceKitchen, kitchenLabel } = useWorkspaceScope()
  const { hasPermission } = useMe()
  const canVerifyPayment = hasPermission('payments.verify')
  const [searchParams, setSearchParams] = useSearchParams()
  const focusOrderId = searchParams.get('focus')
  // `?tab=` lets other pages (e.g. Finance) deep-link into a tab.
  const [tab, setTab] = useState<Tab>(() => tabFromParam(searchParams.get('tab')))
  const [kitchens, setKitchens] = useState<Kitchen[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [meta, setMeta] = useState<PageMeta>(emptyPageMeta(PAGE_SIZE))
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [channelFilter, setChannelFilter] =
    useState<OrderChannelFilter>('all')
  const [loading, setLoading] = useState(true)
  const [live, setLive] = useState(false)
  const [boardReloadToken, setBoardReloadToken] = useState(0)
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null)
  const [verifyBusy, setVerifyBusy] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [confirmCancel, setConfirmCancel] = useState<Order | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [confirmPayment, setConfirmPayment] = useState<Order | null>(null)

  const kitchenUuid = useMemo(() => {
    if (workspaceKitchen === 'all') return kitchens[0]?.id ?? ''
    return (
      kitchens.find(
        (k) =>
          k.code.toLowerCase() === workspaceKitchen || k.id === workspaceKitchen,
      )?.id ??
      kitchens[0]?.id ??
      ''
    )
  }, [kitchens, workspaceKitchen])

  async function loadHistory(selectedId: string) {
    const result = await fetchOrders({
      kitchen_uuid: selectedId,
      scope: statusFilter === 'all' ? 'history' : undefined,
      status: statusFilter === 'all' ? undefined : statusFilter,
      search: debouncedQuery || undefined,
      channel: channelFilter,
      page,
      perPage: PAGE_SIZE,
    })
    setOrders(result.items)
    setMeta(result.meta)
    setSelectedOrder((current) => {
      if (!current) return null
      return result.items.find((row) => row.id === current.id) ?? current
    })
  }

  async function load() {
    setLoading(true)
    try {
      const kitchenList = await fetchAllActiveKitchens()
      setKitchens(kitchenList)
      const selected =
        kitchenList.find((k) => k.id === kitchenUuid) ?? kitchenList[0]
      if (!selected) {
        setOrders([])
        setMeta(emptyPageMeta(PAGE_SIZE))
        return
      }
      if (tab === 'history') {
        await loadHistory(selected.id)
      }
    } catch (error) {
      toast.error('Could not load orders', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(id)
  }, [query])

  useEffect(() => {
    if (!focusOrderId) return
    let cancelled = false
    void fetchOrder(focusOrderId)
      .then((order) => {
        if (cancelled) return
        setSelectedOrder(order)
        setTab(order.status === 'completed' || order.status === 'cancelled' ? 'history' : 'queue')
        setSearchParams(
          (current) => {
            const next = new URLSearchParams(current)
            next.delete('focus')
            return next
          },
          { replace: true },
        )
      })
      .catch((error) => {
        if (cancelled) return
        toast.error('Could not open order', {
          description: errorMessage(error, 'Try again.'),
        })
      })
    return () => {
      cancelled = true
    }
  }, [focusOrderId, setSearchParams])

  useEffect(() => {
    setPage(1)
  }, [debouncedQuery, statusFilter, channelFilter, workspaceKitchen, tab])

  useEffect(() => {
    if (tab === 'counter') {
      setLoading(false)
      return
    }
    if (tab === 'queue') {
      // Board loads its own columns; only need kitchens.
      setLoading(true)
      void fetchAllActiveKitchens()
        .then((kitchenList) => {
          setKitchens(kitchenList)
        })
        .catch((error) => {
          toast.error('Could not load kitchens', {
            description: errorMessage(error, 'Try again.'),
          })
        })
        .finally(() => setLoading(false))
      return
    }
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    workspaceKitchen,
    page,
    debouncedQuery,
    statusFilter,
    channelFilter,
    tab,
  ])

  function switchTab(next: Tab) {
    setTab(next)
    setStatusFilter('all')
    setQuery('')
    setDebouncedQuery('')
    setChannelFilter('all')
    setSelectedOrder(null)
    setPage(1)
  }

  function requestStatus(order: Order, status: string) {
    if (order.status === 'awaiting_approval' && status === 'preparing') {
      setConfirmPayment(order)
      return
    }
    void onStatus(order, status)
  }

  function requestCancel(order: Order) {
    setCancelReason('')
    setConfirmCancel(order)
  }

  async function onStatus(order: Order, status: string, reason?: string) {
    setStatusBusyId(order.id)
    const confirmingPayment =
      order.status === 'awaiting_approval' && status === 'preparing'
    try {
      const updated = confirmingPayment
        ? await confirmBankTransferPayment(order.id)
        : await updateOrderStatus(order.id, status, reason)
      setSelectedOrder((current) =>
        current?.id === updated.id ? updated : current,
      )
      if (status === 'cancelled') {
        toast.success(
          updated.refund?.amount_kobo
            ? `Order cancelled · ${formatNaira(updated.refund.amount_kobo)} refunded to wallet`
            : 'Order cancelled',
        )
        setConfirmCancel(null)
        setCancelReason('')
        setSelectedOrder(null)
      } else if (confirmingPayment) {
        toast.success('Payment confirmed')
        setConfirmPayment(null)
      } else if (status === 'completed') {
        toast.success('Order completed')
      }
      if (tab === 'queue') {
        setBoardReloadToken((token) => token + 1)
      } else if (tab === 'history' && kitchenUuid) {
        await loadHistory(kitchenUuid)
      }
    } catch (error) {
      toast.error(
        confirmingPayment ? 'Could not confirm payment' : 'Could not update status',
        {
          description: errorMessage(error, 'Try again.'),
        },
      )
    } finally {
      setStatusBusyId(null)
    }
  }

  function requestVerifyPayment(order: Order) {
    if (order.status === 'awaiting_approval') setConfirmPayment(order)
  }

  /** An admin confirms by hand that the transfer is in the kitchen account. */
  async function onVerifyPayment(order: Order) {
    setVerifyBusy(true)
    try {
      const updated = await confirmBankTransferPayment(order.id)
      setSelectedOrder(updated)
      setOrders((current) =>
        current.map((row) => (row.id === updated.id ? updated : row)),
      )
      setConfirmPayment(null)
      toast.success('Payment confirmed')
      if (tab === 'queue') {
        setBoardReloadToken((token) => token + 1)
      } else if (tab === 'history' && kitchenUuid) {
        await loadHistory(kitchenUuid)
      }
    } catch (error) {
      toast.error('Could not confirm payment', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setVerifyBusy(false)
    }
  }

  const hasHistoryFilters =
    Boolean(debouncedQuery) ||
    statusFilter !== 'all' ||
    channelFilter !== 'all'

  const showPageLoading =
    loading && (tab === 'history' || (tab === 'queue' && !kitchenUuid))

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Orders"
        description={`${kitchenLabel} — live queue, history, and counter sales.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {kitchenUuid && tab === 'queue' ? (
              <Badge tone={live ? 'success' : 'neutral'}>
                {live ? 'Live' : 'Offline'}
              </Badge>
            ) : null}
            {tab !== 'counter' ? (
              <Button
                type="button"
                className="h-10 shrink-0 whitespace-nowrap rounded-full px-4"
                disabled={!kitchenUuid}
                onClick={() => switchTab('counter')}
              >
                <Plus className="size-4 shrink-0" aria-hidden />
                Log counter order
              </Button>
            ) : null}
          </div>
        }
      />

      {showPageLoading ? (
        <PageLoading label="Loading orders…">
          <ListPageSkeleton showTabs />
        </PageLoading>
      ) : !kitchenUuid && tab !== 'counter' ? (
        <EmptyState
          title="No active kitchen"
          description="Create a kitchen under Organisation first."
        />
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Orders sections"
            className="inline-flex flex-wrap rounded-full border border-border bg-surface p-1 shadow-sm"
          >
            {(
              [
                { id: 'queue' as const, label: 'Queue' },
                { id: 'history' as const, label: 'History' },
                { id: 'counter' as const, label: 'Counter' },
              ] as const
            ).map((item) => {
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchTab(item.id)}
                  className={cn(
                    'cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition',
                    active
                      ? 'bg-ink text-white'
                      : 'text-ink-muted hover:text-ink',
                  )}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          {tab === 'counter' ? (
            <CounterCheckout
              kitchenUuid={kitchenUuid}
              kitchenLabel={kitchenLabel}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by order # or customer…"
                  className="h-10 max-w-md rounded-full shadow-sm"
                  aria-label="Search orders"
                />
                <Select
                  label="Channel"
                  value={channelFilter}
                  options={ORDER_CHANNEL_FILTER_OPTIONS}
                  onChange={(value) =>
                    setChannelFilter(value as OrderChannelFilter)
                  }
                />
              </div>

              {tab === 'history' ? (
                <>
                  <div
                    className="flex flex-wrap gap-2"
                    role="group"
                    aria-label="Filter by status"
                  >
                    {HISTORY_CHIPS.map((chip) => {
                      const active = statusFilter === chip.value
                      return (
                        <button
                          key={chip.value}
                          type="button"
                          onClick={() => setStatusFilter(chip.value)}
                          className={cn(
                            'cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold transition',
                            active
                              ? 'border-ink bg-ink text-white'
                              : 'border-border bg-surface text-ink-muted hover:text-ink',
                          )}
                        >
                          {chip.label}
                        </button>
                      )
                    })}
                  </div>

                  {orders.length === 0 ? (
                    <EmptyState
                      title={
                        hasHistoryFilters
                          ? 'No matching orders'
                          : 'No order history yet'
                      }
                      description={
                        hasHistoryFilters
                          ? 'Try a different search or filter.'
                          : 'Completed and cancelled orders for this kitchen will show here.'
                      }
                    />
                  ) : (
                    <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-md">
                      <ul className="divide-y divide-border">
                        {orders.map((order, index) => (
                          <li
                            key={order.id}
                            className={
                              index % 2 === 1 ? 'bg-table-stripe' : 'bg-surface'
                            }
                          >
                            <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                              <button
                                type="button"
                                className="min-w-0 flex-1 cursor-pointer text-left"
                                onClick={() => setSelectedOrder(order)}
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-semibold text-ink">
                                    {order.order_number}
                                  </p>
                                  <Badge
                                    tone={statusTone[order.status] ?? 'neutral'}
                                    className="capitalize"
                                  >
                                    {order.status}
                                  </Badge>
                                  <Badge tone={tillChannelTone(order.channel)}>
                                    {orderPaymentLabel(order)}
                                  </Badge>
                                  {order.buyer_type === 'staff' ? (
                                    <Badge tone="brand">Staff</Badge>
                                  ) : null}
                                </div>
                                <p className="mt-1 text-sm text-ink-muted">
                                  {order.customer_name || 'Walk-in'}
                                  {order.customer_phone
                                    ? ` · ${order.customer_phone}`
                                    : ''}{' '}
                                  · {formatDateTime(order.ordered_at)}
                                </p>
                                <p className="mt-1 line-clamp-2 text-sm text-ink">
                                  {itemsSummary(order)}
                                </p>
                              </button>
                              <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                                <p className="mr-1 text-base font-semibold tabular-nums text-ink">
                                  {formatNaira(order.total_kobo)}
                                </p>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  className="h-9 rounded-xl px-3"
                                  onClick={() => setSelectedOrder(order)}
                                >
                                  Details
                                </Button>
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                      <Pagination
                        page={meta.currentPage}
                        pageSize={meta.perPage}
                        total={meta.total}
                        onPageChange={setPage}
                      />
                    </section>
                  )}
                </>
              ) : (
                <OrdersQueueBoard
                  kitchenUuid={kitchenUuid}
                  search={debouncedQuery}
                  channel={channelFilter}
                  reloadToken={boardReloadToken}
                  onLiveChange={setLive}
                  onOpenDetails={setSelectedOrder}
                  onCancelRequest={setConfirmCancel}
                  onSelectedOrderPatch={(order) => {
                    if (!order) {
                      setSelectedOrder(null)
                      return
                    }
                    setSelectedOrder((current) =>
                      current?.id === order.id ? order : current,
                    )
                  }}
                  onLogCounter={() => switchTab('counter')}
                />
              )}
            </div>
          )}
        </>
      )}

      <OrderDetailDrawer
        order={selectedOrder}
        busy={statusBusyId === selectedOrder?.id}
        verifyBusy={verifyBusy}
        canVerifyPayment={canVerifyPayment}
        showActions={tab === 'queue'}
        onClose={() => setSelectedOrder(null)}
        onAdvance={(order, status) => requestStatus(order, status)}
        onCancelRequest={requestCancel}
        onVerifyPayment={(order) => requestVerifyPayment(order)}
      />

      <ConfirmDialog
        open={confirmCancel != null}
        title="Cancel this order?"
        description={
          confirmCancel ? (
            <>
              {confirmCancel.order_number} will be marked cancelled. This cannot be
              undone.
              {confirmCancel.buyer_type === 'staff' &&
              !['awaiting_payment', 'awaiting_approval'].includes(confirmCancel.status)
                ? ` ${formatNaira(confirmCancel.total_kobo)} goes back to the staff member's wallet.`
                : null}
            </>
          ) : null
        }
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        tone="danger"
        busy={statusBusyId === confirmCancel?.id}
        confirmDisabled={cancelReason.trim().length < 3}
        onCancel={() => {
          if (statusBusyId == null) setConfirmCancel(null)
        }}
        onConfirm={() => {
          if (confirmCancel && cancelReason.trim().length >= 3) {
            void onStatus(confirmCancel, 'cancelled', cancelReason.trim())
          }
        }}
      >
        <label className="block text-sm font-medium text-ink">
          Reason
          <textarea
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            rows={2}
            maxLength={500}
            required
            className="mt-1.5 min-h-[2.75rem] w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm font-normal outline-none focus:border-brand"
            placeholder="e.g. Meal ran out"
          />
        </label>
        <p className="mt-1 text-xs text-ink-muted">
          The staff member sees this reason.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmPayment != null}
        title="Confirm this payment?"
        description={
          confirmPayment ? (
            <>
              Confirm only if {formatNaira(confirmPayment.total_kobo)} for{' '}
              <strong>{confirmPayment.order_number}</strong>
              {confirmPayment.staff_name || confirmPayment.customer_name
                ? ` (${confirmPayment.staff_name ?? confirmPayment.customer_name})`
                : ''}{' '}
              is in the kitchen account. The order moves to Preparing.
            </>
          ) : null
        }
        confirmLabel="Confirm payment"
        cancelLabel="Not yet"
        busy={
          statusBusyId === confirmPayment?.id ||
          (verifyBusy && confirmPayment != null)
        }
        onCancel={() => {
          if (statusBusyId == null && !verifyBusy) setConfirmPayment(null)
        }}
        onConfirm={() => {
          if (!confirmPayment) return
          if (
            confirmPayment.channel === 'bank_transfer' ||
            confirmPayment.status === 'awaiting_approval'
          ) {
            void onVerifyPayment(confirmPayment)
          } else {
            void onStatus(confirmPayment, 'preparing')
          }
        }}
      />
    </div>
  )
}

function paymentStatusTone(
  status: string | null | undefined,
): 'success' | 'warn' | 'danger' | 'neutral' | 'info' {
  if (status === 'success') return 'success'
  if (status === 'pending') return 'warn'
  if (status === 'failed') return 'danger'
  if (status === 'cancelled') return 'neutral'
  return 'info'
}

function OrderPaymentPanel({
  order,
  canVerify,
  verifyBusy,
  onVerify,
}: {
  order: Order
  canVerify: boolean
  verifyBusy?: boolean
  onVerify: (order: Order) => void
}) {
  const payment = order.payment
  const attempts = order.payments?.length ? order.payments : payment ? [payment] : []
  if (
    attempts.length === 0 &&
    order.channel !== 'gateway' &&
    order.channel !== 'bank_transfer'
  ) {
    return null
  }

  const isBankTransfer = order.channel === 'bank_transfer'
  const needsBankConfirm = order.status === 'awaiting_approval'

  return (
    <div className="rounded-xl border border-border bg-canvas/60 px-3 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink">Payment</h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            {isBankTransfer
              ? 'Staff bank transfer — confirm before preparing'
              : 'Payment record for this order'}
          </p>
        </div>
        {canVerify && needsBankConfirm ? (
          <Button
            type="button"
            className="h-9 rounded-xl px-3 text-xs"
            disabled={verifyBusy}
            onClick={() => onVerify(order)}
          >
            {verifyBusy ? 'Confirming…' : 'Confirm payment'}
          </Button>
        ) : null}
      </div>

      {isBankTransfer ? (
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-ink-muted">Account name</dt>
            <dd className="font-medium text-ink">
              {order.payout_account_name ?? '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Account number</dt>
            <dd className="font-medium tabular-nums text-ink">
              {order.payout_account_number ?? '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Bank</dt>
            <dd className="font-medium text-ink">
              {order.payout_bank_name ?? '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Staff</dt>
            <dd className="font-medium text-ink">
              {order.staff_name ?? order.customer_name ?? '—'}
            </dd>
          </div>
          {order.payment_declared_at ? (
            <div>
              <dt className="text-xs text-ink-muted">Claimed paid</dt>
              <dd className="font-medium text-ink">
                {formatDateTime(order.payment_declared_at)}
              </dd>
            </div>
          ) : null}
          {order.payment_verified_at ? (
            <div>
              <dt className="text-xs text-ink-muted">Confirmed</dt>
              <dd className="font-medium text-ink">
                {formatDateTime(order.payment_verified_at)}
                {order.payment_verified_by_name
                  ? ` · ${order.payment_verified_by_name}`
                  : ''}
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {attempts.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">No payment attempt recorded yet.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {attempts.map((row: OrderPayment, index) => (
            <li
              key={row.id}
              className={cn(
                'rounded-lg border border-border bg-surface px-3 py-2.5 text-sm',
                index > 0 && 'opacity-90',
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={paymentStatusTone(row.status)} className="capitalize">
                  {row.status ?? 'unknown'}
                </Badge>
                <span className="font-medium tabular-nums text-ink">
                  {formatNaira(row.amount_kobo)}
                </span>
                {row.gateway ? (
                  <span className="text-xs text-ink-muted">{row.gateway}</span>
                ) : null}
              </div>
              <dl className="mt-2 grid gap-1.5 text-xs text-ink-muted sm:grid-cols-2">
                <div>
                  <dt className="inline">Reference · </dt>
                  <dd className="inline font-mono text-ink">{row.reference}</dd>
                </div>
                {row.provider_reference ? (
                  <div>
                    <dt className="inline">Provider · </dt>
                    <dd className="inline font-mono text-ink">
                      {row.provider_reference}
                    </dd>
                  </div>
                ) : null}
                <div>
                  <dt className="inline">Created · </dt>
                  <dd className="inline text-ink">
                    {row.created_at ? formatDateTime(row.created_at) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="inline">Paid · </dt>
                  <dd className="inline text-ink">
                    {row.paid_at ? formatDateTime(row.paid_at) : '—'}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function OrderDetailDrawer({
  order,
  busy,
  verifyBusy,
  canVerifyPayment,
  showActions,
  onClose,
  onAdvance,
  onCancelRequest,
  onVerifyPayment,
}: {
  order: Order | null
  busy?: boolean
  verifyBusy?: boolean
  canVerifyPayment: boolean
  showActions: boolean
  onClose: () => void
  onAdvance: (order: Order, status: string) => void
  onCancelRequest: (order: Order) => void
  onVerifyPayment: (order: Order) => void
}) {
  if (!order) return null

  const next = nextStatusAction(order.status)
  const jumpComplete =
    showActions &&
    canJumpComplete(order.status) &&
    next?.status !== 'completed'
  const showCancel = showActions && canCancelOrder(order.status)

  return (
    <Drawer
      open
      title={order.order_number}
      description={`${order.customer_name || 'Walk-in'}${order.customer_phone ? ` · ${order.customer_phone}` : ''} · ${orderPaymentLabel(order)}${order.buyer_type === 'staff' ? ' · Staff' : ''} · ${order.kitchen_name}`}
      onClose={() => {
        if (!busy && !verifyBusy) onClose()
      }}
    >
      <div className="flex min-h-full flex-col">
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Badge
              tone={statusTone[order.status] ?? 'neutral'}
              className="capitalize"
            >
              {order.status === 'pending' ? 'preparing' : order.status.replaceAll('_', ' ')}
            </Badge>
            <Badge tone={tillChannelTone(order.channel)}>
              {orderPaymentLabel(order)}
            </Badge>
            {order.buyer_type === 'staff' ? (
              <Badge tone="brand">Staff</Badge>
            ) : null}
          </div>

          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink-muted">Ordered</dt>
              <dd className="mt-0.5 font-medium text-ink">
                {formatDateTime(order.ordered_at)}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">Completed</dt>
              <dd className="mt-0.5 font-medium text-ink">
                {order.completed_at
                  ? formatDateTime(order.completed_at)
                  : '—'}
              </dd>
            </div>
          </dl>

          <OrderPaymentPanel
            order={order}
            canVerify={canVerifyPayment}
            verifyBusy={verifyBusy}
            onVerify={onVerifyPayment}
          />

          <div>
            <h3 className="text-sm font-semibold text-ink">Items</h3>
            <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
              {order.items.map((item, index) => (
                <li
                  key={`${item.meal_name}-${index}`}
                  className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink">
                      {item.quantity}× {item.meal_name}
                    </p>
                    <p className="text-xs text-ink-muted tabular-nums">
                      {formatNaira(item.unit_price_kobo)} each
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums text-ink">
                    {formatNaira(item.line_total_kobo)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between text-sm">
              <span className="text-ink-muted">Total</span>
              <span className="text-base font-semibold tabular-nums text-ink">
                {formatNaira(order.total_kobo)}
              </span>
            </div>
          </div>

          {order.status === 'cancelled' ? (
            <div className="rounded-xl border border-border bg-canvas/60 px-3 py-3">
              <h3 className="text-sm font-semibold text-ink">Cancelled</h3>
              <p className="mt-1 text-sm text-ink-muted">
                {order.cancellation_reason ?? 'No reason recorded.'}
              </p>
              {order.cancelled_at ? (
                <p className="mt-1 text-xs text-ink-muted">
                  {formatDateTime(order.cancelled_at)}
                  {order.cancelled_by_name ? ` · ${order.cancelled_by_name}` : ''}
                </p>
              ) : null}
              <p className="mt-2 text-sm text-ink">
                {order.refund
                  ? `${formatNaira(order.refund.amount_kobo)} refunded to the staff wallet`
                  : 'No refund'}
              </p>
            </div>
          ) : null}

          {order.notes ? (
            <div>
              <h3 className="text-sm font-semibold text-ink">Notes</h3>
              <p className="mt-1 text-sm text-ink-muted">{order.notes}</p>
            </div>
          ) : null}
        </div>

        {showActions ? (
          <div className="mt-auto flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:flex-wrap sm:justify-end">
            {showCancel ? (
              <Button
                type="button"
                variant="secondary"
                className="h-10 rounded-xl border-danger/30 bg-danger-muted px-4 text-danger hover:border-danger/50"
                disabled={busy}
                onClick={() => onCancelRequest(order)}
              >
                Cancel order
              </Button>
            ) : null}
            {next && next.status !== 'completed' ? (
              <Button
                type="button"
                variant="secondary"
                className="h-10 rounded-xl px-4"
                disabled={busy}
                onClick={() => onAdvance(order, next.status)}
              >
                {busy ? 'Updating…' : next.label}
              </Button>
            ) : null}
            {canJumpComplete(order.status) ? (
              <Button
                type="button"
                className="h-10 rounded-xl px-4"
                disabled={busy}
                onClick={() => onAdvance(order, 'completed')}
              >
                {busy
                  ? 'Updating…'
                  : jumpComplete
                    ? 'Complete now'
                    : 'Complete'}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </Drawer>
  )
}
