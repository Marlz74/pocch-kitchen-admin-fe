import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import {
  fetchPublicSalesOrders,
  fetchPublicSalesSummary,
  type PublicSalesChannelRow,
  type PublicSalesOrder,
  type PublicSalesSummary,
} from '../api/exportLinks'
import { emptyPageMeta, type PageMeta } from '../api/pagination'
import { Pagination } from '../components/patterns/Pagination'
import { formatNaira } from '../lib/money'
import pocchIconBg from '../assets/favicon-bg.png'

const ORDERS_PAGE_SIZE = 25

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}

function formatLongDate(iso: string) {
  const date = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function periodLabel(summary: PublicSalesSummary) {
  if (!summary.is_range || summary.from === summary.to) {
    return formatLongDate(summary.from)
  }
  return `${formatLongDate(summary.from)} – ${formatLongDate(summary.to)}`
}

function channelShare(row: PublicSalesChannelRow, total: number) {
  if (total <= 0) return 0
  return Math.round((row.total_kobo / total) * 100)
}

export function PublicSalesSharePage() {
  const { token = '' } = useParams<{ token: string }>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<PublicSalesSummary | null>(null)
  const [orders, setOrders] = useState<PublicSalesOrder[]>([])
  const [ordersMeta, setOrdersMeta] = useState<PageMeta>(emptyPageMeta(ORDERS_PAGE_SIZE))
  const [ordersPage, setOrdersPage] = useState(1)
  const [ordersLoading, setOrdersLoading] = useState(false)

  useEffect(() => {
    if (!token) {
      setError('This share link is incomplete.')
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)
    setOrdersPage(1)

    void fetchPublicSalesSummary(token)
      .then((res) => {
        if (!cancelled) setSummary(res.data)
      })
      .catch((reason) => {
        if (!cancelled) {
          setSummary(null)
          setOrders([])
          setError(
            errorMessage(reason, 'This export link is invalid or has expired.'),
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [token])

  useEffect(() => {
    if (!token || !summary) return

    let cancelled = false
    setOrdersLoading(true)

    void fetchPublicSalesOrders(token, {
      page: ordersPage,
      perPage: ORDERS_PAGE_SIZE,
    })
      .then((result) => {
        if (cancelled) return
        setOrders(result.items)
        setOrdersMeta(result.meta)
      })
      .catch((reason) => {
        if (cancelled) return
        setOrders([])
        setError((current) =>
          current ??
          errorMessage(reason, 'Could not load orders for this export.'),
        )
      })
      .finally(() => {
        if (!cancelled) setOrdersLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [token, summary, ordersPage])

  const maxChannel = useMemo(() => {
    if (!summary?.by_channel.length) return 0
    return Math.max(...summary.by_channel.map((row) => row.total_kobo))
  }, [summary])

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,_color-mix(in_srgb,var(--brand)_18%,transparent),_transparent_70%)]"
        aria-hidden
      />

      <div className="relative mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <header className="mb-8 flex items-center gap-3 animate-rise">
          <img
            src={pocchIconBg}
            alt=""
            className="size-10 rounded-xl object-cover shadow-sm"
            aria-hidden
          />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
              POCCH Kitchen
            </p>
            <h1 className="text-lg font-semibold tracking-tight text-ink sm:text-xl">
              Sales summary
            </h1>
          </div>
        </header>

        {loading ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-28 rounded-2xl bg-surface shadow-sm" />
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="h-24 rounded-2xl bg-surface" />
              <div className="h-24 rounded-2xl bg-surface" />
              <div className="h-24 rounded-2xl bg-surface" />
            </div>
            <div className="h-56 rounded-2xl bg-surface" />
          </div>
        ) : error && !summary ? (
          <section className="rounded-2xl border border-border bg-surface p-8 text-center shadow-md animate-rise">
            <p className="text-sm font-semibold text-ink">Link unavailable</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-ink-muted">{error}</p>
          </section>
        ) : summary ? (
          <div className="space-y-5 animate-rise">
            <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-md">
              <div className="border-b border-border bg-gradient-to-br from-brand-muted via-surface to-surface px-5 py-6 sm:px-7">
                <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  {summary.kitchen?.code
                    ? `${summary.kitchen.code} · Kitchen`
                    : 'Kitchen'}
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                  {summary.kitchen?.name ?? 'Sales report'}
                </h2>
                <p className="mt-2 text-sm text-ink-muted">{periodLabel(summary)}</p>
              </div>

              <div className="grid gap-px bg-border sm:grid-cols-3">
                <Metric
                  label="Gross sales"
                  value={formatNaira(summary.gross_sales_kobo)}
                  emphasize
                />
                <Metric
                  label="Orders"
                  value={summary.orders_count.toLocaleString('en-NG')}
                />
                <Metric
                  label="Average order"
                  value={formatNaira(summary.average_order_kobo)}
                />
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
              <div className="mb-4 flex items-end justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-ink">By channel</h3>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Completed and in-progress sales in this period
                  </p>
                </div>
                {summary.by_channel.length > 0 ? (
                  <p className="text-xs text-ink-faint">
                    {summary.currency_code || 'NGN'}
                  </p>
                ) : null}
              </div>

              {summary.by_channel.length === 0 ? (
                <p className="rounded-xl bg-canvas px-4 py-8 text-center text-sm text-ink-muted">
                  No sales recorded for this period.
                </p>
              ) : (
                <ul className="space-y-4">
                  {summary.by_channel.map((row) => {
                    const pct = channelShare(row, summary.gross_sales_kobo)
                    const width =
                      maxChannel > 0
                        ? Math.max(6, Math.round((row.total_kobo / maxChannel) * 100))
                        : 0
                    return (
                      <li key={row.channel}>
                        <div className="mb-1.5 flex items-baseline justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">
                              {row.label}
                            </p>
                            <p className="text-xs text-ink-muted">
                              {row.count.toLocaleString('en-NG')}{' '}
                              {row.count === 1 ? 'order' : 'orders'}
                              {pct > 0 ? ` · ${pct}%` : ''}
                            </p>
                          </div>
                          <p className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                            {formatNaira(row.total_kobo)}
                          </p>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-canvas">
                          <div
                            className="h-full rounded-full bg-brand transition-[width] duration-500 ease-out"
                            style={{ width: `${width}%` }}
                          />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-ink">Orders</h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Processed orders with line items
                  {ordersMeta.total > 0
                    ? ` · ${ordersMeta.total.toLocaleString('en-NG')} total`
                    : ''}
                </p>
              </div>

              {ordersLoading && orders.length === 0 ? (
                <p className="rounded-xl bg-canvas px-4 py-8 text-center text-sm text-ink-muted">
                  Loading orders…
                </p>
              ) : orders.length === 0 ? (
                <p className="rounded-xl bg-canvas px-4 py-8 text-center text-sm text-ink-muted">
                  No orders in this period.
                </p>
              ) : (
                <>
                  <ul className={`space-y-4 ${ordersLoading ? 'opacity-60' : ''}`}>
                    {orders.map((order) => (
                      <li
                        key={order.id}
                        className="rounded-xl border border-border bg-canvas/50 px-4 py-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink">
                              {order.order_number}
                            </p>
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {order.channel_label}
                              {order.customer_name
                                ? ` · ${order.customer_name}`
                                : ''}
                              {order.ordered_at
                                ? ` · ${new Date(order.ordered_at).toLocaleString()}`
                                : ''}
                            </p>
                          </div>
                          <p className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                            {formatNaira(order.total_kobo)}
                          </p>
                        </div>
                        {order.items.length > 0 ? (
                          <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
                            {order.items.map((item, index) => (
                              <li
                                key={`${order.id}-${index}`}
                                className="flex items-baseline justify-between gap-3 text-sm"
                              >
                                <p className="min-w-0 text-ink">
                                  <span className="tabular-nums text-ink-muted">
                                    {item.quantity}×
                                  </span>{' '}
                                  {item.meal_name}
                                </p>
                                <p className="shrink-0 tabular-nums text-ink-muted">
                                  {formatNaira(item.line_total_kobo)}
                                </p>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  {ordersMeta.total > ordersMeta.perPage ? (
                    <Pagination
                      page={ordersMeta.currentPage}
                      pageSize={ordersMeta.perPage}
                      total={ordersMeta.total}
                      onPageChange={setOrdersPage}
                      className="mt-4 rounded-xl border border-border"
                    />
                  ) : null}
                </>
              )}
            </section>

            <footer className="flex flex-col gap-1 px-1 text-xs text-ink-faint sm:flex-row sm:items-center sm:justify-between">
              <p>
                Generated
                {summary.generated_at
                  ? ` ${new Date(summary.generated_at).toLocaleString()}`
                  : ''}
              </p>
              {summary.expires_at ? (
                <p>
                  Link expires {new Date(summary.expires_at).toLocaleString()}
                </p>
              ) : null}
            </footer>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function Metric({
  label,
  value,
  emphasize,
}: {
  label: string
  value: string
  emphasize?: boolean
}) {
  return (
    <div
      className={
        emphasize
          ? 'bg-brand-muted/50 px-5 py-5 sm:px-6'
          : 'bg-surface px-5 py-5 sm:px-6'
      }
    >
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-ink">
        {value}
      </p>
    </div>
  )
}
