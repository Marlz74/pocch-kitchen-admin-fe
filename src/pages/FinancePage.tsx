import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ApiError } from '../api/client'
import {
  fetchFinanceDashboard,
  fetchLedgerTypes,
  fetchPaymentIssues,
  type FinanceSummary,
  type LedgerTransaction,
  type LedgerTypeOption,
  type PaymentIssue,
  type WalletLiability,
} from '../api/finance'
import { verifyOrderPayment } from '../api/orders'
import { emptyPageMeta, type PageMeta } from '../api/pagination'
import { DataTable, type DataTableColumn } from '../components/patterns/DataTable'
import { EmptyState } from '../components/patterns/EmptyState'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { Pagination } from '../components/patterns/Pagination'
import { ListPageSkeleton } from '../components/patterns/pageSkeletons'
import { StatCard } from '../components/patterns/StatCard'
import { Badge, Button, DateRangeFilter, Input, Select, type DateRangeValue } from '../components/ui'
import { useMe } from '../context/Me'
import { useWorkspaceScope } from '../context/WorkspaceScope'
import { formatNaira } from '../lib/money'

const PAGE_SIZE = 20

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

function channelLabel(channel: string) {
  if (channel === 'cash') return 'Cash'
  if (channel === 'pos') return 'POS'
  return channel
}

function friendlyAccountLabel(name: string | null, code: string | null) {
  const source = name || code || 'Account'
  return source
    .replace(/^POS clearing/i, 'POS balance')
    .replace(/^Cash till/i, 'Cash balance')
    .replace(/^Sales —/i, 'Sales —')
    .replace(/POS_CLEARING_/i, 'POS balance · ')
    .replace(/CASH_TILL_/i, 'Cash balance · ')
    .replace(/SALES_/i, 'Sales · ')
    .replace(/STAFF_WALLET_LIABILITY/i, 'Staff wallets')
    .replace(/STAFF_MEAL_GRANT/i, 'Staff grants')
    .replace(/_/g, ' ')
}

function friendlyDescription(description: string | null) {
  if (!description) return '—'
  return description
    .replace(/^Till sale\s+/i, 'Counter sale ')
    .replace(/\((cash)\)/i, '· Cash')
    .replace(/\((pos)\)/i, '· POS')
}

export function FinancePage() {
  const { kitchen, kitchenLabel, kitchenUuid } = useWorkspaceScope()
  const { hasPermission } = useMe()
  const canVerifyPayment = hasPermission('payments.verify')
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState<FinanceSummary | null>(null)
  const [liability, setLiability] = useState<WalletLiability | null>(null)
  const [rows, setRows] = useState<LedgerTransaction[]>([])
  const [meta, setMeta] = useState<PageMeta>(emptyPageMeta(PAGE_SIZE))
  const [page, setPage] = useState(1)
  const [types, setTypes] = useState<LedgerTypeOption[]>([])
  const [type, setType] = useState('all')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [dateRange, setDateRange] = useState<DateRangeValue>({ preset: 'month' })
  const [paymentIssues, setPaymentIssues] = useState<PaymentIssue[]>([])
  const [issuesMeta, setIssuesMeta] = useState<PageMeta>(emptyPageMeta(10))
  const [issuesPage, setIssuesPage] = useState(1)
  const [issuesQuery, setIssuesQuery] = useState('')
  const [debouncedIssuesQuery, setDebouncedIssuesQuery] = useState('')
  const [issuesLoading, setIssuesLoading] = useState(true)
  const [verifyBusyRef, setVerifyBusyRef] = useState<string | null>(null)

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(id)
  }, [query])

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedIssuesQuery(issuesQuery.trim()), 300)
    return () => window.clearTimeout(id)
  }, [issuesQuery])

  useEffect(() => {
    setIssuesPage(1)
  }, [debouncedIssuesQuery, kitchenUuid])

  useEffect(() => {
    setPage(1)
  }, [kitchen, kitchenUuid, dateRange, type, debouncedQuery])

  useEffect(() => {
    void fetchLedgerTypes()
      .then(setTypes)
      .catch(() => setTypes([]))
  }, [])

  async function load() {
    setLoading(true)
    try {
      const bounds = rangeBounds(dateRange)
      const result = await fetchFinanceDashboard({
        kitchen_uuid: kitchenUuid ?? undefined,
        type: type === 'all' ? undefined : type,
        from: bounds.from,
        to: bounds.to,
        search: debouncedQuery || undefined,
        page,
        perPage: PAGE_SIZE,
      })
      setSummary(result.summary)
      setLiability(result.liability)
      setRows(result.transactions.items)
      setMeta(result.transactions.meta)
    } catch (error) {
      toast.error('Could not load finance', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kitchen, kitchenUuid, dateRange, page, type, debouncedQuery])

  async function loadPaymentIssues() {
    setIssuesLoading(true)
    try {
      const result = await fetchPaymentIssues({
        kitchen_uuid: kitchenUuid ?? undefined,
        search: debouncedIssuesQuery || undefined,
        page: issuesPage,
        perPage: 10,
      })
      setPaymentIssues(result.items)
      setIssuesMeta(result.meta)
    } catch (error) {
      toast.error('Could not load payment issues', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setIssuesLoading(false)
    }
  }

  useEffect(() => {
    void loadPaymentIssues()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kitchenUuid, issuesPage, debouncedIssuesQuery])

  async function onVerifyIssue(issue: PaymentIssue) {
    const reference = issue.payment.reference
    if (!reference) return
    setVerifyBusyRef(reference)
    try {
      const result = await verifyOrderPayment(reference)
      toast.success(
        result.payment.status === 'success'
          ? 'Payment confirmed with provider'
          : `Payment status: ${result.payment.status ?? 'unknown'}`,
      )
      await loadPaymentIssues()
    } catch (error) {
      toast.error('Could not verify payment', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setVerifyBusyRef(null)
    }
  }

  const columns = useMemo<DataTableColumn<LedgerTransaction>[]>(
    () => [
      {
        id: 'when',
        header: 'When',
        cell: (row) =>
          row.posted_at ? new Date(row.posted_at).toLocaleString() : '—',
      },
      {
        id: 'type',
        header: 'What happened',
        cell: (row) => (
          <div>
            <p className="font-medium text-ink">{row.type_label}</p>
            {row.order_number ? (
              <p className="text-xs text-ink-muted">{row.order_number}</p>
            ) : null}
          </div>
        ),
      },
      {
        id: 'description',
        header: 'Details',
        cell: (row) => (
          <p className="text-ink">{friendlyDescription(row.description)}</p>
        ),
      },
      {
        id: 'entries',
        header: 'Money movement',
        cell: (row) => (
          <ul className="space-y-0.5 text-xs">
            {row.entries.map((entry, index) => (
              <li key={`${row.id}-${index}`} className="tabular-nums text-ink-muted">
                <span className="font-medium text-ink">
                  {entry.direction === 'debit' ? 'In' : 'Out'}
                </span>{' '}
                {friendlyAccountLabel(entry.account_name, entry.account_code)} ·{' '}
                {formatNaira(entry.amount_kobo)}
              </li>
            ))}
          </ul>
        ),
      },
    ],
    [],
  )

  const stats = summary?.stats

  return (
    <div className="space-y-6 animate-fade">
      {loading && !summary ? (
        <PageLoading label="Loading finance…">
          <ListPageSkeleton />
        </PageLoading>
      ) : (
        <>
          <PageHeader
            title="Finance"
            description={`Sales, balances, and staff wallet funds · ${kitchenLabel}`}
            actions={
              <DateRangeFilter value={dateRange} onChange={setDateRange} />
            }
          />

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              label="Total sales"
              value={formatNaira(stats?.sales_kobo ?? 0)}
              hint={`${stats?.order_count ?? 0} confirmed orders in this period`}
            />
            <StatCard
              label="Recorded in books"
              value={formatNaira(stats?.ledger_sales_posted_kobo ?? 0)}
              hint="Sales posted to the ledger in this period"
            />
            <StatCard
              label="Cash balance"
              value={formatNaira(stats?.cash_till_kobo ?? 0)}
              hint="Lifetime cash till balance (all time)"
            />
            <StatCard
              label="POS balance"
              value={formatNaira(stats?.pos_clearing_kobo ?? 0)}
              hint="Lifetime POS clearing balance (all time)"
            />
            <StatCard
              label="Gateway clearing"
              value={formatNaira(stats?.gateway_clearing_kobo ?? 0)}
              hint="Paystack clearing balance (all time)"
            />
          </div>

          <section className="rounded-xl border border-border bg-surface p-5 shadow-md">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-ink">Payment issues</h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Gateway payments that need a verify or follow-up
                </p>
              </div>
              <Input
                value={issuesQuery}
                onChange={(event) => setIssuesQuery(event.target.value)}
                placeholder="Search order or reference…"
                className="w-56"
                aria-label="Search payment issues"
              />
            </div>

            {issuesLoading && paymentIssues.length === 0 ? (
              <p className="mt-4 text-sm text-ink-muted">Loading payment issues…</p>
            ) : paymentIssues.length === 0 ? (
              <EmptyState
                title="No payment issues"
                description="Stuck or overdue gateway payments will show here."
                className="mt-4 border-0 shadow-none"
              />
            ) : (
              <ul className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border">
                {paymentIssues.map((issue) => (
                  <li
                    key={issue.payment.id}
                    className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-ink">
                          {issue.order?.order_number ?? 'Order'}
                        </p>
                        <Badge tone="warn">{issue.issue_label}</Badge>
                        <Badge
                          tone={
                            issue.payment.status === 'success'
                              ? 'success'
                              : issue.payment.status === 'failed'
                                ? 'danger'
                                : 'neutral'
                          }
                          className="capitalize"
                        >
                          {issue.payment.status ?? 'unknown'}
                        </Badge>
                      </div>
                      <p className="mt-1 text-sm text-ink-muted">
                        {formatNaira(issue.payment.amount_kobo)}
                        {issue.payment.gateway ? ` · ${issue.payment.gateway}` : ''}
                        {` · ${issue.payment.reference}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {issue.order?.id ? (
                        <Link
                          to={`/orders?focus=${issue.order.id}`}
                          className="inline-flex h-9 items-center rounded-xl border border-border bg-canvas px-3 text-sm font-semibold text-ink hover:bg-surface"
                        >
                          Open order
                        </Link>
                      ) : null}
                      {canVerifyPayment ? (
                        <Button
                          type="button"
                          variant="secondary"
                          className="h-9 rounded-xl px-3 text-xs"
                          disabled={verifyBusyRef === issue.payment.reference}
                          onClick={() => void onVerifyIssue(issue)}
                        >
                          {verifyBusyRef === issue.payment.reference
                            ? 'Verifying…'
                            : 'Verify'}
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {issuesMeta.total > issuesMeta.perPage ? (
              <Pagination
                page={issuesMeta.currentPage}
                pageSize={issuesMeta.perPage}
                total={issuesMeta.total}
                onPageChange={setIssuesPage}
                className="mt-4"
              />
            ) : null}
          </section>

          <div className="grid gap-4 lg:grid-cols-3">
            <section className="rounded-xl border border-border bg-surface p-5 shadow-md lg:col-span-2">
              <h2 className="text-sm font-semibold text-ink">Staff wallet funds</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Prepaid credit still sitting on staff wallets
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <StatCard
                  label="In the books"
                  value={formatNaira(liability?.ledger_liability_kobo ?? 0)}
                  hint="Wallet liability in the ledger (all centres)"
                />
                <StatCard
                  label="On staff wallets"
                  value={formatNaira(liability?.wallets_sum_kobo ?? 0)}
                  hint="Sum of current staff wallet balances"
                />
                <StatCard
                  label="Difference"
                  value={formatNaira(liability?.variance_kobo ?? 0)}
                  hint="Should be ₦0 when books match wallets"
                />
              </div>
              <div className="mt-4">
                {(liability?.wallets.length ?? 0) === 0 ? (
                  <p className="text-sm text-ink-muted">
                    No staff currently hold wallet credit.
                  </p>
                ) : (
                  <DataTable
                    columns={[
                      {
                        id: 'staff',
                        header: 'Staff',
                        cell: (row) => (
                          <div>
                            <p className="font-medium text-ink">{row.user_name || '—'}</p>
                            <p className="text-xs text-ink-muted">
                              {row.employee_number ?? ''}
                            </p>
                          </div>
                        ),
                      },
                      {
                        id: 'balance',
                        header: 'Balance',
                        className: 'tabular-nums font-medium',
                        cell: (row) => formatNaira(row.balance_kobo),
                      },
                    ]}
                    rows={liability?.wallets ?? []}
                    getRowId={(row) => row.wallet_id}
                    minWidthClassName="min-w-[20rem]"
                    className="border-0 shadow-none"
                  />
                )}
              </div>
            </section>

            <section className="rounded-xl border border-border bg-surface p-5 shadow-md">
              <h2 className="text-sm font-semibold text-ink">How customers paid</h2>
              <p className="mt-0.5 text-xs text-ink-muted">Sales split by payment method</p>
              <ul className="mt-4 space-y-3">
                {(summary?.sales_by_channel.length ?? 0) === 0 ? (
                  <li className="text-sm text-ink-muted">No sales in this period.</li>
                ) : (
                  summary?.sales_by_channel.map((row) => (
                    <li key={row.channel} className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium text-ink">
                        {channelLabel(row.channel)}
                      </span>
                      <span className="tabular-nums text-ink-muted">
                        {formatNaira(row.sales_kobo)} · {row.order_count}{' '}
                        {row.order_count === 1 ? 'order' : 'orders'}
                      </span>
                    </li>
                  ))
                )}
              </ul>
              <div className="mt-6 border-t border-border pt-4">
                <p className="text-xs text-ink-muted">Company grants to staff</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-ink">
                  {formatNaira(stats?.grant_expense_kobo ?? 0)}
                </p>
              </div>
            </section>
          </div>

          <section className="rounded-xl border border-border bg-surface p-5 shadow-md">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-ink">Transaction history</h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Every sale and wallet grant recorded for this period
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search order number…"
                  className="w-56"
                />
                <Select
                  label="Type"
                  value={type}
                  onChange={setType}
                  options={[
                    { value: 'all', label: 'All types' },
                    ...types.map((item) => ({
                      value: item.value,
                      label: item.label,
                    })),
                  ]}
                />
              </div>
            </div>

            {rows.length === 0 ? (
              <EmptyState
                title="No transactions yet"
                description="Counter sales and staff wallet grants will show up here."
                className="mt-4 border-0 shadow-none"
              />
            ) : (
              <div className="mt-4">
                <DataTable
                  columns={columns}
                  rows={rows}
                  getRowId={(row) => row.id}
                  minWidthClassName="min-w-[40rem]"
                  className="border-0 shadow-none"
                />
                <Pagination
                  page={meta.currentPage}
                  pageSize={meta.perPage}
                  total={meta.total}
                  onPageChange={setPage}
                  className="mt-4"
                />
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
