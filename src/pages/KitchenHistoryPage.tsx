import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChefHat, Search } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  fetchKitchenHistory,
  fetchKitchenSummary,
  type KitchenHistoryRow,
  type KitchenSummary,
} from '../api/kitchenReports'
import { emptyPageMeta, type PageMeta } from '../api/pagination'
import { DataTable, type DataTableColumn } from '../components/patterns/DataTable'
import { EmptyState } from '../components/patterns/EmptyState'
import { PageHeader } from '../components/patterns/PageHeader'
import { Pagination } from '../components/patterns/Pagination'
import { StatCard } from '../components/patterns/StatCard'
import { Badge, DateRangeFilter, Input, type DateRangeValue } from '../components/ui'
import { useMe } from '../context/Me'
import { useWorkspaceScope } from '../context/WorkspaceScope'
import { rangeBounds, rangeDescription } from '../lib/dateRange'
import { errorMessage } from '../lib/errors'

const PAGE_SIZE = 15

function clock(iso: string | null): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('en-NG', { hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  )
}

function dayAndClock(iso: string | null): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('en-NG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

function shortDate(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-NG', {
    month: 'short',
    day: 'numeric',
  })
}

function minutes(value: number | null): string {
  if (value === null) return '—'
  if (value < 60) return `${value} min`
  const h = Math.floor(value / 60)
  const m = value % 60
  return m ? `${h} h ${m} min` : `${h} h`
}

const columns: DataTableColumn<KitchenHistoryRow>[] = [
  {
    id: 'order',
    header: 'Order',
    cell: (row) => (
      <div>
        <p className="font-medium text-ink">{row.order_number}</p>
        <p className="text-xs text-ink-muted">{row.customer_name || 'Walk-in'}</p>
      </div>
    ),
  },
  {
    id: 'food',
    header: 'Food',
    cell: (row) => (
      <span className="text-ink">
        {row.items.map((item) => `${item.quantity}× ${item.meal_name}`).join(', ')}
      </span>
    ),
  },
  {
    id: 'started',
    header: 'Started',
    className: 'tabular-nums whitespace-nowrap',
    cell: (row) => dayAndClock(row.preparing_at),
  },
  {
    id: 'ready',
    header: 'Ready',
    className: 'tabular-nums whitespace-nowrap',
    cell: (row) => (
      <div>
        <p>{clock(row.ready_at)}</p>
        <p className="text-xs text-ink-muted">due {clock(row.ready_by)}</p>
      </div>
    ),
  },
  {
    id: 'took',
    header: 'Took',
    className: 'tabular-nums whitespace-nowrap',
    cell: (row) => minutes(row.prep_minutes_taken),
  },
  {
    id: 'on_time',
    header: '',
    cell: (row) =>
      row.on_time ? <Badge tone="success">On time</Badge> : <Badge tone="warn">Late</Badge>,
  },
]

/**
 * What the kitchen team prepared: numbers for the team, the busiest meals,
 * and every order they finished. No money is shown here.
 */
export function KitchenHistoryPage() {
  const { kitchenUuid, kitchenLabel } = useWorkspaceScope()
  const { hasPermission } = useMe()
  const [range, setRange] = useState<DateRangeValue>({ preset: 'today' })
  const [summary, setSummary] = useState<KitchenSummary | null>(null)
  const [summaryError, setSummaryError] = useState<string | null>(null)
  const [rows, setRows] = useState<KitchenHistoryRow[]>([])
  const [meta, setMeta] = useState<PageMeta>(emptyPageMeta(PAGE_SIZE))
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const { from, to } = rangeBounds(range)
  // Still loading until the answer for this exact request comes back.
  const requestKey = [kitchenUuid, from, to, search, page].join('|')
  const [loadedKey, setLoadedKey] = useState('')
  const loadingRows = loadedKey !== requestKey

  // Wait for typing to pause before searching.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(query)
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    if (!kitchenUuid) return
    let active = true
    fetchKitchenSummary({ kitchen_uuid: kitchenUuid, from, to })
      .then((result) => {
        if (!active) return
        setSummary(result)
        setSummaryError(null)
      })
      .catch((error) => {
        if (active) setSummaryError(errorMessage(error, 'Could not load the numbers.'))
      })
    return () => {
      active = false
    }
  }, [kitchenUuid, from, to])

  useEffect(() => {
    if (!kitchenUuid) return
    let active = true
    fetchKitchenHistory({ kitchen_uuid: kitchenUuid, from, to, search, page, perPage: PAGE_SIZE })
      .then((result) => {
        if (!active) return
        setRows(result.items)
        setMeta(result.meta)
      })
      .catch(() => {
        if (active) setRows([])
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey)
      })
    return () => {
      active = false
    }
  }, [kitchenUuid, from, to, search, page, requestKey])

  const periodLabel = rangeDescription(range)

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Kitchen history"
        description={`${kitchenLabel}: what the kitchen team prepared, and how quickly.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DateRangeFilter
              value={range}
              onChange={(next) => {
                setRange(next)
                setPage(1)
              }}
            />
            {hasPermission('orders.kitchen') ? (
              <Link
                to="/kitchen"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-semibold text-ink shadow-sm hover:bg-canvas"
              >
                <ChefHat className="size-4" aria-hidden />
                Kitchen screen
              </Link>
            ) : null}
          </div>
        }
      />

      {!kitchenUuid ? (
        <EmptyState
          title="No kitchen chosen"
          description="Pick a kitchen at the top of the page to see its history."
        />
      ) : (
        <>
          {summaryError ? (
            <p className="rounded-xl border border-danger/30 bg-danger-muted px-4 py-3 text-sm text-danger">
              {summaryError}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Orders prepared"
              value={summary?.orders_prepared ?? '—'}
              hint={
                summary && summary.cooking_now > 0
                  ? `${summary.cooking_now} cooking now`
                  : periodLabel
              }
              emphasize
            />
            <StatCard
              label="Food portions"
              value={summary?.portions_prepared ?? '—'}
              hint="Plates of food sent out"
            />
            <StatCard
              label="Ready on time"
              value={summary?.on_time_percent != null ? `${summary.on_time_percent}%` : '—'}
              hint={summary ? `${summary.on_time} on time · ${summary.late} late` : undefined}
            />
            <StatCard
              label="Average cooking time"
              value={minutes(summary?.average_prep_minutes ?? null)}
              hint="From start to ready"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <section className="rounded-xl border border-border bg-surface p-5 shadow-md lg:col-span-2">
              <h2 className="text-sm font-semibold text-ink">Orders by day</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Ready on time and late · {periodLabel}
              </p>
              {!summary || summary.orders_prepared === 0 ? (
                <p className="mt-8 text-sm text-ink-muted">Nothing prepared in this period yet.</p>
              ) : (
                <div className="mt-4 h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={summary.days.map((day) => ({
                        label: shortDate(day.date),
                        onTime: day.orders - day.late,
                        late: day.late,
                      }))}
                      margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
                    >
                      <CartesianGrid vertical={false} stroke="#ececec" />
                      <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: '#737373', fontSize: 11 }}
                        interval={summary.days.length > 10 ? 'preserveStartEnd' : 0}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        width={32}
                        allowDecimals={false}
                        tick={{ fill: '#737373', fontSize: 11 }}
                      />
                      <Tooltip cursor={{ fill: 'rgba(244, 60, 135, 0.08)' }} />
                      <Bar dataKey="onTime" name="On time" stackId="a" fill="#f43c87" maxBarSize={40} />
                      <Bar
                        dataKey="late"
                        name="Late"
                        stackId="a"
                        fill="#f59e0b"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={40}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-border bg-surface p-5 shadow-md">
              <h2 className="text-sm font-semibold text-ink">Most prepared</h2>
              <p className="mt-0.5 text-xs text-ink-muted">Portions · {periodLabel}</p>
              {!summary || summary.top_meals.length === 0 ? (
                <p className="mt-8 text-sm text-ink-muted">Nothing yet.</p>
              ) : (
                <ol className="mt-4 space-y-2.5">
                  {summary.top_meals.map((meal) => {
                    const top = summary.top_meals[0]?.portions || 1
                    return (
                      <li key={meal.meal_name}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="min-w-0 truncate text-ink">{meal.meal_name}</span>
                          <span className="tabular-nums font-medium text-ink">{meal.portions}</span>
                        </div>
                        <div className="mt-1 h-1.5 rounded-full bg-canvas">
                          <div
                            className="h-1.5 rounded-full bg-brand"
                            style={{ width: `${Math.max(4, (meal.portions / top) * 100)}%` }}
                          />
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </section>
          </div>

          <DataTable
            header={
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-ink">Prepared orders</h2>
                  <p className="text-xs text-ink-muted">Food only, newest first</p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint"
                    aria-hidden
                  />
                  <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search order, name or meal…"
                    className="h-10 rounded-full pl-10 shadow-sm"
                    aria-label="Search prepared orders"
                  />
                </div>
              </div>
            }
            columns={columns}
            rows={rows}
            getRowId={(row) => row.id}
            footer={
              rows.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-ink-muted">
                  {loadingRows
                    ? 'Loading…'
                    : search
                      ? 'No prepared orders match your search.'
                      : 'No orders prepared in this period yet.'}
                </p>
              ) : (
                <Pagination
                  page={meta.currentPage}
                  pageSize={meta.perPage}
                  total={meta.total}
                  onPageChange={setPage}
                />
              )
            }
          />
        </>
      )}
    </div>
  )
}
