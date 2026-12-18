import { useEffect, useState, type DragEvent } from 'react'
import type { Order } from '../../api/orders'
import { Badge, Button, Select } from '../ui'
import { cn } from '../../lib/cn'
import { formatNaira } from '../../lib/money'
import { orderPaymentLabel, tillChannelTone } from '../../lib/orderChannels'
import { boardStatusOptions, canCancelOrder } from '../../lib/orderStatus'
import { formatDateTime } from '../../lib/dates'

function itemsSummary(order: Order) {
  return order.items
    .map((item) => `${item.quantity}× ${item.meal_name}`)
    .join(', ')
}

function useFinePointer(): boolean {
  const [fine, setFine] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: fine)').matches
      : true,
  )

  useEffect(() => {
    const media = window.matchMedia('(pointer: fine)')
    const onChange = () => setFine(media.matches)
    onChange()
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  return fine
}

type OrderQueueCardProps = {
  order: Order
  busy?: boolean
  onOpen: (order: Order) => void
  onStatusChange: (order: Order, status: string) => void
  onCancelRequest: (order: Order) => void
}

export function OrderQueueCard({
  order,
  busy,
  onOpen,
  onStatusChange,
  onCancelRequest,
}: OrderQueueCardProps) {
  const finePointer = useFinePointer()
  const statusOptions = boardStatusOptions(order.status)
  const canDrag = finePointer && statusOptions.length > 1 && !busy
  const showCancel = canCancelOrder(order.status)

  function onDragStart(event: DragEvent<HTMLElement>) {
    if (!canDrag) {
      event.preventDefault()
      return
    }
    event.dataTransfer.setData('text/order-id', order.id)
    event.dataTransfer.setData('text/order-status', order.status)
    event.dataTransfer.effectAllowed = 'move'
  }

  return (
    <article
      draggable={canDrag}
      onDragStart={onDragStart}
      className={cn(
        'rounded-xl border border-border bg-surface p-3 shadow-sm transition',
        canDrag && 'cursor-grab active:cursor-grabbing',
        busy && 'opacity-60',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          className="min-w-0 flex-1 cursor-pointer text-left"
          onClick={() => onOpen(order)}
        >
          <p className="truncate text-sm font-semibold text-ink">
            {order.order_number}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {order.customer_name || 'Walk-in'}
            {order.customer_phone ? ` · ${order.customer_phone}` : ''}
          </p>
        </button>
        <p className="shrink-0 text-sm font-semibold tabular-nums text-ink">
          {formatNaira(order.total_kobo)}
        </p>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <Badge tone={tillChannelTone(order.channel)}>
          {orderPaymentLabel(order)}
        </Badge>
        {order.buyer_type === 'staff' ? (
          <Badge tone="brand">Staff</Badge>
        ) : null}
        {order.needs_kitchen === false ? (
          <Badge
            tone="info"
            title="No food: hand it over at the counter. The kitchen does not get this order."
          >
            Counter only
          </Badge>
        ) : null}
      </div>

      <p className="mt-2 line-clamp-2 text-xs text-ink">
        {itemsSummary(order)}
      </p>
      <p className="mt-1 text-[11px] text-ink-muted">
        {formatDateTime(order.ordered_at)}
      </p>
      {order.ready_by &&
      (order.status === 'preparing' || order.status === 'pending') ? (
        <p className="mt-0.5 text-[11px] font-medium text-ink">
          Ready by{' '}
          {new Intl.DateTimeFormat('en-NG', {
            hour: '2-digit',
            minute: '2-digit',
          }).format(new Date(order.ready_by))}
          {order.prep_minutes ? ` · ${order.prep_minutes} min prep` : ''}
        </p>
      ) : null}

      <div className="mt-3 space-y-2">
        {order.status === 'awaiting_approval' ? (
          <Button
            type="button"
            className="h-9 w-full rounded-xl"
            disabled={busy}
            onClick={() => onStatusChange(order, 'preparing')}
          >
            {busy ? 'Confirming…' : 'Confirm payment'}
          </Button>
        ) : null}
        <Select
          label="Status"
          value={
            statusOptions.some((o) => o.value === order.status)
              ? order.status
              : statusOptions.some((o) => o.value === 'preparing') &&
                  order.status === 'pending'
                ? 'preparing'
                : (statusOptions[0]?.value ?? order.status)
          }
          options={statusOptions}
          onChange={(value) => {
            if (value !== order.status) onStatusChange(order, value)
          }}
          fullWidth
        />
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            className="h-9 min-w-0 flex-1 rounded-xl border border-border bg-canvas px-3 text-ink shadow-none hover:border-border-strong hover:bg-surface"
            onClick={() => onOpen(order)}
          >
            Details
          </Button>
          {showCancel ? (
            <Button
              type="button"
              variant="secondary"
              className="h-9 shrink-0 rounded-xl border border-danger/30 bg-danger-muted px-3 text-danger shadow-none hover:border-danger/50"
              disabled={busy}
              onClick={() => onCancelRequest(order)}
            >
              Cancel
            </Button>
          ) : null}
        </div>
      </div>
    </article>
  )
}
