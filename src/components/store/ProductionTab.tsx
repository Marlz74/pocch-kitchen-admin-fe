import { useEffect, useState } from 'react'
import { Plus, Search, TriangleAlert, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { emptyPageMeta, type PageMeta } from '../../api/pagination'
import { BATCH_STATUS as STATUS_LABEL, fetchBatches, fetchStoreItems, qty, startBatch, type ProductionBatch, type StoreItem } from '../../api/store'
import { localIsoDate } from '../../lib/dates'
import { rangeBounds } from '../../lib/dateRange'
import { errorMessage } from '../../lib/errors'
import { DataTable, type DataTableColumn } from '../patterns/DataTable'
import { Drawer } from '../patterns/Drawer'
import { FormField } from '../patterns/FormField'
import { Pagination } from '../patterns/Pagination'
import { Badge, Button, DateRangeFilter, Input, Select, type DateRangeValue } from '../ui'
import { BatchDrawer } from './BatchDrawer'

const PAGE_SIZE = 15

/** Production batches: each cooking job and what came of it. */
export function ProductionTab({
  kitchenUuid,
  canProduce,
  canManage,
  initialStatus = 'all',
  initialRange = { preset: 'week' },
}: {
  kitchenUuid: string
  canProduce: boolean
  canManage: boolean
  /** Opens the list already filtered, e.g. 'open' from the reports. */
  initialStatus?: string
  initialRange?: DateRangeValue
}) {
  const [range, setRange] = useState<DateRangeValue>(initialRange)
  const [status, setStatus] = useState(initialStatus)
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<ProductionBatch[]>([])
  const [meta, setMeta] = useState<PageMeta>(emptyPageMeta(PAGE_SIZE))
  const [reload, setReload] = useState(0)
  const [loadedKey, setLoadedKey] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)

  const { from, to } = rangeBounds(range)
  const today = localIsoDate()
  const requestKey = [kitchenUuid, from, to, status, search, page, reload].join('|')
  const loading = loadedKey !== requestKey

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(query)
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let active = true
    fetchBatches({ kitchenUuid, from, to, status, search, page, perPage: PAGE_SIZE })
      .then((result) => {
        if (!active) return
        setRows(result.items)
        setMeta(result.meta)
      })
      .catch((error) => {
        if (active) toast.error('Could not load batches', { description: errorMessage(error, 'Try again.') })
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey)
      })
    return () => {
      active = false
    }
  }, [kitchenUuid, from, to, status, search, page, requestKey])

  const columns: DataTableColumn<ProductionBatch>[] = [
    {
      id: 'batch',
      header: 'Batch',
      cell: (batch) => (
        <div>
          <p className="font-medium text-ink">{batch.title}</p>
          <p className="text-xs text-ink-muted">
            {batch.number}
            {batch.opened_by ? ` · ${batch.opened_by}` : ''}
          </p>
        </div>
      ),
    },
    {
      id: 'day',
      header: 'Cooked',
      className: 'whitespace-nowrap',
      cell: (batch) =>
        new Date(`${batch.cooked_on}T12:00:00`).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' }),
    },
    {
      id: 'made',
      header: 'Made',
      cell: (batch) =>
        batch.outputs && batch.outputs.length > 0 ? (
          <span className="text-ink">{batch.outputs.map((o) => `${qty(o.produced)} ${o.item}`).join(', ')}</span>
        ) : (
          <span className="text-ink-faint">Not recorded yet</span>
        ),
    },
    {
      id: 'status',
      header: '',
      className: 'text-right',
      cell: (batch) => (
        <div className="flex justify-end gap-1.5">
          {batch.status === 'open' && batch.cooked_on < today ? (
            <Badge tone="warn" title="Started on an earlier day and not closed yet.">
              <TriangleAlert className="mr-1 inline size-3" aria-hidden />
              Still open
            </Badge>
          ) : null}
          <Badge tone={STATUS_LABEL[batch.status].tone}>{STATUS_LABEL[batch.status].label}</Badge>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" aria-hidden />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search batch, meal or dry stock…"
            className="h-10 rounded-full pl-10 shadow-sm"
            aria-label="Search batches"
          />
        </div>
        <DateRangeFilter
          value={range}
          onChange={(next) => {
            setRange(next)
            setPage(1)
          }}
        />
        <Select
          label="Show"
          value={status}
          options={[
            { value: 'all', label: 'All batches' },
            { value: 'open', label: 'Cooking' },
            { value: 'closed', label: 'Closed' },
            { value: 'voided', label: 'Voided' },
          ]}
          onChange={(value) => {
            setStatus(value)
            setPage(1)
          }}
        />
        {canProduce ? (
          <Button type="button" className="h-10 shrink-0 rounded-full px-4" onClick={() => setStarting(true)}>
            <Plus className="size-4" aria-hidden />
            New batch
          </Button>
        ) : null}
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(batch) => batch.id}
        onRowClick={(batch) => setOpenId(batch.id)}
        footer={
          rows.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">
              {loading ? 'Loading…' : search || status !== 'all' ? 'No batches match.' : 'No batches in this period.'}
            </p>
          ) : (
            <Pagination page={meta.currentPage} pageSize={meta.perPage} total={meta.total} onPageChange={setPage} />
          )
        }
      />

      {starting ? (
        <NewBatchDrawer
          kitchenUuid={kitchenUuid}
          onClose={() => setStarting(false)}
          onStarted={(batch) => {
            setStarting(false)
            setReload((n) => n + 1)
            setOpenId(batch.id)
          }}
        />
      ) : null}

      <BatchDrawer
        batchId={openId}
        kitchenUuid={kitchenUuid}
        canProduce={canProduce}
        canManage={canManage}
        onClose={() => setOpenId(null)}
        onChanged={() => setReload((n) => n + 1)}
      />
    </div>
  )
}

type Line = { key: number; itemId: string; taken: string }

function NewBatchDrawer({
  kitchenUuid,
  onClose,
  onStarted,
}: {
  kitchenUuid: string
  onClose: () => void
  onStarted: (batch: ProductionBatch) => void
}) {
  const [title, setTitle] = useState('')
  const [cookedOn, setCookedOn] = useState(localIsoDate())
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<Line[]>([{ key: 1, itemId: '', taken: '' }])
  const [items, setItems] = useState<StoreItem[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    fetchStoreItems({ kitchenUuid, activeOnly: true, perPage: 100 })
      .then((result) => {
        if (active) setItems(result.items)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [kitchenUuid])

  const filled = lines.filter((line) => line.itemId && Number(line.taken) > 0)
  const duplicate = new Set(filled.map((l) => l.itemId)).size !== filled.length

  async function start() {
    if (!title.trim()) {
      toast.error('Give the batch a name, e.g. “Jollof rice, morning”')
      return
    }
    setSaving(true)
    try {
      const batch = await startBatch(kitchenUuid, {
        title: title.trim(),
        cooked_on: cookedOn,
        notes: notes.trim() || undefined,
        inputs: filled.map((line) => ({ store_item_uuid: line.itemId, taken: Number(line.taken) })),
      })
      toast.success('Batch started', { description: `${batch.number} · ${batch.title}` })
      onStarted(batch)
    } catch (error) {
      toast.error('Could not start the batch', { description: errorMessage(error, 'Try again.') })
    } finally {
      setSaving(false)
    }
  }

  const options = items.map((item) => ({
    value: item.id,
    label: item.track_balance ? `${item.name} (${qty(item.on_hand)} ${item.unit} in store)` : `${item.name} (${item.unit})`,
  }))

  return (
    <Drawer open title="New production batch" description="Write down the dry stock you're taking from the store. You can add more later." onClose={onClose} widthClassName="max-w-2xl">
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
          <FormField label="What are you cooking?" htmlFor="batch-title" required>
            <Input id="batch-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Jollof rice, morning" className="h-10 rounded-xl" />
          </FormField>
          <FormField label="Day" htmlFor="batch-day">
            <Input id="batch-day" type="date" value={cookedOn} max={localIsoDate()} onChange={(e) => setCookedOn(e.target.value)} className="h-10 rounded-xl" />
          </FormField>
        </div>

        <div>
          <p className="text-sm font-medium text-ink">Dry stock taken from the store</p>
          {items.length === 0 ? (
            <p className="mt-2 text-xs text-ink-muted">No dry stock items yet. A store keeper adds them on the Dry stock tab.</p>
          ) : (
            <div className="mt-2 space-y-2">
              {lines.map((line, index) => {
                const unit = items.find((item) => item.id === line.itemId)?.unit
                return (
                  <div key={line.key} className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <Select
                        label={index === 0 ? 'Item' : ''}
                        value={line.itemId}
                        options={options}
                        placeholder="Choose…"
                        searchable={options.length > 8}
                        onChange={(value) => setLines((cur) => cur.map((l) => (l.key === line.key ? { ...l, itemId: value } : l)))}
                        fullWidth
                      />
                    </div>
                    <div className="w-32">
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        value={line.taken}
                        placeholder={unit ? `Taken (${unit})` : 'Taken'}
                        onChange={(e) => setLines((cur) => cur.map((l) => (l.key === line.key ? { ...l, taken: e.target.value } : l)))}
                        className="h-10 rounded-xl"
                        aria-label="Taken"
                      />
                    </div>
                    <button
                      type="button"
                      className="mb-1 rounded-lg p-2 text-ink-muted hover:bg-danger-muted hover:text-danger"
                      aria-label="Remove line"
                      onClick={() => setLines((cur) => (cur.length === 1 ? [{ key: line.key + 1, itemId: '', taken: '' }] : cur.filter((l) => l.key !== line.key)))}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                )
              })}
              <Button
                type="button"
                variant="ghost"
                className="h-9 rounded-xl px-3 font-semibold text-brand hover:text-brand-hover"
                onClick={() => setLines((cur) => [...cur, { key: Math.max(...cur.map((l) => l.key)) + 1, itemId: '', taken: '' }])}
              >
                <Plus className="size-4" aria-hidden />
                Another item
              </Button>
              {duplicate ? <p className="text-xs text-warn">The same item is listed twice; put the full amount on one line.</p> : null}
            </div>
          )}
        </div>

        <FormField label="Notes (optional)" htmlFor="batch-notes">
          <Input id="batch-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="h-10 rounded-xl" />
        </FormField>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" className="rounded-xl" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" className="rounded-xl" disabled={saving || duplicate} onClick={() => void start()}>
            {saving ? 'Starting…' : 'Start batch'}
          </Button>
        </div>
      </div>
    </Drawer>
  )
}
