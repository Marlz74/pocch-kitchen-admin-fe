import { useEffect, useMemo, useState } from 'react'
import { Download, LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '../components/patterns/PageHeader'
import { Pagination } from '../components/patterns/Pagination'
import { StatCard } from '../components/patterns/StatCard'
import {
  Badge,
  Button,
  DateRangeFilter,
  Skeleton,
  type DateRangeValue,
} from '../components/ui'
import { useWorkspaceScope } from '../context/WorkspaceScope'
import { cn } from '../lib/cn'

type OrderStatus = 'Delivered' | 'Preparing' | 'Paid'

type SampleOrder = {
  orderedAt: string
  id: string
  customer: string
  method: string
  total: string
  status: OrderStatus
}

const sampleOrders: SampleOrder[] = [
  {
    orderedAt: '02 Dec 2026 · 10:30 AM',
    id: '#1023',
    customer: 'John Doe',
    method: 'Cash',
    total: '₦15,000',
    status: 'Delivered',
  },
  {
    orderedAt: '02 Dec 2026 · 10:25 AM',
    id: '#1024',
    customer: 'Jane Smith',
    method: 'POS',
    total: '₦8,500',
    status: 'Preparing',
  },
  {
    orderedAt: '02 Dec 2026 · 10:20 AM',
    id: '#1025',
    customer: 'Mark Essien',
    method: 'Wallet',
    total: '₦22,000',
    status: 'Paid',
  },
  {
    orderedAt: '02 Dec 2026 · 10:12 AM',
    id: '#1026',
    customer: 'Amina Bello',
    method: 'Paystack',
    total: '₦11,200',
    status: 'Delivered',
  },
  {
    orderedAt: '02 Dec 2026 · 10:05 AM',
    id: '#1027',
    customer: 'Chidi Okafor',
    method: 'Cash',
    total: '₦6,800',
    status: 'Preparing',
  },
  {
    orderedAt: '01 Dec 2026 · 09:58 AM',
    id: '#1028',
    customer: 'Ngozi Eze',
    method: 'Wallet',
    total: '₦18,400',
    status: 'Paid',
  },
  {
    orderedAt: '01 Dec 2026 · 09:44 AM',
    id: '#1029',
    customer: 'Ibrahim Musa',
    method: 'POS',
    total: '₦9,150',
    status: 'Delivered',
  },
  {
    orderedAt: '01 Dec 2026 · 09:30 AM',
    id: '#1030',
    customer: 'Funke Ade',
    method: 'Paystack',
    total: '₦13,750',
    status: 'Paid',
  },
]

const attentionItems = [
  { id: 'refund-1021', label: 'Refund request — #1021', meta: 'Finance' },
  { id: 'ticket-late', label: 'Open ticket — late delivery', meta: 'Support' },
  { id: 'portions-jollof', label: 'Low portions — Jollof rice', meta: 'Menu' },
  { id: 'refund-1033', label: 'Refund request — #1033', meta: 'Finance' },
  { id: 'ticket-missing', label: 'Open ticket — missing item', meta: 'Support' },
  { id: 'portions-chicken', label: 'Low portions — Grilled chicken', meta: 'Menu' },
  { id: 'import-failed', label: 'Staff registry import needs review', meta: 'Users' },
  { id: 'pos-offline', label: 'POS terminal 2 offline', meta: 'Organisation' },
]

const salesBars = [42, 58, 36, 74, 61, 88, 52, 69]

const statusTone: Record<OrderStatus, 'success' | 'warn' | 'info'> = {
  Delivered: 'success',
  Preparing: 'warn',
  Paid: 'info',
}

const PAGE_SIZE = 4

function downloadOrdersCsv(orders: SampleOrder[]) {
  const header = ['Date & time', 'Order', 'Customer', 'Method', 'Total', 'Status']
  const rows = orders.map((order) => [
    order.orderedAt,
    order.id,
    order.customer,
    order.method,
    order.total,
    order.status,
  ])
  const csv = [header, ...rows]
    .map((row) =>
      row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','),
    )
    .join('\n')

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `kitchen-orders-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <div className="flex flex-col gap-4 sm:flex-row sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-9 w-44" rounded="lg" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-10 w-32" rounded="full" />
          <Skeleton className="h-10 w-32" rounded="full" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="rounded-xl border border-border bg-surface p-4 shadow-md"
          >
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-3 h-8 w-20" rounded="lg" />
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-4 shadow-md lg:col-span-2">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="mt-6 h-48 w-full" rounded="xl" />
        </div>
        <div className="rounded-xl border border-border bg-surface p-4 shadow-md">
          <Skeleton className="h-5 w-36" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-11 w-full" rounded="lg" />
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-surface p-4 shadow-md">
        <Skeleton className="h-5 w-32" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-10 w-full" rounded="lg" />
          ))}
        </div>
      </div>
    </div>
  )
}

function rangeDescription(range: DateRangeValue) {
  if (range.preset === 'today') return 'Today'
  if (range.preset === 'week') return 'This week'
  if (range.preset === 'month') return 'This month'
  if (range.from && range.to) return `${range.from} → ${range.to}`
  return 'Custom range'
}

export function DashboardPage() {
  const { branch, kitchen, kitchenLabel } = useWorkspaceScope()
  const [loading, setLoading] = useState(true)
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    preset: 'today',
  })
  const [page, setPage] = useState(1)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    const id = window.setTimeout(() => setLoading(false), 1200)
    return () => window.clearTimeout(id)
  }, [])

  useEffect(() => {
    setPage(1)
  }, [branch, kitchen, dateRange])

  const pageOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sampleOrders.slice(start, start + PAGE_SIZE)
  }, [page])

  async function handleExport() {
    if (exporting) return
    setExporting(true)
    try {
      // Sample delay — replace with real export API + blob response.
      await new Promise((resolve) => window.setTimeout(resolve, 1400))
      downloadOrdersCsv(sampleOrders)
      toast.success('Export ready', {
        description: 'Your CSV has been downloaded.',
      })
    } catch {
      toast.error('Export failed', {
        description: 'Try again in a moment.',
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="relative space-y-6 animate-fade">
      {loading ? (
        <>
          <DashboardSkeleton />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-8 flex items-center justify-center"
            role="status"
            aria-live="polite"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/95 px-4 py-2 text-sm text-ink-muted shadow-lg backdrop-blur">
              <LoaderCircle
                className="size-4 animate-spin text-brand"
                aria-hidden
              />
              Loading overview…
            </div>
          </div>
        </>
      ) : (
        <>
          <PageHeader
            title="Overview"
            description={`${rangeDescription(dateRange)} · ${kitchenLabel}`}
            actions={
              <>
                <DateRangeFilter value={dateRange} onChange={setDateRange} />
                <Button
                  type="button"
                  className="h-10 rounded-full px-4 shadow-md"
                  disabled={exporting}
                  aria-busy={exporting}
                  onClick={handleExport}
                >
                  {exporting ? (
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden
                    />
                  ) : (
                    <Download className="size-4" aria-hidden />
                  )}
                  {exporting ? 'Exporting…' : 'Export CSV'}
                </Button>
              </>
            }
          />

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Sales" value="₦2.4m" hint="All payment methods" />
            <StatCard label="Orders" value="186" hint="Paid in range" />
            <StatCard label="Staff discount" value="₦410k" hint="Subsidy given" />
            <StatCard
              label="Pending refunds"
              value="3"
              emphasize
              hint="Needs finance review"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <section className="rounded-xl border border-border bg-surface p-5 shadow-md lg:col-span-2">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-ink">Sales today</h2>
                <p className="text-xs text-ink-muted">Illustrative sample</p>
              </div>
              <div className="mt-6 flex h-48 items-end gap-2 sm:gap-3">
                {salesBars.map((height, index) => (
                  <div
                    key={index}
                    className="flex flex-1 flex-col items-center justify-end gap-2"
                  >
                    <div
                      className={cn(
                        'w-full rounded-t-md shadow-sm',
                        index % 4 === 0 && 'bg-brand',
                        index % 4 === 1 && 'bg-brand/70',
                        index % 4 === 2 && 'bg-brand/45',
                        index % 4 === 3 && 'bg-brand/25',
                      )}
                      style={{ height: `${height}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-4 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-brand" aria-hidden />
                  Cash
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-brand/70" aria-hidden />
                  POS
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-brand/45" aria-hidden />
                  Wallet
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-brand/25" aria-hidden />
                  Paystack
                </span>
              </div>
            </section>

            <section className="flex flex-col rounded-xl border border-border bg-surface p-5 shadow-md">
              <div className="flex shrink-0 items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-ink">Needs attention</h2>
                <span className="rounded-full bg-brand-muted px-2.5 py-0.5 text-xs font-semibold text-brand">
                  {attentionItems.length}
                </span>
              </div>
              <ul className="mt-4 max-h-[18.5rem] space-y-2 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]">
                {attentionItems.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="flex w-full cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left text-sm text-ink shadow-sm transition-[border-color,background-color,transform] hover:-translate-y-px hover:border-brand/30 hover:bg-brand-muted/50 hover:shadow-md"
                      onClick={() =>
                        toast.warning('Open from work queue', {
                          description: item.label,
                        })
                      }
                    >
                      <span
                        className="mt-1.5 size-2 shrink-0 rounded-full bg-brand"
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{item.label}</span>
                        <span className="mt-0.5 block text-xs text-ink-muted">
                          {item.meta}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-md">
            <div className="border-b border-border px-5 py-4">
              <h2 className="text-sm font-semibold text-ink">Recent orders</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <thead className="bg-table-head text-ink-muted">
                  <tr className="border-b border-border">
                    <th className="px-5 py-3 font-semibold">Date & time</th>
                    <th className="px-5 py-3 font-semibold">Order</th>
                    <th className="px-5 py-3 font-semibold">Customer</th>
                    <th className="px-5 py-3 font-semibold">Method</th>
                    <th className="px-5 py-3 font-semibold">Total</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pageOrders.map((order, index) => (
                    <tr
                      key={order.id}
                      className={cn(
                        'border-t border-border/70 text-ink transition-colors hover:bg-brand-muted/40',
                        index % 2 === 1 ? 'bg-canvas/70' : 'bg-surface',
                      )}
                    >
                      <td className="whitespace-nowrap px-5 py-3 text-ink-muted">
                        {order.orderedAt}
                      </td>
                      <td className="px-5 py-3 font-medium">{order.id}</td>
                      <td className="px-5 py-3">{order.customer}</td>
                      <td className="px-5 py-3 text-ink-muted">{order.method}</td>
                      <td className="px-5 py-3 font-medium">{order.total}</td>
                      <td className="px-5 py-3">
                        <Badge tone={statusTone[order.status]}>
                          {order.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={sampleOrders.length}
              onPageChange={setPage}
            />
          </section>
        </>
      )}
    </div>
  )
}
