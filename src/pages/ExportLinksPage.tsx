import { useEffect, useMemo, useState } from 'react'
import { Copy, Link2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ApiError } from '../api/client'
import {
  createExportLink,
  fetchExportLinks,
  revokeExportLink,
  type SalesExportLink,
} from '../api/exportLinks'
import { fetchKitchens, type Kitchen } from '../api/organisation'
import { emptyPageMeta, type PageMeta } from '../api/pagination'
import { EmptyState } from '../components/patterns/EmptyState'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { Pagination } from '../components/patterns/Pagination'
import {
  Badge,
  Button,
  DateRangeFilter,
  Select,
  type DateRangeValue,
} from '../components/ui'

const PAGE_SIZE = 20

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}

function isoDate(d: Date) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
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

function formatPeriod(row: SalesExportLink) {
  const from = row.day_from ?? row.day
  const to = row.day_to ?? row.day
  if (!from) return '—'
  if (!to || from === to) return from
  return `${from} → ${to}`
}

export function ExportLinksPage() {
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState<SalesExportLink[]>([])
  const [meta, setMeta] = useState<PageMeta>(emptyPageMeta(PAGE_SIZE))
  const [page, setPage] = useState(1)
  const [kitchens, setKitchens] = useState<Kitchen[]>([])
  const [kitchenId, setKitchenId] = useState('')
  const [dateRange, setDateRange] = useState<DateRangeValue>({ preset: 'today' })
  const [creating, setCreating] = useState(false)
  const [lastUrl, setLastUrl] = useState<string | null>(null)

  const bounds = useMemo(() => rangeBounds(dateRange), [dateRange])

  const kitchenOptions = useMemo(
    () => [
      { value: '', label: 'Select kitchen' },
      ...kitchens.map((kitchen) => ({
        value: kitchen.id,
        label: kitchen.name,
      })),
    ],
    [kitchens],
  )

  async function load() {
    setLoading(true)
    try {
      const result = await fetchExportLinks({ page, perPage: PAGE_SIZE })
      setRows(result.items)
      setMeta(result.meta)
    } catch (error) {
      toast.error('Could not load export links', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void fetchKitchens({ perPage: 100, active: true })
      .then((res) => {
        setKitchens(res.items)
        if (res.items.length === 1) {
          setKitchenId(res.items[0].id)
        }
      })
      .catch(() => setKitchens([]))
  }, [])

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  async function onCreate() {
    if (!kitchenId) {
      toast.error('Select a kitchen')
      return
    }
    setCreating(true)
    try {
      const res = await createExportLink({
        kitchen_uuid: kitchenId,
        day_from: bounds.from,
        day_to: bounds.to,
      })
      const url = res.data.public_url ?? null
      setLastUrl(url)
      if (url) {
        await navigator.clipboard.writeText(url).catch(() => undefined)
        toast.success('Link created and copied')
      } else {
        toast.success('Link created')
      }
      setPage(1)
      await load()
    } catch (error) {
      toast.error('Could not create link', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setCreating(false)
    }
  }

  async function onCopy(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Link copied')
    } catch {
      toast.error('Could not copy link')
    }
  }

  async function onRevoke(id: string) {
    try {
      await revokeExportLink(id)
      toast.success('Link revoked')
      await load()
    } catch (error) {
      toast.error('Could not revoke link', {
        description: errorMessage(error, 'Try again.'),
      })
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales exports"
        description="Share a kitchen sales summary for a day or date range. Recipients open a public page — no sign-in required."
      />

      <section className="rounded-2xl border border-border bg-surface shadow-sm">
        <div className="rounded-t-2xl border-b border-border bg-gradient-to-r from-brand-muted/80 to-transparent px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <Link2 className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-ink">Create share link</h2>
              <p className="text-xs text-ink-muted">
                Pick a kitchen and period, then copy the public URL.
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_auto]">
          <Select
            label="Kitchen"
            value={kitchenId}
            options={kitchenOptions}
            onChange={setKitchenId}
          />
          <div className="min-w-0">
            <p className="mb-1.5 text-xs font-medium text-ink-muted">Date range</p>
            <DateRangeFilter value={dateRange} onChange={setDateRange} />
            <p className="mt-1.5 text-xs text-ink-faint">
              {bounds.from === bounds.to
                ? bounds.from
                : `${bounds.from} → ${bounds.to}`}
            </p>
          </div>
          <div className="flex items-end">
            <Button
              type="button"
              className="h-10 w-full rounded-xl lg:min-w-[10.5rem]"
              disabled={creating || !kitchenId}
              onClick={() => void onCreate()}
            >
              {creating ? 'Creating…' : 'Create & copy'}
            </Button>
          </div>
        </div>

        {lastUrl ? (
          <div className="border-t border-border bg-canvas/60 px-5 py-3">
            <p className="text-xs font-medium text-ink-muted">Latest link</p>
            <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center">
              <a
                href={lastUrl}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 flex-1 truncate text-sm font-medium text-brand hover:underline"
              >
                {lastUrl}
              </a>
              <Button
                type="button"
                variant="secondary"
                className="h-9 shrink-0 rounded-xl px-3 text-xs"
                onClick={() => void onCopy(lastUrl)}
              >
                <Copy className="size-3.5" aria-hidden />
                Copy
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      {loading ? (
        <PageLoading label="Loading links…" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No export links"
          description="Create a link for a day or range to share a sales summary."
        />
      ) : (
        <>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium text-ink">
                    {formatPeriod(row)}
                    <span className="text-ink-muted">
                      {' '}
                      · {row.kitchen_name ?? 'Kitchen'}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {row.created_by_name ? `By ${row.created_by_name}` : 'Created'}
                    {row.expires_at
                      ? ` · expires ${new Date(row.expires_at).toLocaleString()}`
                      : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={row.active ? 'success' : 'neutral'}>
                    {row.active ? 'Active' : row.revoked_at ? 'Revoked' : 'Expired'}
                  </Badge>
                  {row.active && row.public_url ? (
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-9 rounded-xl px-3 text-xs"
                      onClick={() => void onCopy(row.public_url!)}
                    >
                      <Copy className="size-3.5" aria-hidden />
                      Copy link
                    </Button>
                  ) : null}
                  {row.active ? (
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-9 rounded-xl px-3 text-xs"
                      onClick={() => void onRevoke(row.id)}
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                      Revoke
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          <Pagination
            page={meta.currentPage}
            pageSize={meta.perPage}
            total={meta.total}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  )
}
