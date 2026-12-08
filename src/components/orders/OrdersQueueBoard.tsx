import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { toast } from 'sonner'
import { ApiError } from '../../api/client'
import { fetchOrders, updateOrderStatus, type Order } from '../../api/orders'
import { emptyPageMeta, type PageMeta } from '../../api/pagination'
import { Button } from '../ui'
import { cn } from '../../lib/cn'
import {
  orderMatchesChannelFilter,
  type OrderChannelFilter,
} from '../../lib/orderChannels'
import {
  BOARD_COLUMNS,
  canTransitionTo,
  isBoardStatus,
  isCompletedToday,
  todayIsoDate,
  type BoardStatus,
} from '../../lib/orderStatus'
import {
  useKitchenOrdersChannel,
  type OrderUpdatedPayload,
} from '../../realtime/useKitchenOrdersChannel'
import { OrderQueueCard } from './OrderQueueCard'
import { EmptyState } from '../patterns/EmptyState'

const COLUMN_PAGE_SIZE = 12

type ColumnState = {
  items: Order[]
  meta: PageMeta
  page: number
  loading: boolean
  loadingMore: boolean
}

function emptyColumn(): ColumnState {
  return {
    items: [],
    meta: emptyPageMeta(COLUMN_PAGE_SIZE),
    page: 1,
    loading: true,
    loadingMore: false,
  }
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}

function matchesBoardFilters(
  order: Order,
  search: string,
  channel: OrderChannelFilter,
): boolean {
  if (!orderMatchesChannelFilter(order, channel)) return false
  if (!search) return true
  const q = search.toLowerCase()
  const hay =
    `${order.order_number} ${order.customer_name ?? ''} ${order.customer_phone ?? ''}`.toLowerCase()
  return hay.includes(q)
}

type OrdersQueueBoardProps = {
  kitchenUuid: string
  search: string
  channel: OrderChannelFilter
  /** Bump to force-reload all columns (e.g. after drawer status change). */
  reloadToken?: number
  onLiveChange?: (live: boolean) => void
  onOpenDetails: (order: Order) => void
  onCancelRequest: (order: Order) => void
  onSelectedOrderPatch?: (order: Order | null) => void
  onLogCounter?: () => void
}

export function OrdersQueueBoard({
  kitchenUuid,
  search,
  channel,
  reloadToken = 0,
  onLiveChange,
  onOpenDetails,
  onCancelRequest,
  onSelectedOrderPatch,
  onLogCounter,
}: OrdersQueueBoardProps) {
  const [columns, setColumns] = useState<Record<BoardStatus, ColumnState>>({
    pending: emptyColumn(),
    preparing: emptyColumn(),
    ready: emptyColumn(),
    completed: emptyColumn(),
  })
  const [busyId, setBusyId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<BoardStatus | null>(null)
  const loadGen = useRef(0)

  const setColumn = useCallback(
    (status: BoardStatus, patch: Partial<ColumnState> | ((prev: ColumnState) => ColumnState)) => {
      setColumns((prev) => ({
        ...prev,
        [status]:
          typeof patch === 'function' ? patch(prev[status]) : { ...prev[status], ...patch },
      }))
    },
    [],
  )

  const loadColumn = useCallback(
    async (status: BoardStatus, page: number, append: boolean) => {
      setColumn(status, append ? { loadingMore: true } : { loading: true })
      try {
        const result = await fetchOrders({
          kitchen_uuid: kitchenUuid,
          status,
          search: search || undefined,
          channel,
          completed_on: status === 'completed' ? todayIsoDate() : undefined,
          page,
          perPage: COLUMN_PAGE_SIZE,
        })
        setColumn(status, (prev) => ({
          items: append ? [...prev.items, ...result.items] : result.items,
          meta: result.meta,
          page,
          loading: false,
          loadingMore: false,
        }))
      } catch (error) {
        setColumn(status, { loading: false, loadingMore: false })
        toast.error('Could not load board column', {
          description: errorMessage(error, 'Try again.'),
        })
      }
    },
    [channel, kitchenUuid, search, setColumn],
  )

  useEffect(() => {
    const gen = ++loadGen.current
    setColumns({
      pending: emptyColumn(),
      preparing: emptyColumn(),
      ready: emptyColumn(),
      completed: emptyColumn(),
    })
    void (async () => {
      await Promise.all(
        BOARD_COLUMNS.map((col) => loadColumn(col.id, 1, false)),
      )
      if (gen !== loadGen.current) return
    })()
  }, [kitchenUuid, search, channel, loadColumn, reloadToken])

  function removeOrderFromBoard(orderId: string) {
    setColumns((prev) => {
      const next = { ...prev }
      for (const col of BOARD_COLUMNS) {
        const filtered = next[col.id].items.filter((row) => row.id !== orderId)
        if (filtered.length !== next[col.id].items.length) {
          next[col.id] = {
            ...next[col.id],
            items: filtered,
            meta: {
              ...next[col.id].meta,
              total: Math.max(0, next[col.id].meta.total - 1),
            },
          }
        }
      }
      return next
    })
  }

  function upsertOrderOnBoard(order: Order) {
    const status = order.status
    if (!isBoardStatus(status)) {
      removeOrderFromBoard(order.id)
      return
    }
    if (!matchesBoardFilters(order, search, channel)) {
      removeOrderFromBoard(order.id)
      return
    }
    // Completed column is today-only — older completes leave the board.
    if (status === 'completed' && !isCompletedToday(order)) {
      removeOrderFromBoard(order.id)
      return
    }

    setColumns((prev) => {
      const next = { ...prev }
      // Remove from any column first.
      for (const col of BOARD_COLUMNS) {
        const without = next[col.id].items.filter((row) => row.id !== order.id)
        if (without.length !== next[col.id].items.length) {
          next[col.id] = {
            ...next[col.id],
            items: without,
            meta: {
              ...next[col.id].meta,
              total: Math.max(0, next[col.id].meta.total - 1),
            },
          }
        }
      }

      const target = next[status]
      const exists = target.items.some((row) => row.id === order.id)
      next[status] = {
        ...target,
        items: exists
          ? target.items.map((row) => (row.id === order.id ? order : row))
          : [order, ...target.items],
        meta: {
          ...target.meta,
          total: exists ? target.meta.total : target.meta.total + 1,
        },
      }
      return next
    })
  }

  async function moveOrder(order: Order, nextStatus: string) {
    if (order.status === nextStatus) return
    if (!canTransitionTo(order.status, nextStatus)) {
      toast.error('That status move is not allowed')
      return
    }

    setBusyId(order.id)
    const previous = order
    // Optimistic move
    upsertOrderOnBoard({
      ...order,
      status: nextStatus,
      completed_at:
        nextStatus === 'completed'
          ? order.completed_at ?? new Date().toISOString()
          : order.completed_at,
    })
    onSelectedOrderPatch?.({ ...order, status: nextStatus })

    try {
      const updated = await updateOrderStatus(order.id, nextStatus)
      upsertOrderOnBoard(updated)
      onSelectedOrderPatch?.(updated)
      if (nextStatus === 'completed') {
        toast.success('Order completed')
      }
    } catch (error) {
      upsertOrderOnBoard(previous)
      onSelectedOrderPatch?.(previous)
      toast.error('Could not update status', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setBusyId(null)
    }
  }

  function onLiveOrder(payload: OrderUpdatedPayload) {
    const { order, change } = payload
    if (change === 'created' && order.status === 'pending') {
      toast.message(`New order ${order.order_number}`)
    }
    if (order.status === 'cancelled') {
      removeOrderFromBoard(order.id)
      onSelectedOrderPatch?.(null)
      return
    }
    upsertOrderOnBoard(order)
    onSelectedOrderPatch?.(order)
  }

  const { live } = useKitchenOrdersChannel({
    kitchenUuid,
    enabled: Boolean(kitchenUuid),
    onEvent: onLiveOrder,
  })

  useEffect(() => {
    onLiveChange?.(live)
  }, [live, onLiveChange])

  function onDragOverColumn(event: DragEvent<HTMLElement>, status: BoardStatus) {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    setDropTarget(status)
  }

  function onDropColumn(event: DragEvent<HTMLElement>, status: BoardStatus) {
    event.preventDefault()
    setDropTarget(null)
    const orderId = event.dataTransfer.getData('text/order-id')
    const fromStatus = event.dataTransfer.getData('text/order-status')
    if (!orderId || !fromStatus) return

    const order =
      columns[fromStatus as BoardStatus]?.items.find((row) => row.id === orderId) ??
      Object.values(columns)
        .flatMap((col) => col.items)
        .find((row) => row.id === orderId)

    if (!order) return
    void moveOrder(order, status)
  }

  const totalVisible = BOARD_COLUMNS.reduce(
    (sum, col) => sum + columns[col.id].items.length,
    0,
  )
  const anyLoading = BOARD_COLUMNS.some((col) => columns[col.id].loading)
  const boardEmpty = !anyLoading && totalVisible === 0

  return (
    <div className="space-y-4">
      {boardEmpty ? (
        <EmptyState
          title={
            search || channel !== 'all'
              ? 'No matching orders'
              : 'No active orders'
          }
          description={
            search || channel !== 'all'
              ? 'Try a different search or channel filter.'
              : 'Live kitchen tickets will show here. Log a counter sale to get started.'
          }
          action={
            !search && channel === 'all' && onLogCounter ? (
              <Button
                type="button"
                className="h-10 rounded-full px-4"
                onClick={onLogCounter}
              >
                Log counter order
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="flex flex-col gap-4 md:flex-row md:gap-3 md:overflow-x-auto md:pb-2">
          {BOARD_COLUMNS.map((col) => {
            const state = columns[col.id]
            const hasMore = state.page < state.meta.lastPage
            return (
              <section
                key={col.id}
                className={cn(
                  'flex w-full flex-col rounded-xl border bg-canvas/60 shadow-sm md:w-[min(100%,18.5rem)] md:shrink-0',
                  dropTarget === col.id
                    ? 'border-brand ring-2 ring-brand/20'
                    : 'border-border',
                )}
                onDragOver={(event) => onDragOverColumn(event, col.id)}
                onDragLeave={() =>
                  setDropTarget((current) => (current === col.id ? null : current))
                }
                onDrop={(event) => onDropColumn(event, col.id)}
              >
                <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-ink">{col.label}</h3>
                    {col.id === 'completed' ? (
                      <p className="text-[11px] text-ink-muted">Today</p>
                    ) : null}
                  </div>
                  <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold tabular-nums text-ink-muted">
                    {state.meta.total}
                  </span>
                </header>

                <div className="flex max-h-[min(50vh,28rem)] flex-col gap-2 overflow-y-auto p-2 md:max-h-[min(70vh,40rem)]">
                  {state.loading ? (
                    <p className="px-1 py-6 text-center text-xs text-ink-muted">
                      Loading…
                    </p>
                  ) : state.items.length === 0 ? (
                    <p className="px-1 py-6 text-center text-xs text-ink-muted">
                      Empty
                    </p>
                  ) : (
                    state.items.map((order) => (
                      <OrderQueueCard
                        key={order.id}
                        order={order}
                        busy={busyId === order.id}
                        onOpen={onOpenDetails}
                        onCancelRequest={onCancelRequest}
                        onStatusChange={(row, status) => {
                          void moveOrder(row, status)
                        }}
                      />
                    ))
                  )}

                  {hasMore ? (
                    <ColumnSentinel
                      disabled={state.loadingMore || state.loading}
                      onVisible={() => {
                        if (state.loadingMore || state.loading) return
                        void loadColumn(col.id, state.page + 1, true)
                      }}
                    />
                  ) : null}
                  {state.loadingMore ? (
                    <p className="py-2 text-center text-xs text-ink-muted">
                      Loading more…
                    </p>
                  ) : null}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ColumnSentinel({
  onVisible,
  disabled,
}: {
  onVisible: () => void
  disabled?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const onVisibleRef = useRef(onVisible)
  onVisibleRef.current = onVisible

  useEffect(() => {
    const node = ref.current
    if (!node || disabled) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onVisibleRef.current()
        }
      },
      { root: node.parentElement, rootMargin: '80px', threshold: 0 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [disabled])

  return <div ref={ref} className="h-3 w-full shrink-0" aria-hidden />
}
