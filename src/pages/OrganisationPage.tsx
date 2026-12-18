import { useEffect, useId, useState } from 'react'
import { Plus, Printer } from 'lucide-react'
import { toast } from 'sonner'
import {
  createKitchen,
  deleteKitchen,
  fetchKitchens,
  updateKitchen,
  type Kitchen,
} from '../api/organisation'
import { emptyPageMeta, type PageMeta } from '../api/pagination'
import { PrintersDrawer } from '../components/organisation/PrintersDrawer'
import { ConfirmDialog } from '../components/patterns/ConfirmDialog'
import { DataTable, type DataTableColumn } from '../components/patterns/DataTable'
import { EmptyState } from '../components/patterns/EmptyState'
import { FormField } from '../components/patterns/FormField'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { Pagination } from '../components/patterns/Pagination'
import { ListPageSkeleton } from '../components/patterns/pageSkeletons'
import { Badge, Button, Input } from '../components/ui'
import { useWorkspaceScope } from '../context/WorkspaceScope'
import { errorMessage } from '../lib/errors'

const PAGE_SIZE = 10

function timeInputValue(value: string | undefined, fallback: string) {
  if (!value) return fallback
  return String(value).slice(0, 5)
}

type KitchenFormState = {
  name: string
  opensAt: string
  closesAt: string
  payoutAccountName: string
  payoutAccountNumber: string
  payoutBankName: string
  isActive: boolean
}

const emptyForm = (): KitchenFormState => ({
  name: '',
  opensAt: '07:00',
  closesAt: '16:00',
  payoutAccountName: '',
  payoutAccountNumber: '',
  payoutBankName: '',
  isActive: true,
})

type ConfirmAction = 'activate' | 'deactivate' | 'delete'

export function OrganisationPage() {
  const { refreshKitchens } = useWorkspaceScope()
  const [loading, setLoading] = useState(true)
  const [kitchens, setKitchens] = useState<Kitchen[]>([])
  const [meta, setMeta] = useState<PageMeta>(emptyPageMeta(PAGE_SIZE))
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [printersFor, setPrintersFor] = useState<Kitchen | null>(null)
  const [editing, setEditing] = useState<Kitchen | null>(null)
  const [form, setForm] = useState<KitchenFormState>(emptyForm)
  const [confirm, setConfirm] = useState<{
    kitchen: Kitchen
    action: ConfirmAction
  } | null>(null)

  async function load(options?: { syncWorkspace?: boolean }) {
    setLoading(true)
    try {
      const result = await fetchKitchens({
        search: debouncedQuery || undefined,
        page,
        perPage: PAGE_SIZE,
      })
      setKitchens(result.items)
      setMeta(result.meta)
      if (options?.syncWorkspace) {
        await refreshKitchens()
      }
    } catch (error) {
      toast.error('Could not load kitchens', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(id)
  }, [query])

  useEffect(() => {
    setPage(1)
  }, [debouncedQuery])

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, debouncedQuery])

  function openCreate() {
    setEditing(null)
    setForm(emptyForm())
    setDialogOpen(true)
  }

  function openEdit(kitchen: Kitchen) {
    setEditing(kitchen)
    setForm({
      name: kitchen.name,
      opensAt: timeInputValue(kitchen.opens_at, '07:00'),
      closesAt: timeInputValue(kitchen.closes_at, '16:00'),
      payoutAccountName: kitchen.payout_account_name ?? '',
      payoutAccountNumber: kitchen.payout_account_number ?? '',
      payoutBankName: kitchen.payout_bank_name ?? '',
      isActive: kitchen.is_active,
    })
    setDialogOpen(true)
  }

  function closeDialog() {
    if (saving) return
    setDialogOpen(false)
    setEditing(null)
    setForm(emptyForm())
  }

  async function onSave() {
    if (!form.name.trim() || saving) return
    if (form.opensAt >= form.closesAt) {
      toast.error('Closing time must be after opening time')
      return
    }

    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        opens_at: form.opensAt,
        closes_at: form.closesAt,
        payout_account_name: form.payoutAccountName.trim() || null,
        payout_account_number: form.payoutAccountNumber.trim() || null,
        payout_bank_name: form.payoutBankName.trim() || null,
        is_active: form.isActive,
      }
      if (editing) {
        await updateKitchen(editing.id, payload)
        toast.success('Kitchen updated')
      } else {
        await createKitchen(payload)
        toast.success('Kitchen created')
      }
      setDialogOpen(false)
      setEditing(null)
      setForm(emptyForm())
      await load({ syncWorkspace: true })
    } catch (error) {
      toast.error(editing ? 'Could not update kitchen' : 'Could not create kitchen', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  async function applyConfirm() {
    if (!confirm || saving) return
    const { kitchen, action } = confirm
    setSaving(true)
    try {
      if (action === 'delete') {
        await deleteKitchen(kitchen.id)
        toast.success('Kitchen deleted')
      } else {
        await updateKitchen(kitchen.id, {
          is_active: action === 'activate',
        })
        toast.success(
          action === 'activate' ? 'Kitchen activated' : 'Kitchen deactivated',
        )
      }
      setConfirm(null)
      await load({ syncWorkspace: true })
    } catch (error) {
      toast.error(
        action === 'delete' ? 'Could not delete' : 'Update failed',
        {
          description: errorMessage(
            error,
            action === 'delete' ? 'Remove menu/orders first.' : 'Try again.',
          ),
        },
      )
    } finally {
      setSaving(false)
    }
  }

  const columns: DataTableColumn<Kitchen>[] = [
    {
      id: 'name',
      header: 'Kitchen',
      cell: (row) => <p className="font-medium text-ink">{row.name}</p>,
    },
    {
      id: 'hours',
      header: 'Hours',
      className: 'text-ink-muted',
      cell: (row) =>
        `${timeInputValue(row.opens_at, '07:00')} – ${timeInputValue(row.closes_at, '16:00')}`,
    },
    {
      id: 'payout',
      header: 'Staff payout',
      cell: (row) =>
        row.has_payout_account ? (
          <div className="text-sm">
            <p className="font-medium text-ink">{row.payout_bank_name}</p>
            <p className="text-xs text-ink-muted">
              {row.payout_account_name} · {row.payout_account_number}
            </p>
          </div>
        ) : (
          <span className="text-xs text-ink-muted">Not set</span>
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
          <Button
            type="button"
            variant="secondary"
            className="h-9 rounded-xl px-3"
            onClick={() => setPrintersFor(row)}
          >
            <Printer className="size-4" aria-hidden />
            Printers
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="h-9 rounded-xl px-3"
            onClick={() => openEdit(row)}
          >
            Edit
          </Button>
          <Button
            type="button"
            variant="secondary"
            className={
              row.is_active
                ? 'h-9 rounded-xl border-warn/30 bg-warn-muted px-3 text-warn hover:border-warn/50 hover:bg-[color-mix(in_srgb,var(--warn)_22%,white)]'
                : 'h-9 rounded-xl border-success/30 bg-success-muted px-3 text-success hover:border-success/50 hover:bg-[color-mix(in_srgb,var(--success)_22%,white)]'
            }
            onClick={() =>
              setConfirm({
                kitchen: row,
                action: row.is_active ? 'deactivate' : 'activate',
              })
            }
          >
            {row.is_active ? 'Deactivate' : 'Activate'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="h-9 rounded-xl border-danger/30 bg-danger-muted px-3 text-danger hover:border-danger/50 hover:bg-[color-mix(in_srgb,var(--danger)_22%,white)]"
            onClick={() => setConfirm({ kitchen: row, action: 'delete' })}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Organisation"
        description="Kitchens for this centre. Menu, orders, and kitchen-scoped roles use these."
        actions={
          <Button
            type="button"
            className="h-10 shrink-0 whitespace-nowrap rounded-full px-4"
            disabled={kitchens.length > 0}
            title={
              kitchens.length > 0
                ? 'Only one kitchen is allowed for now'
                : undefined
            }
            onClick={openCreate}
          >
            <Plus className="size-4 shrink-0" aria-hidden />
            Add kitchen
          </Button>
        }
      />

      {loading ? (
        <PageLoading label="Loading kitchens…">
          <ListPageSkeleton />
        </PageLoading>
      ) : (
        <>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search kitchens…"
            className="h-10 max-w-md rounded-full shadow-sm"
            aria-label="Search kitchens"
          />

          {kitchens.length === 0 ? (
            <EmptyState
              title={debouncedQuery ? 'No kitchens match' : 'No kitchens yet'}
              description={
                debouncedQuery
                  ? 'Try another search.'
                  : 'Add the first kitchen for this centre.'
              }
            />
          ) : (
            <DataTable
              columns={columns}
              rows={kitchens}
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
        </>
      )}

      <PrintersDrawer kitchen={printersFor} onClose={() => setPrintersFor(null)} />

      <KitchenDialog
        open={dialogOpen}
        editing={Boolean(editing)}
        form={form}
        saving={saving}
        onChange={setForm}
        onClose={closeDialog}
        onSave={() => void onSave()}
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        title={
          confirm?.action === 'delete'
            ? `Delete ${confirm.kitchen.name}?`
            : confirm?.action === 'deactivate'
              ? `Deactivate ${confirm.kitchen.name}?`
              : confirm
                ? `Activate ${confirm.kitchen.name}?`
                : 'Confirm'
        }
        description={
          confirm?.action === 'delete'
            ? 'This cannot be undone. Kitchens with menu items or orders cannot be deleted.'
            : confirm?.action === 'deactivate'
              ? 'It will leave the workspace selector and stop being used for new menu and order work until activated again.'
              : 'It will appear in the workspace selector and can be used for menu, orders, and kitchen-scoped roles.'
        }
        confirmLabel={
          saving
            ? 'Working…'
            : confirm?.action === 'delete'
              ? 'Delete'
              : confirm?.action === 'deactivate'
                ? 'Deactivate'
                : 'Activate'
        }
        tone={
          confirm?.action === 'activate' ? 'brand' : 'danger'
        }
        busy={saving}
        onCancel={() => {
          if (!saving) setConfirm(null)
        }}
        onConfirm={() => void applyConfirm()}
      />
    </div>
  )
}

function KitchenDialog({
  open,
  editing,
  form,
  saving,
  onChange,
  onClose,
  onSave,
}: {
  open: boolean
  editing: boolean
  form: KitchenFormState
  saving: boolean
  onChange: (next: KitchenFormState) => void
  onClose: () => void
  onSave: () => void
}) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !saving) onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previous
    }
  }, [open, saving, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Dismiss dialog"
        className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-lg animate-rise"
      >
        <h2 id={titleId} className="text-lg font-semibold text-ink">
          {editing ? 'Edit kitchen' : 'Add kitchen'}
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Hours and the bank account staff transfer to when paying manually.
        </p>

        <div className="mt-5 max-h-[70vh] space-y-4 overflow-y-auto pr-1">
          <FormField label="Name" htmlFor="kitchen-name" required>
            <Input
              id="kitchen-name"
              value={form.name}
              onChange={(e) => onChange({ ...form, name: e.target.value })}
              placeholder="Main Kitchen"
              className="h-10 rounded-xl"
              autoFocus
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Opens at" htmlFor="kitchen-opens" required>
              <Input
                id="kitchen-opens"
                type="time"
                value={form.opensAt}
                onChange={(e) => onChange({ ...form, opensAt: e.target.value })}
                className="h-10 rounded-xl"
              />
            </FormField>
            <FormField label="Closes at" htmlFor="kitchen-closes" required>
              <Input
                id="kitchen-closes"
                type="time"
                value={form.closesAt}
                onChange={(e) => onChange({ ...form, closesAt: e.target.value })}
                className="h-10 rounded-xl"
              />
            </FormField>
          </div>
          <div className="rounded-xl border border-border bg-canvas/50 p-3.5">
            <p className="text-sm font-semibold text-ink">Staff bank payout</p>
            <p className="mt-0.5 text-xs text-ink-muted">
              Shown on staff checkout for bank transfer orders. Leave blank to
              disable that payment method.
            </p>
            <div className="mt-3 space-y-3">
              <FormField label="Account name" htmlFor="kitchen-payout-name">
                <Input
                  id="kitchen-payout-name"
                  value={form.payoutAccountName}
                  onChange={(e) =>
                    onChange({ ...form, payoutAccountName: e.target.value })
                  }
                  placeholder="POCCH Kitchen"
                  className="h-10 rounded-xl"
                />
              </FormField>
              <FormField
                label="Account number"
                htmlFor="kitchen-payout-number"
              >
                <Input
                  id="kitchen-payout-number"
                  value={form.payoutAccountNumber}
                  onChange={(e) =>
                    onChange({ ...form, payoutAccountNumber: e.target.value })
                  }
                  placeholder="0123456789"
                  inputMode="numeric"
                  className="h-10 rounded-xl"
                />
              </FormField>
              <FormField label="Bank name" htmlFor="kitchen-payout-bank">
                <Input
                  id="kitchen-payout-bank"
                  value={form.payoutBankName}
                  onChange={(e) =>
                    onChange({ ...form, payoutBankName: e.target.value })
                  }
                  placeholder="GTBank"
                  className="h-10 rounded-xl"
                />
              </FormField>
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-3 text-sm text-ink">
            <input
              type="checkbox"
              className="size-4 rounded border-border"
              checked={form.isActive}
              onChange={(e) =>
                onChange({ ...form, isActive: e.target.checked })
              }
            />
            Active — available for menu, orders, and role scope
          </label>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            className="rounded-xl"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="rounded-xl"
            disabled={saving || !form.name.trim()}
            onClick={onSave}
          >
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Add kitchen'}
          </Button>
        </div>
      </div>
    </div>
  )
}
