import { useEffect, useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { ApiError } from '../api/client'
import { fetchMeals, type Meal } from '../api/menu'
import {
  addStock,
  createStockItem,
  fetchStockItems,
  fetchStockMovements,
  recordWaste,
  setStockCount,
  updateStockItem,
  type StockItem,
  type StockMovement,
} from '../api/stock'
import { emptyPageMeta, type PageMeta } from '../api/pagination'
import { ConfirmDialog } from '../components/patterns/ConfirmDialog'
import { DataTable, type DataTableColumn } from '../components/patterns/DataTable'
import { Drawer } from '../components/patterns/Drawer'
import { EmptyState } from '../components/patterns/EmptyState'
import { FormField } from '../components/patterns/FormField'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { Pagination } from '../components/patterns/Pagination'
import { ListPageSkeleton } from '../components/patterns/pageSkeletons'
import { Badge, Button, Input, Select, Switch } from '../components/ui'
import { useWorkspaceScope } from '../context/WorkspaceScope'

const PAGE_SIZE = 12
const MOVEMENT_PAGE_SIZE = 12
/** Hidden default — unit is display-only and not shown in the form. */
const DEFAULT_UNIT = 'portion'

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}

type ItemForm = {
  kitchen_uuid: string
  name: string
  low_stock_at: string
  meal_uuid: string
  quantity_per_sale: string
  opening_quantity: string
  is_active: boolean
}

const emptyForm = (kitchenUuid = ''): ItemForm => ({
  kitchen_uuid: kitchenUuid,
  name: '',
  low_stock_at: '',
  meal_uuid: '',
  quantity_per_sale: '1',
  opening_quantity: '0',
  is_active: true,
})

function itemToForm(item: StockItem): ItemForm {
  return {
    kitchen_uuid: item.kitchen?.id ?? '',
    name: item.name,
    low_stock_at: item.low_stock_at == null ? '' : String(item.low_stock_at),
    meal_uuid: item.meal?.id ?? '',
    quantity_per_sale: String(item.meal?.quantity_per_sale ?? 1),
    opening_quantity: '0',
    is_active: item.is_active,
  }
}

type MovementAction = 'add_stock' | 'waste' | 'set_count'

export function InventoryPage() {
  const { kitchenUuid } = useWorkspaceScope()
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<StockItem[]>([])
  const [meta, setMeta] = useState<PageMeta>(emptyPageMeta(PAGE_SIZE))
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [lowStockOnly, setLowStockOnly] = useState(false)
  const [meals, setMeals] = useState<Meal[]>([])

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<StockItem | null>(null)
  const [form, setForm] = useState<ItemForm>(emptyForm())
  const [saving, setSaving] = useState(false)

  const [actionItem, setActionItem] = useState<StockItem | null>(null)
  const [actionType, setActionType] = useState<MovementAction>('add_stock')
  const [actionQty, setActionQty] = useState('')
  const [actionReason, setActionReason] = useState('')
  const [actionSaving, setActionSaving] = useState(false)

  const [historyItem, setHistoryItem] = useState<StockItem | null>(null)
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [movementMeta, setMovementMeta] = useState<PageMeta>(emptyPageMeta(MOVEMENT_PAGE_SIZE))
  const [movementPage, setMovementPage] = useState(1)
  const [movementsLoading, setMovementsLoading] = useState(false)

  const [deactivateConfirm, setDeactivateConfirm] = useState<StockItem | null>(null)

  const selectedMealName =
    meals.find((meal) => meal.id === form.meal_uuid)?.name ??
    editing?.meal?.name ??
    'this meal'
  const saleQty = Math.max(1, Number(form.quantity_per_sale) || 1)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 250)
    return () => window.clearTimeout(t)
  }, [query])

  useEffect(() => {
    setPage(1)
  }, [kitchenUuid])

  async function loadItems() {
    setLoading(true)
    try {
      const result = await fetchStockItems({
        kitchen_uuid: kitchenUuid ?? undefined,
        search: debouncedQuery || undefined,
        low_stock_only: lowStockOnly,
        page,
        perPage: PAGE_SIZE,
      })
      setItems(result.items)
      setMeta(result.meta)
    } catch (error) {
      toast.error('Could not load inventory', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadItems()
  }, [page, debouncedQuery, kitchenUuid, lowStockOnly])

  useEffect(() => {
    const scopedKitchen = form.kitchen_uuid || kitchenUuid || ''
    if (!scopedKitchen) {
      setMeals([])
      return
    }
    void fetchMeals({ kitchen_uuid: scopedKitchen, perPage: 100, active_only: true })
      .then((result) => setMeals(result.items))
      .catch(() => setMeals([]))
  }, [form.kitchen_uuid, kitchenUuid, drawerOpen])

  async function loadMovements(item: StockItem, pageNum = 1) {
    setMovementsLoading(true)
    try {
      const result = await fetchStockMovements(item.id, {
        page: pageNum,
        perPage: MOVEMENT_PAGE_SIZE,
      })
      setMovements(result.items)
      setMovementMeta(result.meta)
      setMovementPage(pageNum)
    } catch (error) {
      toast.error('Could not load history', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setMovementsLoading(false)
    }
  }

  function openCreate() {
    if (!kitchenUuid) {
      toast.error('Select a kitchen from the top filter first')
      return
    }
    setEditing(null)
    setForm(emptyForm(kitchenUuid))
    setDrawerOpen(true)
  }

  function openEdit(item: StockItem) {
    setEditing(item)
    setForm(itemToForm(item))
    setDrawerOpen(true)
  }

  function openAction(item: StockItem, type: MovementAction) {
    setActionItem(item)
    setActionType(type)
    setActionQty(type === 'set_count' ? String(item.remaining_quantity) : '')
    setActionReason('')
  }

  async function saveItem() {
    if (!form.kitchen_uuid.trim()) {
      toast.error('Select a kitchen from the top filter first')
      return
    }
    if (!form.name.trim()) {
      toast.error('Name is required')
      return
    }

    setSaving(true)
    try {
      if (editing) {
        await updateStockItem(editing.id, {
          name: form.name.trim(),
          low_stock_at: form.low_stock_at === '' ? null : Number(form.low_stock_at),
          is_active: form.is_active,
          meal_uuid: form.meal_uuid || null,
          quantity_per_sale: Math.max(1, Number(form.quantity_per_sale) || 1),
        })
        toast.success('Stock item updated')
      } else {
        await createStockItem({
          kitchen_uuid: form.kitchen_uuid,
          name: form.name.trim(),
          unit: DEFAULT_UNIT,
          low_stock_at: form.low_stock_at === '' ? null : Number(form.low_stock_at),
          is_active: form.is_active,
          meal_uuid: form.meal_uuid || null,
          quantity_per_sale: Math.max(1, Number(form.quantity_per_sale) || 1),
          opening_quantity: Math.max(0, Number(form.opening_quantity) || 0),
        })
        toast.success('Stock item created')
      }
      setDrawerOpen(false)
      await loadItems()
    } catch (error) {
      toast.error(editing ? 'Could not update item' : 'Could not create item', {
        description: errorMessage(error, 'Check the form and try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  async function submitAction() {
    if (!actionItem) return
    const qty = Number(actionQty)
    if (!Number.isFinite(qty)) {
      toast.error('Enter a valid quantity')
      return
    }
    if (actionType === 'set_count') {
      if (qty < 0 || !Number.isInteger(qty)) {
        toast.error('Count must be a whole number of 0 or more')
        return
      }
      if (qty === actionItem.remaining_quantity) {
        toast.error('New count is the same as remaining')
        return
      }
    } else if (qty < 1) {
      toast.error('Quantity must be at least 1')
      return
    }

    setActionSaving(true)
    try {
      if (actionType === 'add_stock') {
        await addStock(actionItem.id, {
          quantity: Math.abs(qty),
          reason: actionReason.trim() || undefined,
        })
        toast.success('Stock added')
      } else if (actionType === 'waste') {
        await recordWaste(actionItem.id, {
          quantity: Math.abs(qty),
          reason: actionReason.trim() || undefined,
        })
        toast.success('Waste recorded')
      } else {
        await setStockCount(actionItem.id, {
          quantity: qty,
          reason: actionReason.trim() || undefined,
        })
        toast.success('Count updated')
      }
      setActionItem(null)
      await loadItems()
      if (historyItem?.id === actionItem.id) {
        await loadMovements(actionItem, movementPage)
      }
    } catch (error) {
      toast.error('Could not update stock', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setActionSaving(false)
    }
  }

  async function toggleActive(item: StockItem) {
    try {
      await updateStockItem(item.id, { is_active: !item.is_active })
      toast.success(item.is_active ? 'Item deactivated' : 'Item activated')
      setDeactivateConfirm(null)
      await loadItems()
    } catch (error) {
      toast.error('Could not update item', {
        description: errorMessage(error, 'Try again.'),
      })
    }
  }

  const columns = useMemo<DataTableColumn<StockItem>[]>(
    () => [
      {
        id: 'name',
        header: 'Item',
        cell: (row) => (
          <div>
            <div className="font-medium text-ink">{row.name}</div>
            <div className="text-xs text-ink-muted">{row.slug}</div>
          </div>
        ),
      },
      {
        id: 'remaining',
        header: 'Remaining',
        cell: (row) => (
          <div className="flex items-center gap-2">
            <span className="font-medium tabular-nums">{row.remaining_quantity}</span>
            {row.is_low_stock ? <Badge tone="warn">Low</Badge> : null}
          </div>
        ),
      },
      {
        id: 'meal',
        header: 'Sold as',
        cell: (row) =>
          row.meal ? (
            <div>
              <p className="text-ink">{row.meal.name}</p>
              <p className="text-xs text-ink-muted">
                Each sale uses {row.meal.quantity_per_sale}
              </p>
            </div>
          ) : (
            <span className="text-ink-muted">Manual only</span>
          ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: (row) => (
          <Badge tone={row.is_active ? 'success' : 'neutral'}>
            {row.is_active ? 'Active' : 'Inactive'}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: (row) => (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => openAction(row, 'add_stock')}>
              Add stock
            </Button>
            <Button variant="ghost" onClick={() => openAction(row, 'waste')}>
              Waste
            </Button>
            <Button variant="ghost" onClick={() => openAction(row, 'set_count')}>
              Update quantity
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setHistoryItem(row)
                void loadMovements(row, 1)
              }}
            >
              History
            </Button>
            <Button variant="ghost" onClick={() => openEdit(row)}>
              Edit
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  const actionTitle =
    actionType === 'add_stock'
      ? 'Add stock'
      : actionType === 'waste'
        ? 'Record waste'
        : 'Set count'

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory"
        description="Track what you have left. Connect a menu meal so each sale reduces stock automatically."
        actions={
          <Button onClick={openCreate}>
            <Plus className="size-4" aria-hidden />
            New stock item
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <FormField label="Search" htmlFor="inventory-search" className="min-w-[220px] flex-1">
          <Input
            id="inventory-search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
            placeholder="Name or slug"
          />
        </FormField>
        <div className="inline-flex h-10 shrink-0 items-center rounded-full border border-border bg-surface px-3.5 shadow-sm">
          <Switch
            label="Low stock only"
            checked={lowStockOnly}
            onCheckedChange={(checked) => {
              setLowStockOnly(checked)
              setPage(1)
            }}
            onLabel="On"
            offLabel="Off"
          />
        </div>
      </div>

      {loading ? (
        <PageLoading label="Loading inventory…">
          <ListPageSkeleton />
        </PageLoading>
      ) : items.length === 0 ? (
        <EmptyState
          title="No stock items yet"
          description="Create an item, add opening stock, then connect it to a meal if sales should reduce inventory."
          action={
            <Button onClick={openCreate}>
              <Plus className="size-4" aria-hidden />
              New stock item
            </Button>
          }
        />
      ) : (
        <DataTable
          columns={columns}
          rows={items}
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

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? 'Edit stock item' : 'New stock item'}
        description={
          editing
            ? 'Update stock details or which meal reduces this item when sold.'
            : 'Name the stock, set opening quantity, then optionally connect a menu meal.'
        }
      >
        <div className="space-y-4">
          <FormField label="Name" htmlFor="stock-name" required>
            <Input
              id="stock-name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Jollof"
            />
          </FormField>
          <FormField
            label="Low stock threshold"
            htmlFor="stock-low"
            hint="Optional. Shows a Low badge at or below this number."
          >
            <Input
              id="stock-low"
              type="number"
              min={0}
              value={form.low_stock_at}
              onChange={(e) => setForm((f) => ({ ...f, low_stock_at: e.target.value }))}
              placeholder="e.g. 5"
            />
          </FormField>
          <div className="space-y-1.5">
            <Select
              label="Deduct when this meal is sold"
              value={form.meal_uuid}
              options={[
                { value: '', label: 'Don’t track from sales' },
                ...meals.map((m) => ({ value: m.id, label: m.name })),
              ]}
              onChange={(value) =>
                setForm((f) => ({
                  ...f,
                  meal_uuid: value,
                  quantity_per_sale: value ? f.quantity_per_sale || '1' : '1',
                }))
              }
              searchable
              searchPlaceholder="Search meals…"
              emptyMessage="No meals for this kitchen"
              fullWidth
            />
            <p className="text-xs text-ink-muted">
              When staff or till sell that meal, this stock goes down automatically.
            </p>
          </div>
          {form.meal_uuid ? (
            <FormField
              label="Each sale uses"
              htmlFor="stock-per-sale"
              hint={`1 × ${selectedMealName} removes ${saleQty} from remaining.`}
            >
              <Input
                id="stock-per-sale"
                type="number"
                min={1}
                value={form.quantity_per_sale}
                onChange={(e) => setForm((f) => ({ ...f, quantity_per_sale: e.target.value }))}
              />
            </FormField>
          ) : null}
          {!editing ? (
            <FormField
              label="Stock quantity"
              htmlFor="stock-opening"
              hint="How many you have now."
            >
              <Input
                id="stock-opening"
                type="number"
                min={0}
                value={form.opening_quantity}
                onChange={(e) => setForm((f) => ({ ...f, opening_quantity: e.target.value }))}
              />
            </FormField>
          ) : null}
          <div className="space-y-2 rounded-xl border border-border bg-surface px-3.5 py-3 shadow-sm">
            <Switch
              label="Active"
              checked={form.is_active}
              onCheckedChange={(checked) => setForm((f) => ({ ...f, is_active: checked }))}
              onLabel="On"
              offLabel="Off"
            />
            <p className="pl-0 text-xs leading-snug text-ink-muted">
              Inactive items keep history but won’t deduct on new orders.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            {editing ? (
              <Button variant="ghost" onClick={() => setDeactivateConfirm(editing)}>
                {editing.is_active ? 'Deactivate' : 'Activate'}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void saveItem()} disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      </Drawer>

      <Drawer open={!!actionItem} onClose={() => setActionItem(null)} title={actionTitle}>
        {actionItem ? (
          <div className="space-y-4">
            <p className="text-sm text-ink-muted">
              {actionItem.name} · remaining {actionItem.remaining_quantity}
            </p>
            <FormField
              label={
                actionType === 'set_count'
                  ? 'New count'
                  : actionType === 'waste'
                    ? 'Quantity to remove'
                    : 'Quantity to add'
              }
              htmlFor="stock-action-qty"
              hint={
                actionType === 'set_count'
                  ? `Enter what you actually have now (currently ${actionItem.remaining_quantity}).`
                  : undefined
              }
            >
              <Input
                id="stock-action-qty"
                type="number"
                min={0}
                value={actionQty}
                onChange={(e) => setActionQty(e.target.value)}
                placeholder={actionType === 'set_count' ? 'e.g. 47' : 'e.g. 10'}
              />
            </FormField>
            {actionType === 'set_count' && actionQty !== '' && Number.isFinite(Number(actionQty)) ? (
              <p className="text-xs text-ink-muted">
                {Number(actionQty) === actionItem.remaining_quantity
                  ? 'Same as current remaining.'
                  : Number(actionQty) > actionItem.remaining_quantity
                    ? `Will add ${Number(actionQty) - actionItem.remaining_quantity}.`
                    : `Will remove ${actionItem.remaining_quantity - Number(actionQty)}.`}
              </p>
            ) : null}
            <FormField label="Reason" htmlFor="stock-action-reason">
              <Input
                id="stock-action-reason"
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Optional note"
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setActionItem(null)}>
                Cancel
              </Button>
              <Button onClick={() => void submitAction()} disabled={actionSaving}>
                {actionSaving ? 'Saving…' : 'Confirm'}
              </Button>
            </div>
          </div>
        ) : null}
      </Drawer>

      <Drawer
        open={!!historyItem}
        onClose={() => setHistoryItem(null)}
        title={historyItem ? `${historyItem.name} history` : 'History'}
        widthClassName="max-w-2xl"
      >
        {historyItem ? (
          <div className="space-y-4">
            {movementsLoading ? (
              <PageLoading label="Loading movements…" />
            ) : movements.length === 0 ? (
              <EmptyState
                title="No movements yet"
                description="Add stock or sell a connected meal to see history."
              />
            ) : (
              <DataTable
                columns={[
                  {
                    id: 'type',
                    header: 'What happened',
                    cell: (row) => (
                      <div>
                        <div className="font-medium text-ink">{row.type_label}</div>
                        <div className="text-xs text-ink-muted">{row.change_label}</div>
                      </div>
                    ),
                  },
                  {
                    id: 'after',
                    header: 'Balance after',
                    cell: (row) => <span className="tabular-nums">{row.quantity_after}</span>,
                  },
                  {
                    id: 'reason',
                    header: 'Note',
                    cell: (row) => row.reason || '—',
                  },
                  {
                    id: 'when',
                    header: 'When',
                    cell: (row) =>
                      row.occurred_at ? new Date(row.occurred_at).toLocaleString() : '—',
                  },
                ] satisfies DataTableColumn<StockMovement>[]}
                rows={movements}
                getRowId={(row) => row.id}
                footer={
                  <Pagination
                    page={movementMeta.currentPage}
                    pageSize={movementMeta.perPage}
                    total={movementMeta.total}
                    onPageChange={(p) => {
                      if (historyItem) void loadMovements(historyItem, p)
                    }}
                  />
                }
              />
            )}
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={!!deactivateConfirm}
        onCancel={() => setDeactivateConfirm(null)}
        title={deactivateConfirm?.is_active ? 'Deactivate item?' : 'Activate item?'}
        description={
          deactivateConfirm?.is_active
            ? 'Inactive items keep history but will not deduct on new orders.'
            : 'This item can deduct from sales again when connected to a meal.'
        }
        confirmLabel={deactivateConfirm?.is_active ? 'Deactivate' : 'Activate'}
        onConfirm={() => {
          if (deactivateConfirm) void toggleActive(deactivateConfirm)
        }}
      />
    </div>
  )
}
