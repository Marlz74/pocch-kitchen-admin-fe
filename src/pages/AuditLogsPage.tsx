import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ApiError } from '../api/client'
import {
  fetchAuditActions,
  fetchAuditLogs,
  type AuditActionOption,
  type AuditLog,
} from '../api/audit'
import { emptyPageMeta, type PageMeta } from '../api/pagination'
import { DataTable, type DataTableColumn } from '../components/patterns/DataTable'
import { EmptyState } from '../components/patterns/EmptyState'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { Pagination } from '../components/patterns/Pagination'
import { ListPageSkeleton } from '../components/patterns/pageSkeletons'
import { Badge, Input, Select } from '../components/ui'

const PAGE_SIZE = 20

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}

export function AuditLogsPage() {
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState<AuditLog[]>([])
  const [meta, setMeta] = useState<PageMeta>(emptyPageMeta(PAGE_SIZE))
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [action, setAction] = useState('all')
  const [actions, setActions] = useState<AuditActionOption[]>([])

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(id)
  }, [query])

  useEffect(() => {
    setPage(1)
  }, [debouncedQuery, action])

  useEffect(() => {
    void fetchAuditActions()
      .then(setActions)
      .catch(() => setActions([]))
  }, [])

  async function load() {
    setLoading(true)
    try {
      const result = await fetchAuditLogs({
        search: debouncedQuery || undefined,
        action: action === 'all' ? undefined : action,
        page,
        perPage: PAGE_SIZE,
      })
      setRows(result.items)
      setMeta(result.meta)
    } catch (error) {
      toast.error('Could not load audit logs', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, debouncedQuery, action])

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
