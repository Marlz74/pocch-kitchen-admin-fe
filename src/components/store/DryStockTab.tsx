import { useEffect, useState } from 'react'
import { History, PackagePlus, Pencil, Plus, Ruler, Search, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { emptyPageMeta, type PageMeta } from '../../api/pagination'
import {
  STORE_CATEGORIES,
  STORE_UNITS,
  categoryLabel,
  createStoreItem,
  fetchStoreItems,
  fetchStoreMovements,
  qty,
  storeItemAction,
  updateStoreItem,
  type StoreAction,
  type StoreItem,
  type StoreMovement,
} from '../../api/store'
import { errorMessage } from '../../lib/errors'
import { ConfirmDialog } from '../patterns/ConfirmDialog'
import { DataTable, type DataTableColumn } from '../patterns/DataTable'
import { Drawer } from '../patterns/Drawer'
import { FormField } from '../patterns/FormField'
import { Pagination } from '../patterns/Pagination'
import { Badge, Button, Checkbox, Input, Select, Switch } from '../ui'

const PAGE_SIZE = 20

const ACTION_COPY: Record<StoreAction, { title: string; label: string; confirm: string; reason: string; reasonRequired: boolean }> = {
  receive: {
    title: 'Record a delivery',
    label: 'How much came in',
    confirm: 'Add to store',
    reason: 'Supplier or note (optional)',
    reasonRequired: false,
  },
  damage: {
    title: 'Record damage in the store',
    label: 'How much was lost',
    confirm: 'Record damage',
    reason: 'What happened (expired, pests, spilled…)',
    reasonRequired: true,
  },
  count: {
    title: 'Stock count',
    label: 'How much is on the shelf now',
    confirm: 'Save count',
    reason: 'Note (optional)',
    reasonRequired: false,
  },
}

const DONE: Record<StoreAction, string> = {
  receive: 'Delivery recorded',
  damage: 'Damage recorded',
  count: 'Stock count saved',
}

function formatWhen(iso: string) {
  return new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** Dry stock: what the kitchen store holds, deliveries, damage and counts. */
export function DryStockTab({
  kitchenUuid,
  canManage,
  initialLowOnly = false,
}: {
  kitchenUuid: string
  canManage: boolean
  /** Opens the list showing only items running low, e.g. from the reports. */
  initialLowOnly?: boolean
}) {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [lowOnly, setLowOnly] = useState(initialLowOnly)
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<StoreItem[]>([])
  const [meta, setMeta] = useState<PageMeta>(emptyPageMeta(PAGE_SIZE))
  const [reload, setReload] = useState(0)
  const [loadedKey, setLoadedKey] = useState('')
  const [editing, setEditing] = useState<StoreItem | 'new' | null>(null)
  const [action, setAction] = useState<{ item: StoreItem; kind: StoreAction } | null>(null)
  const [history, setHistory] = useState<StoreItem | null>(null)

  const requestKey = [kitchenUuid, search, category, lowOnly, page, reload].join('|')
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
    fetchStoreItems({ kitchenUuid, search, category, lowOnly, page, perPage: PAGE_SIZE })
      .then((result) => {
        if (!active) return
        setRows(result.items)
        setMeta(result.meta)
      })
      .catch((error) => {
        if (active) toast.error('Could not load the store', { description: errorMessage(error, 'Try again.') })
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey)
      })
    return () => {
      active = false
    }
  }, [kitchenUuid, search, category, lowOnly, page, requestKey])

  const refresh = () => setReload((n) => n + 1)

  const columns: DataTableColumn<StoreItem>[] = [
    {
      id: 'item',
      header: 'Item',
      cell: (item) => (
        <div>
          <p className="font-medium text-ink">
            {item.name}
            {!item.is_active ? (
              <Badge tone="neutral" className="ml-2">
                Retired
              </Badge>
            ) : null}
          </p>
          <p className="text-xs text-ink-muted">
            {categoryLabel(item.category)} · {item.unit}
          </p>
        </div>
      ),
    },
    {
      id: 'balance',
      header: 'In the store',
      className: 'tabular-nums whitespace-nowrap',
      cell: (item) =>
        item.track_balance ? (
          <div className="flex items-center gap-2">
            <span className="font-medium text-ink">
              {qty(item.on_hand)} {item.unit}
            </span>
            {item.is_low ? (
              <Badge tone="warn">
                <TriangleAlert className="mr-1 inline size-3" aria-hidden />
                Low
              </Badge>
            ) : null}
          </div>
        ) : (
          <span className="text-ink-muted" title="Only what's taken and used is recorded for this item.">
            Not tracked
          </span>
        ),
    },
    {
      id: 'low',
      header: 'Warn at',
      className: 'tabular-nums text-ink-muted',
      cell: (item) => (item.track_balance && item.low_stock_at ? `${qty(item.low_stock_at)} ${item.unit}` : '—'),
    },
    {
      id: 'actions',
      header: '',
      className: 'text-right',
      cell: (item) => (
        <div className="flex flex-wrap justify-end gap-1.5" onClick={(event) => event.stopPropagation()}>
          {canManage && item.is_active && item.track_balance ? (
            <Button type="button" variant="secondary" className="h-8 rounded-lg px-2.5 text-xs border-brand/40 text-brand hover:bg-brand-muted" onClick={() => setAction({ item, kind: 'receive' })}>
              <PackagePlus className="size-3.5" aria-hidden />
              Delivery
            </Button>
          ) : null}
          {canManage && item.is_active && item.track_balance ? (
            <Button type="button" variant="secondary" className="h-8 rounded-lg px-2.5 text-xs border-brand/40 text-brand hover:bg-brand-muted" onClick={() => setAction({ item, kind: 'count' })}>
              <Ruler className="size-3.5" aria-hidden />
              Count
            </Button>
          ) : null}
          {canManage && item.is_active ? (
            <Button type="button" variant="secondary" className="h-8 rounded-lg px-2.5 text-xs border-danger/30 text-danger hover:bg-danger-muted" onClick={() => setAction({ item, kind: 'damage' })}>
              Damage
            </Button>
          ) : null}
          <Button type="button" variant="ghost" className="h-8 rounded-lg px-2.5 text-xs" onClick={() => setHistory(item)}>
            <History className="size-3.5" aria-hidden />
            History
          </Button>
          {canManage ? (
            <Button type="button" variant="ghost" className="h-8 rounded-lg px-2 text-xs" aria-label={`Edit ${item.name}`} onClick={() => setEditing(item)}>
              <Pencil className="size-3.5" aria-hidden />
            </Button>
          ) : null}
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
            placeholder="Search dry stock…"
            className="h-10 rounded-full pl-10 shadow-sm"
            aria-label="Search dry stock"
          />
        </div>
        <Select
          label="Category"
          value={category}
          options={[{ value: 'all', label: 'All categories' }, ...STORE_CATEGORIES]}
          onChange={(value) => {
            setCategory(value)
            setPage(1)
          }}
        />
        <Checkbox
          label="Running low only"
          checked={lowOnly}
          onCheckedChange={(on) => {
            setLowOnly(on)
            setPage(1)
          }}
        />
        {canManage ? (
          <Button type="button" className="h-10 shrink-0 rounded-full px-4" onClick={() => setEditing('new')}>
            <Plus className="size-4" aria-hidden />
            Add item
          </Button>
        ) : null}
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(item) => item.id}
        onRowClick={(item) => setHistory(item)}
        footer={
          rows.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">
              {loading
                ? 'Loading…'
                : search || category !== 'all' || lowOnly
                  ? 'Nothing matches.'
                  : canManage
                    ? 'No dry stock yet. Add rice, oil, pepper… with “Add item”.'
                    : 'No dry stock yet. A store keeper adds the items.'}
            </p>
          ) : (
            <Pagination page={meta.currentPage} pageSize={meta.perPage} total={meta.total} onPageChange={setPage} />
          )
        }
      />

      {editing ? (
        <ItemDrawer
          kitchenUuid={kitchenUuid}
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            refresh()
          }}
        />
      ) : null}

      {action ? (
        <ActionDialog
          item={action.item}
          kind={action.kind}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null)
            refresh()
          }}
        />
      ) : null}

      <HistoryDrawer item={history} onClose={() => setHistory(null)} />
    </div>
  )
}

function ItemDrawer({
  kitchenUuid,
  item,
  onClose,
  onSaved,
}: {
  kitchenUuid: string
  item: StoreItem | null
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(item?.name ?? '')
  const [unit, setUnit] = useState(item?.unit ?? 'kg')
  const [category, setCategory] = useState(item?.category ?? 'grains')
  const [tracked, setTracked] = useState(item?.track_balance ?? false)
  const [lowAt, setLowAt] = useState(item?.low_stock_at ? String(Number(item.low_stock_at)) : '')
  const [opening, setOpening] = useState('')
  const [active, setActive] = useState(item?.is_active ?? true)
  const [saving, setSaving] = useState(false)

  async function save() {
    if (!name.trim()) {
      toast.error('Enter a name')
      return
    }
    setSaving(true)
    try {
      const lowValue = lowAt.trim() === '' ? null : Number(lowAt)
      if (item) {
        await updateStoreItem(item.id, {
          name: name.trim(),
          unit,
          category,
          track_balance: tracked,
          low_stock_at: lowValue,
          is_active: active,
        })
        toast.success('Item updated', { description: name.trim() })
      } else {
        await createStoreItem(kitchenUuid, {
          name: name.trim(),
          unit,
          category,
          track_balance: tracked,
          low_stock_at: lowValue,
          opening_quantity: tracked && opening ? Number(opening) : null,
        })
        toast.success('Item added', { description: name.trim() })
      }
      onSaved()
    } catch (error) {
      toast.error('Could not save', { description: errorMessage(error, 'Try again.') })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      open
      title={item ? `Edit ${item.name}` : 'Add dry stock item'}
      description="Rice, oil, pepper, chicken… anything the kitchen takes from the store to cook with."
      onClose={onClose}
    >
      <div className="space-y-4">
        <FormField label="Name" htmlFor="store-item-name" required>
          <Input id="store-item-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Rice" className="h-10 rounded-xl" />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Measured in"
            value={unit}
            options={[...new Set([...STORE_UNITS, unit])].map((u) => ({ value: u, label: u }))}
            onChange={setUnit}
            fullWidth
          />
          <Select label="Category" value={category} options={STORE_CATEGORIES} onChange={setCategory} fullWidth />
        </div>
        <div className="rounded-xl border border-border bg-canvas/50 p-4">
          <Switch checked={tracked} onCheckedChange={setTracked} label="Keep a store balance" />
          <p className="mt-1.5 text-xs text-ink-muted">
            On: record deliveries in, and the store shows how much is left. Off: only what the kitchen takes and uses is
            recorded. You can turn this on later.
          </p>
          {tracked ? (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {!item ? (
                <FormField label={`In the store now (${unit})`} htmlFor="store-item-opening" hint="Leave empty for zero.">
                  <Input id="store-item-opening" type="number" min={0} step="any" value={opening} onChange={(e) => setOpening(e.target.value)} className="h-10 rounded-xl" />
                </FormField>
              ) : null}
              <FormField label={`Warn me below (${unit})`} htmlFor="store-item-low" hint="Optional.">
                <Input id="store-item-low" type="number" min={0} step="any" value={lowAt} onChange={(e) => setLowAt(e.target.value)} className="h-10 rounded-xl" />
              </FormField>
            </div>
          ) : null}
          {item && tracked && !item.track_balance ? (
            <p className="mt-2 text-xs text-warn">Do a stock count after saving to set the starting balance.</p>
          ) : null}
        </div>
        {item ? (
          <Switch checked={active} onCheckedChange={setActive} label={active ? 'In use' : 'Retired (kept for history)'} />
        ) : null}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" className="rounded-xl" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" className="rounded-xl" disabled={saving} onClick={() => void save()}>
            {saving ? 'Saving…' : item ? 'Save changes' : 'Add item'}
          </Button>
        </div>
      </div>
    </Drawer>
  )
}

function ActionDialog({
  item,
  kind,
  onClose,
  onDone,
}: {
  item: StoreItem
  kind: StoreAction
  onClose: () => void
  onDone: () => void
}) {
  const copy = ACTION_COPY[kind]
  const [amount, setAmount] = useState(kind === 'count' && item.on_hand ? String(Number(item.on_hand)) : '')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const value = Number(amount)
  const valid = amount.trim() !== '' && Number.isFinite(value) && (kind === 'count' ? value >= 0 : value > 0)

  async function submit() {
    setBusy(true)
    try {
      const next = await storeItemAction(item.id, kind, { quantity: value, reason: reason.trim() || undefined })
      toast.success(DONE[kind], {
        description: next.track_balance ? `${next.name}: ${qty(next.on_hand)} ${next.unit} in the store` : next.name,
      })
      onDone()
    } catch (error) {
      toast.error('Could not save', { description: errorMessage(error, 'Try again.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <ConfirmDialog
      open
      title={`${copy.title}: ${item.name}`}
      description={
        item.track_balance
          ? `In the store now: ${qty(item.on_hand)} ${item.unit}.`
          : 'This item has no store balance; the damage is only logged.'
      }
      confirmLabel={copy.confirm}
      tone={kind === 'damage' ? 'danger' : 'brand'}
      busy={busy}
      confirmDisabled={!valid || (copy.reasonRequired && !reason.trim())}
      onConfirm={() => void submit()}
      onCancel={onClose}
    >
      <div className="space-y-3">
        <FormField label={`${copy.label} (${item.unit})`} htmlFor="store-action-qty" required>
          <Input id="store-action-qty" type="number" min={0} step="any" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} className="h-10 rounded-xl" />
        </FormField>
        <FormField label={copy.reason} htmlFor="store-action-reason" required={copy.reasonRequired}>
          <Input id="store-action-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="h-10 rounded-xl" />
        </FormField>
        {kind === 'count' && valid && item.on_hand !== null ? (
          <p className="text-xs text-ink-muted">
            Difference: {value - Number(item.on_hand) >= 0 ? '+' : ''}
            {qty(value - Number(item.on_hand))} {item.unit}
          </p>
        ) : null}
      </div>
    </ConfirmDialog>
  )
}

function HistoryDrawer({ item, onClose }: { item: StoreItem | null; onClose: () => void }) {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<StoreMovement[]>([])
  const [meta, setMeta] = useState<PageMeta>(emptyPageMeta(15))
  const [loadedKey, setLoadedKey] = useState('')
  const requestKey = `${item?.id}|${page}`

  useEffect(() => {
    if (!item) return
    let active = true
    fetchStoreMovements(item.id, page)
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
  }, [item, page, requestKey])

  return (
    <Drawer
      open={Boolean(item)}
      title={item ? `${item.name}: history` : 'History'}
      description="Every change to this item, newest first. Entries are never edited; mistakes are fixed with a correction."
      onClose={() => {
        setPage(1)
        onClose()
      }}
    >
      {loadedKey !== requestKey && rows.length === 0 ? (
        <p className="text-sm text-ink-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-ink-muted">Nothing recorded yet.</p>
      ) : (
        <div className="space-y-3">
          <ul className="divide-y divide-border rounded-xl border border-border">
            {rows.map((row) => {
              const delta = Number(row.quantity_delta)
              return (
                <li key={row.id} className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{row.type_label}</p>
                    {row.reason ? <p className="text-xs text-ink-muted">{row.reason}</p> : null}
                    <p className="mt-0.5 text-[11px] text-ink-faint">
                      {formatWhen(row.occurred_at)}
                      {row.by ? ` · ${row.by}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className={delta < 0 ? 'font-semibold text-danger' : 'font-semibold text-success'}>
                      {delta > 0 ? '+' : ''}
                      {qty(row.quantity_delta)} {item?.unit}
                    </p>
                    {row.balance_after !== null ? (
                      <p className="text-[11px] text-ink-muted">
                        {qty(row.balance_after)} left
                      </p>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
          <Pagination page={meta.currentPage} pageSize={meta.perPage} total={meta.total} onPageChange={setPage} />
        </div>
      )}
    </Drawer>
  )
}
