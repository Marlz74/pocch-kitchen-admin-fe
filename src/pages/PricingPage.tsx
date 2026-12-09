import { useEffect, useMemo, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '../lib/cn'
import { ApiError } from '../api/client'
import { fetchAllActiveKitchens, type Kitchen } from '../api/organisation'
import { fetchCategories, fetchMeals, type Meal, type MenuCategory } from '../api/menu'
import {
  createDiscountRule,
  deleteDiscountRule,
  fetchDiscountRules,
  fetchEntitlementSettings,
  updateDiscountRule,
  updateEntitlementSettings,
  type DiscountRule,
  type DiscountScopeType,
  type DiscountType,
} from '../api/pricing'
import { formatNaira, nairaToKobo, parseNairaInput } from '../lib/money'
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
import { Badge, Button, Input, Select } from '../components/ui'

const PAGE_SIZE = 12

const SCOPE_OPTIONS: Array<{ value: DiscountScopeType | 'all'; label: string }> = [
  { value: 'all', label: 'All scopes' },
  { value: 'global', label: 'Global' },
  { value: 'kitchen', label: 'Kitchen' },
  { value: 'category', label: 'Category' },
  { value: 'kitchen_category', label: 'Kitchen + category' },
  { value: 'meal', label: 'Meal' },
]

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}

function scopeLabel(rule: DiscountRule) {
  switch (rule.scope_type) {
    case 'global':
      return 'All kitchens'
    case 'kitchen':
      return rule.kitchen_name ?? 'Kitchen'
    case 'category':
      return rule.category_name ?? 'Category'
    case 'kitchen_category':
      return `${rule.kitchen_name ?? 'Kitchen'} · ${rule.category_name ?? 'Category'}`
    case 'meal':
      return rule.meal_name ?? 'Meal'
    default:
      return rule.scope_type
  }
}

function toLocalInput(iso: string | null | undefined) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function fromLocalInput(value: string) {
  return new Date(value).toISOString()
}

type RuleForm = {
  scope_type: DiscountScopeType
  kitchen_uuid: string
  category_uuid: string
  meal_uuid: string
  discount_type: DiscountType
  discount_percent: string
  discount_flat_naira: string
  effective_from: string
  effective_to: string
  is_active: boolean
}

const emptyRuleForm = (): RuleForm => ({
  scope_type: 'global',
  kitchen_uuid: '',
  category_uuid: '',
  meal_uuid: '',
  discount_type: 'flat',
  discount_percent: '20',
  discount_flat_naira: '1000',
  effective_from: toLocalInput(new Date().toISOString()),
  effective_to: '',
  is_active: true,
})

function ruleToForm(rule: DiscountRule): RuleForm {
  return {
    scope_type: rule.scope_type,
    kitchen_uuid: rule.kitchen_id ?? '',
    category_uuid: rule.category_id ?? '',
    meal_uuid: rule.meal_id ?? '',
    discount_type: rule.discount_type ?? 'percent',
    discount_percent: String(rule.discount_percent),
    discount_flat_naira: String(
      Math.round((rule.discount_flat_kobo ?? 100000) / 100),
    ),
    effective_from: toLocalInput(rule.effective_from),
    effective_to: toLocalInput(rule.effective_to),
    is_active: rule.is_active,
  }
}

function formatRuleDiscount(rule: DiscountRule) {
  if (rule.discount_type === 'flat') {
    return formatNaira(rule.discount_flat_kobo ?? 0)
  }
  return `${rule.discount_percent}%`
}

export function PricingPage() {
  const [loading, setLoading] = useState(true)
  const [rules, setRules] = useState<DiscountRule[]>([])
  const [meta, setMeta] = useState<PageMeta>(emptyPageMeta(PAGE_SIZE))
  const [page, setPage] = useState(1)
  const [scopeFilter, setScopeFilter] = useState('all')
  const [kitchens, setKitchens] = useState<Kitchen[]>([])
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [meals, setMeals] = useState<Meal[]>([])
  const [limit, setLimit] = useState(1)
  const [limitDraft, setLimitDraft] = useState(1)
  const [savingSettings, setSavingSettings] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editingRule, setEditingRule] = useState<DiscountRule | null>(null)
  const [form, setForm] = useState<RuleForm>(emptyRuleForm)
  const [saving, setSaving] = useState(false)
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false)
  const [toggleConfirm, setToggleConfirm] = useState<DiscountRule | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState<DiscountRule | null>(null)

  async function loadRules() {
    setLoading(true)
    try {
      const result = await fetchDiscountRules({
        scope_type: scopeFilter,
        page,
        perPage: PAGE_SIZE,
      })
      setRules(result.items)
      setMeta(result.meta)
    } catch (error) {
      toast.error('Could not load discount rules', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void fetchAllActiveKitchens()
      .then(setKitchens)
      .catch(() => setKitchens([]))
    void fetchEntitlementSettings()
      .then((settings) => {
        setLimit(settings.staff_daily_discount_limit)
        setLimitDraft(settings.staff_daily_discount_limit)
      })
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    setPage(1)
  }, [scopeFilter])

  useEffect(() => {
    void loadRules()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, scopeFilter])

  useEffect(() => {
    const kitchenUuid = form.kitchen_uuid || kitchens[0]?.id
    if (!kitchenUuid) {
      setCategories([])
      return
    }
    if (
      form.scope_type === 'category' ||
      form.scope_type === 'kitchen_category' ||
      form.scope_type === 'meal'
    ) {
      void fetchCategories({
        kitchen_uuid: kitchenUuid,
        active_only: true,
        perPage: 100,
      })
        .then((result) => setCategories(result.items))
        .catch(() => setCategories([]))
    }
  }, [form.scope_type, form.kitchen_uuid, kitchens])

  useEffect(() => {
    if (form.scope_type !== 'meal') {
      setMeals([])
      return
    }
    const kitchenUuid = form.kitchen_uuid || kitchens[0]?.id
    void fetchMeals({
      kitchen_uuid: kitchenUuid,
      category_uuid: form.category_uuid || undefined,
      active_only: true,
      perPage: 100,
    })
      .then((result) => setMeals(result.items))
      .catch(() => setMeals([]))
  }, [form.scope_type, form.kitchen_uuid, form.category_uuid, kitchens])

  function bumpLimit(delta: number) {
    setLimitDraft((current) => Math.min(10, Math.max(1, current + delta)))
  }

  async function saveSettings() {
    if (!Number.isInteger(limitDraft) || limitDraft < 1 || limitDraft > 10) {
      toast.error('Daily limit must be between 1 and 10')
      return
    }
    setSavingSettings(true)
    try {
      const updated = await updateEntitlementSettings({
        staff_daily_discount_limit: limitDraft,
      })
      setLimit(updated.staff_daily_discount_limit)
      setLimitDraft(updated.staff_daily_discount_limit)
      toast.success('Entitlement settings saved')
    } catch (error) {
      toast.error('Could not save settings', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSavingSettings(false)
    }
  }

  function openCreate() {
    setEditingRule(null)
    setForm({
      ...emptyRuleForm(),
      kitchen_uuid: kitchens[0]?.id ?? '',
    })
    setDrawerOpen(true)
  }

  function openEdit(rule: DiscountRule) {
    setEditingRule(rule)
    setForm(ruleToForm(rule))
    setDrawerOpen(true)
  }

  function closeDrawer() {
    if (saving || saveConfirmOpen) return
    setDrawerOpen(false)
    setEditingRule(null)
  }

  function validateRuleForm(): boolean {
    if (form.discount_type === 'percent') {
      const percent = Number(form.discount_percent)
      if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
        toast.error('Discount must be 0–100%')
        return false
      }
    } else {
      const naira = parseNairaInput(form.discount_flat_naira)
      if (naira === null || naira < 1) {
        toast.error('Flat subsidy must be at least ₦1')
        return false
      }
    }
    if (!editingRule && !form.effective_from) {
      toast.error('Start date is required')
      return false
    }

    if (editingRule) return true

    const needsKitchen =
      form.scope_type === 'kitchen' || form.scope_type === 'kitchen_category'
    const needsCategory =
      form.scope_type === 'category' || form.scope_type === 'kitchen_category'
    const needsMeal = form.scope_type === 'meal'

    if (needsKitchen && !form.kitchen_uuid) {
      toast.error('Pick a kitchen')
      return false
    }
    if (needsCategory && !form.category_uuid) {
      toast.error('Pick a category')
      return false
    }
    if (needsMeal && !form.meal_uuid) {
      toast.error('Pick a meal')
      return false
    }
    return true
  }

  function requestSaveRule() {
    if (!validateRuleForm()) return
    setSaveConfirmOpen(true)
  }

  async function submitRule() {
    if (!validateRuleForm()) {
      setSaveConfirmOpen(false)
      return
    }

    const needsKitchen =
      form.scope_type === 'kitchen' || form.scope_type === 'kitchen_category'
    const needsMeal = form.scope_type === 'meal'
    const discountPayload =
      form.discount_type === 'flat'
        ? {
            discount_type: 'flat' as const,
            discount_flat_kobo: nairaToKobo(
              parseNairaInput(form.discount_flat_naira) ?? 1000,
            ),
          }
        : {
            discount_type: 'percent' as const,
            discount_bps: Math.round(Number(form.discount_percent) * 100),
          }

    setSaving(true)
    try {
      if (editingRule) {
        await updateDiscountRule(editingRule.id, {
          ...discountPayload,
          effective_to: form.effective_to
            ? fromLocalInput(form.effective_to)
            : null,
          is_active: form.is_active,
        })
        toast.success('Discount rule updated')
      } else {
        await createDiscountRule({
          scope_type: form.scope_type,
          kitchen_uuid: needsKitchen ? form.kitchen_uuid : undefined,
          category_uuid:
            form.scope_type === 'category' ||
            form.scope_type === 'kitchen_category'
              ? form.category_uuid
              : undefined,
          meal_uuid: needsMeal ? form.meal_uuid : undefined,
          ...discountPayload,
          effective_from: fromLocalInput(form.effective_from),
          effective_to: form.effective_to
            ? fromLocalInput(form.effective_to)
            : undefined,
          is_active: form.is_active,
        })
        toast.success('Discount rule created')
      }
      setSaveConfirmOpen(false)
      setDrawerOpen(false)
      setEditingRule(null)
      setForm(emptyRuleForm())
      await loadRules()
    } catch (error) {
      toast.error(
        editingRule ? 'Could not update rule' : 'Could not create rule',
        {
          description: errorMessage(error, 'Try again.'),
        },
      )
    } finally {
      setSaving(false)
    }
  }

  async function applyToggle() {
    if (!toggleConfirm) return
    setSaving(true)
    try {
      await updateDiscountRule(toggleConfirm.id, {
        is_active: !toggleConfirm.is_active,
      })
      setToggleConfirm(null)
      toast.success(toggleConfirm.is_active ? 'Rule deactivated' : 'Rule activated')
      await loadRules()
    } catch (error) {
      toast.error('Could not update rule', {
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
      await deleteDiscountRule(deleteConfirm.id)
      setDeleteConfirm(null)
      toast.success('Discount rule deleted')
      await loadRules()
    } catch (error) {
      toast.error('Could not delete rule', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  const columns = useMemo<DataTableColumn<DiscountRule>[]>(
    () => [
      {
        id: 'scope',
        header: 'Scope',
        cell: (rule) => (
          <div>
            <p className="font-medium text-ink capitalize">
              {rule.scope_type.replaceAll('_', ' ')}
            </p>
            <p className="text-xs text-ink-muted">{scopeLabel(rule)}</p>
          </div>
        ),
      },
      {
        id: 'discount',
        header: 'Discount',
        className: 'tabular-nums',
        cell: (rule) => (
          <div>
            <p className="font-medium text-ink">{formatRuleDiscount(rule)}</p>
            <p className="text-xs text-ink-muted capitalize">
              {rule.discount_type === 'flat' ? 'Flat / order' : 'Percent'}
            </p>
          </div>
        ),
      },
      {
        id: 'window',
        header: 'Effective',
        cell: (rule) => (
          <div className="text-xs text-ink-muted">
            <p>From {new Date(rule.effective_from).toLocaleString()}</p>
            <p>
              {rule.effective_to
                ? `To ${new Date(rule.effective_to).toLocaleString()}`
                : 'No end'}
            </p>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: (rule) => (
          <Badge tone={rule.is_active ? 'success' : 'neutral'}>
            {rule.is_active ? 'Active' : 'Inactive'}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: (rule) => (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              className="h-9 rounded-xl px-3"
              onClick={() => openEdit(rule)}
            >
              Edit
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-9 rounded-xl px-3"
              onClick={() => setToggleConfirm(rule)}
            >
              {rule.is_active ? 'Deactivate' : 'Activate'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-9 rounded-xl border-danger/30 bg-danger-muted px-3 text-danger hover:border-danger/50"
              onClick={() => setDeleteConfirm(rule)}
            >
              Delete
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  const needsKitchen =
    form.scope_type === 'kitchen' ||
    form.scope_type === 'kitchen_category' ||
    form.scope_type === 'meal'
  const needsCategory =
    form.scope_type === 'category' ||
    form.scope_type === 'kitchen_category' ||
    form.scope_type === 'meal'

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Pricing"
        description="Staff subsidy rules and daily entitlement. Flat ₦1,000 off per order is the default; percent rules remain available. Most specific scope wins at checkout."
        actions={
          <Button
            type="button"
            className="h-10 rounded-full px-4"
            onClick={openCreate}
          >
            <Plus className="size-4" aria-hidden />
            New rule
          </Button>
        }
      />

      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 max-w-xl">
            <h2 className="text-sm font-semibold text-ink">Daily discount</h2>
            <p className="mt-1 text-sm leading-relaxed text-ink-muted">
              Staff-discounted orders allowed per person each site-local day.
              Further orders that day use base price.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-2xl border border-border bg-canvas p-1 shadow-sm">
              <button
                type="button"
                aria-label="Decrease daily limit"
                className={cn(
                  'inline-flex size-10 items-center justify-center rounded-xl text-ink transition',
                  'hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40',
                )}
                disabled={limitDraft <= 1 || savingSettings}
                onClick={() => bumpLimit(-1)}
              >
                <Minus className="size-4" aria-hidden />
              </button>
              <div className="min-w-[4.5rem] px-2 text-center">
                <p className="text-2xl font-semibold tabular-nums leading-none text-ink">
                  {limitDraft}
                </p>
                <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                  / day
                </p>
              </div>
              <button
                type="button"
                aria-label="Increase daily limit"
                className={cn(
                  'inline-flex size-10 items-center justify-center rounded-xl text-ink transition',
                  'hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40',
                )}
                disabled={limitDraft >= 10 || savingSettings}
                onClick={() => bumpLimit(1)}
              >
                <Plus className="size-4" aria-hidden />
              </button>
            </div>
            <Button
              type="button"
              className="h-11 rounded-xl px-5"
              disabled={savingSettings || limitDraft === limit}
              onClick={() => void saveSettings()}
            >
              {savingSettings ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
        {limitDraft !== limit ? (
          <p className="mt-3 text-xs text-ink-muted">
            Unsaved change — currently live limit is {limit} / day.
          </p>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Select
          label="Scope filter"
          value={scopeFilter}
          options={SCOPE_OPTIONS}
          onChange={setScopeFilter}
        />
      </div>

      {loading && rules.length === 0 ? (
        <PageLoading label="Loading pricing…">
          <ListPageSkeleton />
        </PageLoading>
      ) : rules.length === 0 ? (
        <EmptyState
          title="No discount rules"
          description="Create a global staff discount to get started. Kitchen and meal rules override it when more specific."
          action={
            <Button
              type="button"
              className="h-10 rounded-full px-4"
              onClick={openCreate}
            >
              New rule
            </Button>
          }
        />
      ) : (
        <DataTable
          columns={columns}
          rows={rules}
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
        title={editingRule ? 'Edit discount rule' : 'New discount rule'}
        description={
          editingRule
            ? 'Scope stays fixed. Update discount, end date, or status.'
            : 'Resolution order: meal → kitchen+category → category → kitchen → global.'
        }
        onClose={closeDrawer}
      >
        <div className="space-y-4">
          {editingRule ? (
            <div className="rounded-xl border border-border bg-canvas/60 px-3.5 py-3">
              <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                Scope
              </p>
              <p className="mt-1 text-sm font-semibold capitalize text-ink">
                {editingRule.scope_type.replaceAll('_', ' ')}
              </p>
              <p className="mt-0.5 text-sm text-ink-muted">
                {scopeLabel(editingRule)}
              </p>
              <p className="mt-2 text-xs text-ink-muted">
                Started {new Date(editingRule.effective_from).toLocaleString()}
              </p>
            </div>
          ) : (
            <>
              <Select
                label="Scope"
                value={form.scope_type}
                options={SCOPE_OPTIONS.filter((o) => o.value !== 'all')}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    scope_type: value as DiscountScopeType,
                  }))
                }
                fullWidth
              />
              {needsKitchen ? (
                <Select
                  label="Kitchen"
                  value={form.kitchen_uuid}
                  options={kitchens.map((kitchen) => ({
                    value: kitchen.id,
                    label: kitchen.name,
                  }))}
                  onChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      kitchen_uuid: value,
                      category_uuid: '',
                      meal_uuid: '',
                    }))
                  }
                  fullWidth
                />
              ) : null}
              {needsCategory ? (
                <Select
                  label="Category"
                  value={form.category_uuid}
                  options={categories.map((category) => ({
                    value: category.id,
                    label: category.name,
                  }))}
                  onChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      category_uuid: value,
                      meal_uuid: '',
                    }))
                  }
                  fullWidth
                />
              ) : null}
              {form.scope_type === 'meal' ? (
                <Select
                  label="Meal"
                  value={form.meal_uuid}
                  options={meals.map((meal) => ({
                    value: meal.id,
                    label: meal.name,
                  }))}
                  onChange={(value) =>
                    setForm((current) => ({ ...current, meal_uuid: value }))
                  }
                  fullWidth
                />
              ) : null}
            </>
          )}
          <Select
            label="Discount type"
            value={form.discount_type}
            options={[
              { value: 'flat', label: 'Flat amount (per order)' },
              { value: 'percent', label: 'Percent' },
            ]}
            onChange={(value) =>
              setForm((current) => ({
                ...current,
                discount_type: value as DiscountType,
              }))
            }
            fullWidth
          />
          {form.discount_type === 'flat' ? (
            <FormField label="Flat subsidy (₦)" htmlFor="discount-flat" required>
              <Input
                id="discount-flat"
                type="number"
                min={1}
                step={1}
                value={form.discount_flat_naira}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    discount_flat_naira: event.target.value,
                  }))
                }
              />
            </FormField>
          ) : (
            <FormField label="Discount %" htmlFor="discount-percent" required>
              <Input
                id="discount-percent"
                type="number"
                min={0}
                max={100}
                step={0.01}
                value={form.discount_percent}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    discount_percent: event.target.value,
                  }))
                }
              />
            </FormField>
          )}
          {!editingRule ? (
            <FormField label="Effective from" htmlFor="effective-from" required>
              <Input
                id="effective-from"
                type="datetime-local"
                value={form.effective_from}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    effective_from: event.target.value,
                  }))
                }
              />
            </FormField>
          ) : null}
          <FormField label="Effective to (optional)" htmlFor="effective-to">
            <Input
              id="effective-to"
              type="datetime-local"
              value={form.effective_to}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  effective_to: event.target.value,
                }))
              }
            />
          </FormField>
          {editingRule ? (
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
          ) : null}
          <Button
            type="button"
            className="h-10 w-full rounded-xl"
            disabled={saving}
            onClick={requestSaveRule}
          >
            {editingRule ? 'Save changes' : 'Create rule'}
          </Button>
        </div>
      </Drawer>

      <ConfirmDialog
        open={saveConfirmOpen}
        title={
          editingRule ? 'Save changes to this rule?' : 'Create this discount rule?'
        }
        description={
          <>
            <span className="capitalize">
              {form.scope_type.replaceAll('_', ' ')}
            </span>
            {' · '}
            {form.discount_type === 'flat'
              ? `₦${form.discount_flat_naira || '0'} flat / order`
              : `${form.discount_percent}% staff discount`}
            {form.effective_to ? ' with an end date' : ' with no end date'}. Most
            specific active rules win at checkout.
          </>
        }
        confirmLabel={editingRule ? 'Save changes' : 'Create rule'}
        cancelLabel="Back"
        busy={saving}
        onCancel={() => {
          if (!saving) setSaveConfirmOpen(false)
        }}
        onConfirm={() => void submitRule()}
      />

      <ConfirmDialog
        open={Boolean(toggleConfirm)}
        title={
          toggleConfirm?.is_active
            ? 'Deactivate this rule?'
            : 'Activate this rule?'
        }
        description="Checkout uses the most specific active rule in effect for each meal."
        confirmLabel={toggleConfirm?.is_active ? 'Deactivate' : 'Activate'}
        tone={toggleConfirm?.is_active ? 'danger' : 'brand'}
        busy={saving}
        onCancel={() => {
          if (!saving) setToggleConfirm(null)
        }}
        onConfirm={() => void applyToggle()}
      />

      <ConfirmDialog
        open={Boolean(deleteConfirm)}
        title="Delete this discount rule?"
        description="This permanently removes the rule. Past orders keep their recorded prices."
        confirmLabel="Delete rule"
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
