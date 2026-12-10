import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ApiError } from '../api/client'
import {
  fetchFinanceDashboard,
  fetchPaymentIssues,
  type FinanceSummary,
  type PaymentIssue,
  type WalletLiability,
} from '../api/finance'
import { verifyOrderPayment } from '../api/orders'
import { emptyPageMeta, type PageMeta } from '../api/pagination'
import { ConfirmDialog } from '../components/patterns/ConfirmDialog'
import { DataTable } from '../components/patterns/DataTable'
import { Drawer } from '../components/patterns/Drawer'
import { EmptyState } from '../components/patterns/EmptyState'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { Pagination } from '../components/patterns/Pagination'
import { ListPageSkeleton } from '../components/patterns/pageSkeletons'
import { StatCard } from '../components/patterns/StatCard'
import { Badge, Button, DateRangeFilter, Input, type DateRangeValue } from '../components/ui'
import { useMe } from '../context/Me'
import { useWorkspaceScope } from '../context/WorkspaceScope'
import { formatNaira } from '../lib/money'

function formatIssueTime(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}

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
  if (channel === 'pos') return 'POS'
  if (channel === 'wallet') return 'Wallet'
  return channel
}

/** Finance summary only surfaces till POS and staff wallet. */
function visibleSalesChannels(
  rows: FinanceSummary['sales_by_channel'],
): FinanceSummary['sales_by_channel'] {
  return rows.filter(
    (row) => row.channel === 'pos' || row.channel === 'wallet',
  )
}

export function FinancePage() {
  const { kitchenLabel, kitchenUuid } = useWorkspaceScope()
  const { hasPermission } = useMe()
  const canVerifyPayment = hasPermission('payments.verify')
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState<FinanceSummary | null>(null)
  const [liability, setLiability] = useState<WalletLiability | null>(null)
  const [dateRange, setDateRange] = useState<DateRangeValue>({ preset: 'month' })
  const [paymentIssues, setPaymentIssues] = useState<PaymentIssue[]>([])
  const [issuesMeta, setIssuesMeta] = useState<PageMeta>(emptyPageMeta(10))
  const [issuesPage, setIssuesPage] = useState(1)
  const [issuesQuery, setIssuesQuery] = useState('')
  const [debouncedIssuesQuery, setDebouncedIssuesQuery] = useState('')
  const [issuesLoading, setIssuesLoading] = useState(true)
  const [verifyBusyRef, setVerifyBusyRef] = useState<string | null>(null)
  const [detailIssue, setDetailIssue] = useState<PaymentIssue | null>(null)
  const [confirmIssue, setConfirmIssue] = useState<PaymentIssue | null>(null)

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedIssuesQuery(issuesQuery.trim()), 300)
    return () => window.clearTimeout(id)
  }, [issuesQuery])

  useEffect(() => {
    setIssuesPage(1)
  }, [debouncedIssuesQuery, kitchenUuid])

  async function load() {
    setLoading(true)
    try {
      const bounds = rangeBounds(dateRange)
      const result = await fetchFinanceDashboard({
        kitchen_uuid: kitchenUuid ?? undefined,
        from: bounds.from,
        to: bounds.to,
        page: 1,
        perPage: 5,
      })
      setSummary(result.summary)
      setLiability(result.liability)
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
  }, [kitchenUuid, dateRange])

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
      setConfirmIssue(null)
      setDetailIssue(null)
      toast.success(
        result.payment.status === 'success'
          ? issue.issue === 'pack_transfer_awaiting'
            ? 'Pack payment confirmed · staff notified'
            : 'Payment confirmed'
          : `Payment status: ${result.payment.status ?? 'unknown'}`,
      )
      await loadPaymentIssues()
      await load()
    } catch (error) {
      toast.error('Could not confirm payment', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setVerifyBusyRef(null)
    }
  }

  const stats = summary?.stats
  const awaitingApproval = stats?.awaiting_approval_count ?? 0
  const recentConfirmed = summary?.recent_confirmed_payments ?? []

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
            description={`Sales and money in · ${kitchenLabel}`}
            actions={
              <DateRangeFilter value={dateRange} onChange={setDateRange} />
            }
          />

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total sales"
              value={formatNaira(stats?.sales_kobo ?? 0)}
              hint={`${stats?.order_count ?? 0} paid orders in this period`}
            />
            <StatCard
              label="Staff discount"
              value={formatNaira(stats?.discount_kobo ?? 0)}
              hint="Discount given on staff orders"
            />
            <StatCard
              label="POS"
              value={formatNaira(stats?.pos_clearing_kobo ?? 0)}
              hint="POS clearing balance"
            />
            <StatCard
              label="Waiting approval"
              value={String(awaitingApproval)}
              hint={
                awaitingApproval > 0
                  ? 'Bank transfers staff marked as paid'
                  : 'No bank transfers waiting'
              }
            />
          </div>

          {awaitingApproval > 0 ? (
            <section className="rounded-xl border border-warn/30 bg-warn-muted/40 p-5 shadow-sm">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-ink">
                    {awaitingApproval} bank transfer
                    {awaitingApproval === 1 ? '' : 's'} need confirmation
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Confirm in Orders after you see the money in the kitchen
                    account.
                  </p>
                </div>
                <Link
                  to="/orders?tab=queue"
                  className="inline-flex h-10 items-center justify-center rounded-full bg-brand px-4 text-sm font-semibold text-white"
                >
                  Open order board
                </Link>
              </div>
            </section>
          ) : null}

          <section className="rounded-xl border border-border bg-surface p-5 shadow-md">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-ink">Payment issues</h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Pack transfers and payments that need a confirm or follow-up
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
                description="Pack transfers waiting for confirm will show here."
                className="mt-4 border-0 shadow-none"
              />
            ) : (
              <ul className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border">
                {paymentIssues.map((issue) => (
                  <li key={issue.payment.id}>
                    <button
                      type="button"
                      className="flex w-full cursor-pointer flex-col gap-2 px-4 py-3 text-left transition hover:bg-canvas/70 sm:flex-row sm:items-center sm:justify-between"
                      onClick={() => setDetailIssue(issue)}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-ink">
                            {issue.order?.order_number ??
                              issue.pack_name ??
                              'Payment'}
                          </p>
                          <Badge tone="warn">{issue.issue_label}</Badge>
                        </div>
                        <p className="mt-1 text-sm text-ink-muted">
                          {formatNaira(issue.payment.amount_kobo)}
                          {issue.staff_name ? ` · ${issue.staff_name}` : ''}
                          {issue.employee_number
                            ? ` · ID ${issue.employee_number}`
                            : ''}
                          {` · ${issue.payment.reference}`}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-brand sm:shrink-0">
                        View details
                      </span>
                    </button>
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
              <h2 className="text-sm font-semibold text-ink">How people paid</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Sales split by payment method for this period
              </p>
              <ul className="mt-4 space-y-3">
                {visibleSalesChannels(summary?.sales_by_channel ?? []).length ===
                0 ? (
                  <li className="text-sm text-ink-muted">No sales in this period.</li>
                ) : (
                  visibleSalesChannels(summary?.sales_by_channel ?? []).map(
                    (row) => (
                      <li
                        key={row.channel}
                        className="flex items-center justify-between gap-3 text-sm"
                      >
                        <span className="font-medium text-ink">
                          {channelLabel(row.channel)}
                        </span>
                        <span className="tabular-nums text-ink-muted">
                          {formatNaira(row.sales_kobo)} · {row.order_count}{' '}
                          {row.order_count === 1 ? 'order' : 'orders'}
                        </span>
                      </li>
                    ),
                  )
                )}
              </ul>

              <div className="mt-6 border-t border-border pt-4">
                <h3 className="text-sm font-semibold text-ink">
                  Recently confirmed transfers
                </h3>
                {recentConfirmed.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-muted">
                    Confirmed bank transfers will appear here.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
                    {recentConfirmed.map((row) => (
                      <li
                        key={row.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
                      >
                        <div>
                          <p className="font-medium text-ink">{row.order_number}</p>
                          <p className="text-xs text-ink-muted">
                            {row.staff_name ?? 'Staff'}
                            {row.verified_at
                              ? ` · ${new Date(row.verified_at).toLocaleString()}`
                              : ''}
                          </p>
                        </div>
                        <span className="tabular-nums font-medium text-ink">
                          {formatNaira(row.total_kobo)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section className="rounded-xl border border-border bg-surface p-5 shadow-md">
              <h2 className="text-sm font-semibold text-ink">Staff wallet credit</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Prepaid balance still on staff wallets
              </p>
              <p className="mt-4 text-2xl font-semibold tabular-nums text-ink">
                {formatNaira(liability?.wallets_sum_kobo ?? 0)}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Company grants this period:{' '}
                {formatNaira(stats?.grant_expense_kobo ?? 0)}
              </p>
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
                            <p className="font-medium text-ink">
                              {row.user_name || '—'}
                            </p>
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
                    minWidthClassName="min-w-[16rem]"
                    className="border-0 shadow-none"
                  />
                )}
              </div>
            </section>
          </div>
        </>
      )}

      <Drawer
        open={Boolean(detailIssue)}
        title={
          detailIssue?.pack_name ??
          detailIssue?.order?.order_number ??
          'Payment issue'
        }
        description={detailIssue?.issue_label}
        onClose={() => {
          if (!verifyBusyRef) setDetailIssue(null)
        }}
      >
        {detailIssue ? (
          <div className="space-y-5">
            <dl className="space-y-3 rounded-xl border border-border bg-canvas/50 px-4 py-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Name</dt>
                <dd className="font-medium text-ink text-right">
                  {detailIssue.staff_name ??
                    detailIssue.order?.customer_name ??
                    '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Staff ID</dt>
                <dd className="font-medium tabular-nums text-ink">
                  {detailIssue.employee_number ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Amount</dt>
                <dd className="font-semibold tabular-nums text-ink">
                  {formatNaira(detailIssue.payment.amount_kobo)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Time</dt>
                <dd className="font-medium text-ink text-right">
                  {formatIssueTime(
                    detailIssue.declared_at ??
                      detailIssue.payment.updated_at ??
                      detailIssue.payment.created_at,
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Status</dt>
                <dd className="font-medium text-ink text-right">
                  {detailIssue.status_label ?? detailIssue.issue_label}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Reference</dt>
                <dd className="break-all font-medium text-ink text-right">
                  {detailIssue.payment.reference}
                </dd>
              </div>
              {detailIssue.payment.gateway ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Gateway</dt>
                  <dd className="font-medium text-ink">
                    {detailIssue.payment.gateway}
                  </dd>
                </div>
              ) : null}
            </dl>

            <div className="flex flex-col gap-2">
              {canVerifyPayment ? (
                <Button
                  type="button"
                  className="h-11 w-full rounded-full"
                  disabled={verifyBusyRef === detailIssue.payment.reference}
                  onClick={() => setConfirmIssue(detailIssue)}
                >
                  {verifyBusyRef === detailIssue.payment.reference
                    ? 'Confirming…'
                    : detailIssue.issue === 'pack_transfer_awaiting'
                      ? 'Confirm payment'
                      : 'Verify payment'}
                </Button>
              ) : null}
              {detailIssue.order?.id ? (
                <Link
                  to={`/orders?focus=${detailIssue.order.id}`}
                  className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-surface text-sm font-semibold text-ink"
                  onClick={() => setDetailIssue(null)}
                >
                  Open order
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={Boolean(confirmIssue)}
        title="Confirm this payment?"
        description={
          confirmIssue ? (
            <>
              Confirm only if {formatNaira(confirmIssue.payment.amount_kobo)} for{' '}
              <strong>
                {confirmIssue.order?.order_number ??
                  confirmIssue.pack_name ??
                  confirmIssue.payment.reference}
              </strong>
              {confirmIssue.staff_name
                ? ` (${confirmIssue.staff_name}${
                    confirmIssue.employee_number
                      ? ` · ID ${confirmIssue.employee_number}`
                      : ''
                  })`
                : ''}{' '}
              is in the kitchen account. Staff will be notified when confirmed.
            </>
          ) : null
        }
        confirmLabel="Confirm payment"
        cancelLabel="Not yet"
        busy={verifyBusyRef === confirmIssue?.payment.reference}
        onCancel={() => {
          if (!verifyBusyRef) setConfirmIssue(null)
        }}
        onConfirm={() => {
          if (confirmIssue) void onVerifyIssue(confirmIssue)
        }}
      />
    </div>
  )
}
