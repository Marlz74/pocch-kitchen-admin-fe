import { useEffect, useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { ApiError } from '../api/client'
import {
  createPack,
  deletePack,
  fetchPack,
  fetchPackRecipients,
  fetchPacks,
  issueWalletGrant,
  updatePack,
  type StaffPack,
  type StaffPackDetail,
  type WalletGrant,
} from '../api/packs'
import { lookupStaff, type StaffHit } from '../api/orders'
import { emptyPageMeta, type PageMeta } from '../api/pagination'
import { useMe } from '../context/Me'
import { ConfirmDialog } from '../components/patterns/ConfirmDialog'
import { DataTable, type DataTableColumn } from '../components/patterns/DataTable'
import { Drawer } from '../components/patterns/Drawer'
import { EmptyState } from '../components/patterns/EmptyState'
import { FormField } from '../components/patterns/FormField'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { Pagination } from '../components/patterns/Pagination'
import { ListPageSkeleton } from '../components/patterns/pageSkeletons'
import { Badge, Button, Input, Select } from '../components/ui'
import {
  formatNaira,
  formatNairaInput,
  koboToNairaInput,
  nairaToKobo,
  parseNairaInput,
} from '../lib/money'

const PAGE_SIZE = 10
const RECIPIENT_PAGE_SIZE = 10

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}

type PackForm = {
  name: string
  priceNaira: string
  is_active: boolean
}

const emptyPackForm = (): PackForm => ({
  name: '',
  priceNaira: '',
  is_active: true,
})

function packToForm(pack: StaffPack): PackForm {
  return {
    name: pack.name,
    priceNaira: koboToNairaInput(pack.price_kobo),
    is_active: pack.is_active,
  }
}

export function PacksPage() {
  const { hasPermission } = useMe()
  const canGrant = hasPermission('wallet.grant')

  const [loading, setLoading] = useState(true)
  const [packs, setPacks] = useState<StaffPack[]>([])
  const [packMeta, setPackMeta] = useState<PageMeta>(emptyPageMeta(PAGE_SIZE))
  const [packPage, setPackPage] = useState(1)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<StaffPack | null>(null)
  const [form, setForm] = useState<PackForm>(emptyPackForm)
  const [saving, setSaving] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState<StaffPack | null>(null)

  const [detailPack, setDetailPack] = useState<StaffPackDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [recipients, setRecipients] = useState<WalletGrant[]>([])
  const [recipientMeta, setRecipientMeta] = useState<PageMeta>(
    emptyPageMeta(RECIPIENT_PAGE_SIZE),
  )
  const [recipientPage, setRecipientPage] = useState(1)
  const [recipientsLoading, setRecipientsLoading] = useState(false)

  const [grantOpen, setGrantOpen] = useState(false)
  const [grantReason, setGrantReason] = useState('')
  const [grantAmount, setGrantAmount] = useState('')
  const [grantPackId, setGrantPackId] = useState('')
  const [staffQuery, setStaffQuery] = useState('')
  const [staffHits, setStaffHits] = useState<StaffHit[]>([])
  const [selectedStaff, setSelectedStaff] = useState<StaffHit | null>(null)

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(id)
  }, [query])

  useEffect(() => {
    setPackPage(1)
  }, [debouncedQuery])

  async function loadPacks() {
    setLoading(true)
    try {
      const result = await fetchPacks({
        search: debouncedQuery || undefined,
        page: packPage,
        perPage: PAGE_SIZE,
      })
      setPacks(result.items)
      setPackMeta(result.meta)
    } catch (error) {
      toast.error('Could not load packs', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadPacks()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packPage, debouncedQuery])

  useEffect(() => {
    if (!grantOpen || staffQuery.trim().length < 2) {
      setStaffHits([])
      return
    }
    const id = window.setTimeout(() => {
      void lookupStaff({ q: staffQuery.trim() })
        .then(setStaffHits)
        .catch(() => setStaffHits([]))
    }, 250)
    return () => window.clearTimeout(id)
  }, [staffQuery, grantOpen])

  async function ensurePackOptions() {
    if (packs.length > 0) return
    try {
      const result = await fetchPacks({ active_only: true, perPage: 100 })
      setPacks(result.items)
    } catch {
      /* grant form can still use custom amount */
    }
  }

  function openCreate() {
    setEditing(null)
    setForm(emptyPackForm())
    setDrawerOpen(true)
  }

  function openEdit(pack: StaffPack) {
    setDetailPack(null)
    setEditing(pack)
    setForm(packToForm(pack))
    setDrawerOpen(true)
  }

  async function openDetail(pack: StaffPack) {
    setRecipientPage(1)
    setDetailLoading(true)
    setRecipients([])
    try {
      const detail = await fetchPack(pack.id)
      setDetailPack(detail)
    } catch (error) {
      toast.error('Could not open pack', {
        description: errorMessage(error, 'Try again.'),
      })
      setDetailPack(null)
    } finally {
      setDetailLoading(false)
    }
  }

  async function loadRecipients(packId: string, page: number) {
    setRecipientsLoading(true)
    try {
      const result = await fetchPackRecipients(packId, {
        page,
        perPage: RECIPIENT_PAGE_SIZE,
      })
      setRecipients(result.items)
      setRecipientMeta(result.meta)
    } catch (error) {
      toast.error('Could not load recipients', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setRecipientsLoading(false)
    }
  }

  useEffect(() => {
    if (!detailPack) return
    void loadRecipients(detailPack.id, recipientPage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailPack?.id, recipientPage])

  async function submitPack() {
    const price = parseNairaInput(form.priceNaira)
    if (!form.name.trim()) {
      toast.error('Name is required')
      return
    }
    if (price == null || price < 1) {
      toast.error('Price must be at least ₦1')
      return
    }

    const priceKobo = nairaToKobo(price)
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        price_kobo: priceKobo,
        load_kobo: priceKobo,
        is_active: form.is_active,
      }
      if (editing) {
        await updatePack(editing.id, payload)
        toast.success('Pack updated')
      } else {
        await createPack(payload)
        toast.success('Pack created')
      }
      setDrawerOpen(false)
      await loadPacks()
    } catch (error) {
      toast.error(editing ? 'Could not update pack' : 'Could not create pack', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  async function applyDelete() {
    if (!deleteConfirm) return
    setSaving(true)
    try {
      await deletePack(deleteConfirm.id)
      setDeleteConfirm(null)
      setDetailPack(null)
      toast.success('Pack deleted')
      await loadPacks()
    } catch (error) {
      toast.error('Could not delete pack', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  async function submitGrant() {
    if (!selectedStaff) {
      toast.error('Pick a staff recipient')
      return
    }
    if (!grantReason.trim()) {
      toast.error('A reason is required')
      return
    }
    const amount = parseNairaInput(grantAmount)
    if (!grantPackId && (amount == null || amount < 1)) {
      toast.error('Enter an amount or choose a pack template')
      return
    }

    setSaving(true)
    try {
      const result = await issueWalletGrant({
        user_uuid: selectedStaff.id,
        amount_kobo: amount != null ? nairaToKobo(amount) : undefined,
        staff_pack_uuid: grantPackId || undefined,
        reason: grantReason.trim(),
      })
      setGrantOpen(false)
      setSelectedStaff(null)
      setStaffQuery('')
      setGrantReason('')
      setGrantAmount('')
      setGrantPackId('')
      toast.success('Grant issued', {
        description:
          result.balance_kobo != null
            ? `Wallet balance ${formatNaira(result.balance_kobo)}`
            : undefined,
      })
      if (detailPack && grantPackId === detailPack.id) {
        const refreshed = await fetchPack(detailPack.id)
        setDetailPack(refreshed)
        setRecipientPage(1)
        await loadRecipients(detailPack.id, 1)
      }
    } catch (error) {
      toast.error('Could not issue grant', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  const packColumns = useMemo<DataTableColumn<StaffPack>[]>(
    () => [
      {
        id: 'pack',
        header: 'Pack',
        cell: (pack) => (
          <p className="font-medium text-ink">{pack.name}</p>
        ),
      },
      {
        id: 'amount',
        header: 'Amount',
        className: 'tabular-nums',
        cell: (pack) => formatNaira(pack.price_kobo),
      },
      {
        id: 'status',
        header: 'Status',
        cell: (pack) => (
          <Badge tone={pack.is_active ? 'success' : 'neutral'}>
            {pack.is_active ? 'Active' : 'Inactive'}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: (pack) => (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              className="h-9 rounded-xl px-3"
              onClick={(event) => {
                event.stopPropagation()
                openEdit(pack)
              }}
            >
              Edit
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-9 rounded-xl px-3 text-danger"
              onClick={(event) => {
                event.stopPropagation()
                setDeleteConfirm(pack)
              }}
            >
              Delete
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Packs"
        description="Staff pack catalogue. Packs fund wallets — they are not a second meal discount."
        actions={
          <Button
            type="button"
            className="h-10 rounded-full px-4"
            onClick={openCreate}
          >
            <Plus className="size-4" aria-hidden />
            New pack
          </Button>
        }
      />

      <div className="flex flex-wrap gap-3">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search packs…"
          className="max-w-xs"
        />
      </div>

      {loading && packs.length === 0 ? (
        <PageLoading label="Loading packs…">
          <ListPageSkeleton />
        </PageLoading>
      ) : packs.length === 0 ? (
        <EmptyState
          title="No staff packs"
          description="Create a pack to credit staff wallets when granted or bought."
          action={
            <Button
              type="button"
              className="h-10 rounded-full px-4"
              onClick={openCreate}
            >
              New pack
            </Button>
          }
        />
      ) : (
        <DataTable
          columns={packColumns}
          rows={packs}
          getRowId={(row) => row.id}
          onRowClick={(row) => void openDetail(row)}
          footer={
            <Pagination
              page={packMeta.currentPage}
              pageSize={packMeta.perPage}
              total={packMeta.total}
              onPageChange={setPackPage}
            />
          }
        />
      )}

      <Drawer
        open={drawerOpen}
        title={editing ? 'Edit pack' : 'New pack'}
        description="Pack amount is paid and credited to the wallet."
        onClose={() => {
          if (!saving) setDrawerOpen(false)
        }}
      >
        <div className="space-y-4">
          <FormField label="Name" htmlFor="pack-name" required>
            <Input
              id="pack-name"
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
              placeholder="Weekly Pack"
            />
          </FormField>
          <FormField label="Amount (₦)" htmlFor="pack-price" required>
            <Input
              id="pack-price"
              value={form.priceNaira}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  priceNaira: formatNairaInput(event.target.value),
                }))
              }
            />
          </FormField>
          <Select
            label="Status"
            value={form.is_active ? 'active' : 'inactive'}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ]}
            onChange={(value) =>
              setForm((current) => ({
                ...current,
                is_active: value === 'active',
              }))
            }
            fullWidth
          />
          <Button
            type="button"
            className="h-10 w-full rounded-xl"
            disabled={saving}
            onClick={() => void submitPack()}
          >
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Create pack'}
          </Button>
        </div>
      </Drawer>

      <Drawer
        open={Boolean(detailPack) || detailLoading}
        title={detailPack?.name ?? 'Pack'}
        description={
          detailPack
            ? `${formatNaira(detailPack.price_kobo)} credited to wallet`
            : 'Loading pack…'
        }
        widthClassName="max-w-xl"
        onClose={() => {
          if (!saving) setDetailPack(null)
        }}
      >
        {detailLoading && !detailPack ? (
          <p className="text-sm text-ink-muted">Loading…</p>
        ) : detailPack ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-canvas px-3.5 py-3">
                <p className="text-xs text-ink-muted">Recipients</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-ink">
                  {detailPack.recipient_count}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-canvas px-3.5 py-3">
                <p className="text-xs text-ink-muted">Total issued</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-ink">
                  {formatNaira(detailPack.total_issued_kobo)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge tone={detailPack.is_active ? 'success' : 'neutral'}>
                {detailPack.is_active ? 'Active' : 'Inactive'}
              </Badge>
              <span className="text-ink-muted">
                {detailPack.grant_count} grant
                {detailPack.grant_count === 1 ? '' : 's'}
              </span>
            </div>

            <p className="text-xs text-ink-muted">
              Staff who received this pack via company grant. Self-serve
              purchases will show here when wallet buy is live.
            </p>

            <div>
              <h3 className="text-sm font-semibold text-ink">Who received it</h3>
              {recipientsLoading && recipients.length === 0 ? (
                <p className="mt-3 text-sm text-ink-muted">Loading…</p>
              ) : recipients.length === 0 ? (
                <p className="mt-3 text-sm text-ink-muted">
                  No one has received this pack yet.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border">
                  {recipients.map((row) => (
                    <li key={row.id} className="px-3.5 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">
                            {row.user_name ?? 'Staff'}
                          </p>
                          <p className="text-xs text-ink-muted">
                            {row.employee_number ?? '—'}
                            {row.issued_by_name
                              ? ` · by ${row.issued_by_name}`
                              : ''}
                          </p>
                          <p className="mt-1 line-clamp-2 text-xs text-ink-muted">
                            {row.reason}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold tabular-nums text-ink">
                            {formatNaira(row.amount_kobo)}
                          </p>
                          <p className="text-xs text-ink-muted">
                            {row.created_at
                              ? new Date(row.created_at).toLocaleDateString()
                              : '—'}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {recipientMeta.total > recipientMeta.perPage ? (
                <Pagination
                  page={recipientMeta.currentPage}
                  pageSize={recipientMeta.perPage}
                  total={recipientMeta.total}
                  onPageChange={setRecipientPage}
                  className="mt-3 rounded-xl border border-border"
                />
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              <Button
                type="button"
                variant="secondary"
                className="h-10 rounded-xl px-4"
                onClick={() => openEdit(detailPack)}
              >
                Edit pack
              </Button>
              {canGrant ? (
                <Button
                  type="button"
                  className="h-10 rounded-xl px-4"
                  onClick={() => {
                    void ensurePackOptions()
                    setGrantPackId(detailPack.id)
                    setGrantAmount(koboToNairaInput(detailPack.load_kobo))
                    setGrantOpen(true)
                  }}
                >
                  Issue this pack
                </Button>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                className="h-10 rounded-xl px-4 text-danger"
                onClick={() => setDeleteConfirm(detailPack)}
              >
                Delete
              </Button>
            </div>
          </div>
        ) : null}
      </Drawer>

      <Drawer
        open={grantOpen}
        title="Issue wallet grant"
        description="Credits the recipient’s wallet immediately. Not a meal discount."
        onClose={() => {
          if (!saving) setGrantOpen(false)
        }}
      >
        <div className="space-y-4">
          <FormField label="Staff recipient" htmlFor="grant-staff" required>
            <Input
              id="grant-staff"
              value={selectedStaff ? selectedStaff.name : staffQuery}
              onChange={(event) => {
                setSelectedStaff(null)
                setStaffQuery(event.target.value)
              }}
              placeholder="Search name or employee no."
            />
            {staffHits.length > 0 && !selectedStaff ? (
              <ul className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-border">
                {staffHits.map((hit) => (
                  <li key={hit.id}>
                    <button
                      type="button"
                      className="flex w-full flex-col px-3 py-2 text-left text-sm hover:bg-canvas"
                      onClick={() => {
                        setSelectedStaff(hit)
                        setStaffQuery(hit.name)
                        setStaffHits([])
                      }}
                    >
                      <span className="font-medium text-ink">{hit.name}</span>
                      <span className="text-xs text-ink-muted">
                        {hit.employee_number ?? hit.email}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </FormField>
          <Select
            label="Pack template (optional)"
            value={grantPackId || '__none__'}
            options={[
              { value: '__none__', label: 'Custom amount' },
              ...packs
                .filter((pack) => pack.is_active)
                .map((pack) => ({
                  value: pack.id,
                  label: `${pack.name} · ${formatNaira(pack.load_kobo)}`,
                })),
            ]}
            onChange={(value) => {
              const next = value === '__none__' ? '' : value
              setGrantPackId(next)
              if (next) {
                const pack = packs.find((row) => row.id === next)
                if (pack) setGrantAmount(koboToNairaInput(pack.load_kobo))
              }
            }}
            fullWidth
          />
          <FormField label="Amount (₦)" htmlFor="grant-amount" required>
            <Input
              id="grant-amount"
              value={grantAmount}
              onChange={(event) =>
                setGrantAmount(formatNairaInput(event.target.value))
              }
            />
          </FormField>
          <FormField label="Reason" htmlFor="grant-reason" required>
            <Input
              id="grant-reason"
              value={grantReason}
              onChange={(event) => setGrantReason(event.target.value)}
              placeholder="e.g. Q1 meal support"
            />
          </FormField>
          <Button
            type="button"
            className="h-10 w-full rounded-xl"
            disabled={saving}
            onClick={() => void submitGrant()}
          >
            {saving ? 'Issuing…' : 'Issue grant'}
          </Button>
        </div>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteConfirm)}
        title="Delete this pack?"
        description={
          deleteConfirm
            ? `${deleteConfirm.name} will be soft-deleted and hidden from the catalogue.`
            : null
        }
        confirmLabel="Delete pack"
        tone="danger"
        busy={saving}
        onCancel={() => {
          if (!saving) setDeleteConfirm(null)
        }}
        onConfirm={() => void applyDelete()}
      />
    </div>
  )
}
