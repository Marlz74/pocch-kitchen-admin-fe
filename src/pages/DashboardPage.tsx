import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ApiError } from '../api/client'
import {
  fetchOverview,
  type Overview,
  type OverviewOrder,
} from '../api/overview'
import { DataTable, type DataTableColumn } from '../components/patterns/DataTable'
import { EmptyState } from '../components/patterns/EmptyState'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { DashboardPageSkeleton } from '../components/patterns/pageSkeletons'
import { SalesChart } from '../components/patterns/SalesChart'
import { StatCard } from '../components/patterns/StatCard'
import { Badge, DateRangeFilter, type DateRangeValue } from '../components/ui'
import { useWorkspaceScope } from '../context/WorkspaceScope'
import { formatNaira } from '../lib/money'

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10)
}

function rangeBounds(range: DateRangeValue): { from: string; to: string } {
  const today = new Date()
  if (range.preset === 'custom' && range.from && range.to) {
    return { from: range.from, to: range.to }
  }
  if (range.preset === 'week') {
    const start = new Date(today)
    const day = start.getDay()
    const diff = day === 0 ? 6 : day - 1
    start.setDate(start.getDate() - diff)
    return { from: isoDate(start), to: isoDate(today) }
  }
  if (range.preset === 'month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1)
    return { from: isoDate(start), to: isoDate(today) }
  }
  return { from: isoDate(today), to: isoDate(today) }
}

function rangeDescription(range: DateRangeValue) {
  if (range.preset === 'today') return 'Today'
  if (range.preset === 'week') return 'This week'
  if (range.preset === 'month') return 'This month'
  if (range.from && range.to) return `${range.from} → ${range.to}`
  return 'Custom range'
}

function statusTone(
  status: string,
): 'success' | 'warn' | 'info' | 'neutral' | 'danger' {
  if (status === 'completed') return 'success'
  if (status === 'cancelled') return 'danger'
  if (status === 'preparing' || status === 'ready') return 'warn'
  return 'info'
}

function channelLabel(channel: string) {
  if (channel === 'cash') return 'Cash'
  if (channel === 'pos') return 'Card / POS'
  if (channel === 'wallet') return 'Wallet'
  if (channel === 'gateway') return 'Card / transfer'
  return channel
}

export function DashboardPage() {
  const { kitchen, kitchenLabel, kitchenUuid } = useWorkspaceScope()
  const [loading, setLoading] = useState(true)
  const [overview, setOverview] = useState<Overview | null>(null)
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    preset: 'today',
  })

  async function load() {
    setLoading(true)
    try {
      const bounds = rangeBounds(dateRange)
      const result = await fetchOverview({
        kitchen_uuid: kitchenUuid ?? undefined,
        from: bounds.from,
        to: bounds.to,
      })
      setOverview(result)
    } catch (error) {
      toast.error('Could not load overview', {
        description: errorMessage(error, 'Try again.'),
      })
      setOverview(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kitchen, kitchenUuid, dateRange])

  const orderColumns = useMemo<DataTableColumn<OverviewOrder>[]>(
    () => [
      {
        id: 'when',
        header: 'When',
        cell: (order) =>
          order.ordered_at
            ? new Date(order.ordered_at).toLocaleString()
            : '—',
      },
      {
        id: 'order',
        header: 'Order',
        cell: (order) => (
          <div>
            <p className="font-medium text-ink">{order.order_number}</p>
            <p className="text-xs text-ink-muted">
              {order.customer_name ?? 'Walk-in'}
            </p>
          </div>
        ),
      },
      {
        id: 'channel',
        header: 'Channel',
        cell: (order) => channelLabel(order.channel),
      },
      {
        id: 'total',
        header: 'Total',
        className: 'tabular-nums font-medium',
        cell: (order) => formatNaira(order.total_kobo),
      },
      {
        id: 'status',
        header: 'Status',
        cell: (order) => (
          <Badge tone={statusTone(order.status)}>{order.status}</Badge>
        ),
      },
    ],
    [],
  )

  const attention = overview?.attention.low_portions ?? []
  const series = overview?.sales_series ?? []
  const channels = overview?.sales_by_channel ?? []

  return (
    <div className="space-y-6 animate-fade">
      {loading && !overview ? (
        <PageLoading label="Loading overview…" chipClassName="bottom-8 top-auto">
          <DashboardPageSkeleton />
        </PageLoading>
      ) : (
        <>
          <PageHeader
            title="Overview"
            description={`${rangeDescription(dateRange)} · ${kitchenLabel}`}
            actions={
              <DateRangeFilter value={dateRange} onChange={setDateRange} />
            }
          />

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Sales"
              value={formatNaira(overview?.stats.sales_kobo ?? 0)}
              hint="Excludes cancelled"
            />
            <StatCard
              label="Orders"
              value={String(overview?.stats.order_count ?? 0)}
              hint={`${overview?.stats.active_orders ?? 0} active now`}
            />
            <StatCard
              label="Staff discount"
              value={formatNaira(overview?.stats.discount_kobo ?? 0)}
              hint="Subsidy in range"
            />
            <StatCard
              label="Grants today"
              value={String(overview?.stats.grants_today ?? 0)}
              hint="Company wallet grants"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-3 lg:col-span-2">
              <SalesChart
                series={series}
                rangeLabel={rangeDescription(dateRange)}
              />
              <div className="flex flex-wrap gap-4 rounded-xl border border-border bg-surface px-5 py-3 text-xs text-ink-muted shadow-md">
                <span className="font-medium text-ink">By channel</span>
                {channels.length === 0 ? (
                  <span>No paid orders in this range.</span>
                ) : (
                  channels.map((row) => (
                    <span key={row.channel} className="inline-flex items-center gap-1.5">
                      <span className="font-medium text-ink">
                        {channelLabel(row.channel)}
                      </span>
                      {formatNaira(row.sales_kobo)} · {row.order_count} orders
                    </span>
                  ))
                )}
              </div>
            </div>

            <section className="flex flex-col rounded-xl border border-border bg-surface p-5 shadow-md">
              <div className="flex shrink-0 items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-ink">Needs attention</h2>
                <span className="rounded-full bg-brand-muted px-2.5 py-0.5 text-xs font-semibold text-brand">
                  {attention.length}
                </span>
              </div>
              {attention.length === 0 ? (
                <p className="mt-4 text-sm text-ink-muted">
                  No low-portion meals on today’s board.
                </p>
              ) : (
                <ul className="mt-4 max-h-[18.5rem] space-y-2 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]">
                  {attention.map((item) => (
                    <li key={`${item.meal_id}-${item.portions_remaining}`}>
                      <Link
                        to="/menu"
                        className="flex w-full items-start gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left text-sm text-ink shadow-sm transition hover:border-brand/30 hover:bg-brand-muted/50"
                      >
                        <span
                          className="mt-1.5 size-2 shrink-0 rounded-full bg-brand"
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">
                            Low portions — {item.meal_name}
                          </span>
                          <span className="mt-0.5 block text-xs text-ink-muted">
                            {item.portions_remaining} left
                            {item.kitchen_name ? ` · ${item.kitchen_name}` : ''}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="rounded-xl border border-border bg-surface p-5 shadow-md">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-ink">Recent orders</h2>
              <Link
                to="/orders"
                className="text-xs font-semibold text-brand hover:underline"
              >
                Open queue
              </Link>
            </div>
            {(overview?.recent_orders.length ?? 0) === 0 ? (
              <EmptyState
                title="No orders in range"
                description="Counter sales and staff orders will show here."
                className="mt-4 border-0 shadow-none"
              />
            ) : (
              <div className="mt-4">
                <DataTable
                  columns={orderColumns}
                  rows={overview?.recent_orders ?? []}
                  getRowId={(row) => row.id}
                  minWidthClassName="min-w-[32rem]"
                  className="border-0 shadow-none"
                />
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
