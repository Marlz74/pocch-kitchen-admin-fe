import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  fetchAuditActions,
  fetchAuditLogs,
  type AuditActionOption,
  type AuditLog,
} from '../api/audit'
import { DataTable, type DataTableColumn } from '../components/patterns/DataTable'
import { EmptyState } from '../components/patterns/EmptyState'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { Pagination } from '../components/patterns/Pagination'
import { ListPageSkeleton } from '../components/patterns/pageSkeletons'
import { Badge, Input, Select } from '../components/ui'
import { usePaginatedQuery } from '../hooks/usePaginatedQuery'
import { errorMessage } from '../lib/errors'

const PAGE_SIZE = 20

export function AuditLogsPage() {
  const [query, setQuery] = useState('')
  const [action, setAction] = useState('all')
  const [actions, setActions] = useState<AuditActionOption[]>([])

  const { rows, meta, loading, setPage } = usePaginatedQuery<AuditLog, { action: string }>({
    params: { action },
    search: query,
    perPage: PAGE_SIZE,
    fetchPage: ({ params, search, page, perPage, signal }) =>
      fetchAuditLogs({
        search: search || undefined,
        action: params.action === 'all' ? undefined : params.action,
        page,
        perPage,
        signal,
      }),
    onError: (error) =>
      toast.error('Could not load audit logs', {
        description: errorMessage(error, 'Try again.'),
      }),
  })

  useEffect(() => {
    void fetchAuditActions()
      .then(setActions)
      .catch(() => setActions([]))
  }, [])

  const columns = useMemo<DataTableColumn<AuditLog>[]>(
    () => [
      {
        id: 'when',
        header: 'When',
        cell: (row) =>
          row.created_at ? new Date(row.created_at).toLocaleString() : '—',
      },
      {
        id: 'action',
        header: 'Action',
        cell: (row) => (
          <div>
            <p className="font-medium text-ink">{row.action_label}</p>
            <p className="text-xs text-ink-muted">{row.action}</p>
          </div>
        ),
      },
      {
        id: 'actor',
        header: 'Actor',
        cell: (row) => (
          <div>
            <p className="font-medium text-ink">{row.actor_name ?? 'System'}</p>
            <p className="text-xs text-ink-muted">{row.actor_email ?? '—'}</p>
          </div>
        ),
      },
      {
        id: 'subject',
        header: 'Subject',
        cell: (row) => (
          <div>
            <Badge tone="neutral">{row.subject_type ?? '—'}</Badge>
            {row.kitchen_name ? (
              <p className="mt-1 text-xs text-ink-muted">{row.kitchen_name}</p>
            ) : null}
          </div>
        ),
      },
      {
        id: 'meta',
        header: 'Details',
        cell: (row) => {
          if (!row.meta || Object.keys(row.meta).length === 0) {
            return <span className="text-ink-muted">—</span>
          }
          const summary = Object.entries(row.meta)
            .slice(0, 3)
            .map(([key, value]) => `${key}: ${String(value)}`)
            .join(' · ')
          return (
            <p className="max-w-sm truncate text-sm text-ink-muted" title={summary}>
              {summary}
            </p>
          )
        },
      },
    ],
    [],
  )

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Audit logs"
        description="Append-only trail of sensitive admin and kitchen actions."
      />

      <div className="flex flex-wrap gap-3">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search actor, action…"
          className="max-w-xs"
        />
        <Select
          label="Action"
          value={action}
          options={[
            { value: 'all', label: 'All actions' },
            ...actions.map((item) => ({
              value: item.value,
              label: item.label,
            })),
          ]}
          onChange={setAction}
        />
      </div>

      {loading && rows.length === 0 ? (
        <PageLoading label="Loading audit log…">
          <ListPageSkeleton />
        </PageLoading>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No audit events yet"
          description="Sensitive actions such as grants, role changes, pricing edits, and order cancels will appear here."
        />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          getRowId={(row) => row.id}
          footer={
            <Pagination
              page={meta.currentPage}
              pageSize={meta.perPage}
              total={meta.total}
              onPageChange={setPage}
            />
          }
        />
      )}
    </div>
  )
}
