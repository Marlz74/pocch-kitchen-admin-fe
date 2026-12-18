import { useEffect, useMemo, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '../lib/cn'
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
import {
  formatNaira,
  formatNairaInput,
  koboToNairaInput,
  nairaToKobo,
  parseNairaInput,
} from '../lib/money'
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
import { errorMessage } from '../lib/errors'

const PAGE_SIZE = 12

const SCOPE_OPTIONS: Array<{ value: DiscountScopeType | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'category_type', label: 'All food' },
  { value: 'category', label: 'Food category' },
  { value: 'meal', label: 'Meal' },
]

/** What a new rule can apply to. Drinks and snacks are never discounted. */
type AppliesTo = 'category_type' | 'category' | 'meal'

const APPLIES_TO_OPTIONS: Array<{ value: AppliesTo; label: string }> = [
  { value: 'category_type', label: 'All food (rice, soup, swallow…)' },
  { value: 'category', label: 'One food category' },
  { value: 'meal', label: 'One meal' },
]

function scopeTypeLabel(scope: DiscountScopeType) {
  switch (scope) {
    case 'category_type':
      return 'All food'
    case 'category':
    case 'kitchen_category':
      return 'Food category'
    case 'meal':
      return 'Meal'
    default:
      return scope.replaceAll('_', ' ')
  }
}

function scopeLabel(rule: DiscountRule) {
  switch (rule.scope_type) {
    case 'category_type':
      return rule.kitchen_name ? `Every food meal · ${rule.kitchen_name}` : 'Every food meal'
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
  scope_type: 'category_type',
  kitchen_uuid: '',
  category_uuid: '',
  meal_uuid: '',
  discount_type: 'flat',
  discount_percent: '20',
  discount_flat_naira: formatNairaInput('1000'),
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
    discount_flat_naira: koboToNairaInput(rule.discount_flat_kobo ?? 100000),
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
  const [meals, setMeals] = useState<Meal[]>([])
  const [mealSearch, setMealSearch] = useState('')
  const [debouncedMealSearch, setDebouncedMealSearch] = useState('')
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null)
  const [foodCategories, setFoodCategories] = useState<MenuCategory[]>([])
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
    const id = window.setTimeout(() => setDebouncedMealSearch(mealSearch.trim()), 250)
    return () => window.clearTimeout(id)
  }, [mealSearch])

  useEffect(() => {
    if (!drawerOpen || editingRule || form.scope_type !== 'meal') {
      return
    }
    const kitchenUuid = form.kitchen_uuid || kitchens[0]?.id
    if (!kitchenUuid) {
      setMeals([])
      return
    }
    let cancelled = false
    void fetchMeals({
      kitchen_uuid: kitchenUuid,
      search: debouncedMealSearch || undefined,
      active_only: true,
      perPage: 40,
    })
      .then((result) => {
        if (!cancelled) {
          setMeals(
            result.items.filter(
              (meal) => !meal.category_type || meal.category_type === 'food',
            ),
          )
        }
      })
      .catch(() => {
        if (!cancelled) setMeals([])
      })
    return () => {
      cancelled = true
    }
  }, [
    drawerOpen,
    editingRule,
    form.scope_type,
    form.kitchen_uuid,
    kitchens,
    debouncedMealSearch,
  ])

  useEffect(() => {
    if (!drawerOpen || editingRule || form.scope_type !== 'category') {
      return
    }
    const kitchenUuid = form.kitchen_uuid || kitchens[0]?.id
    if (!kitchenUuid) return
    let cancelled = false
    void fetchCategories({ kitchen_uuid: kitchenUuid, active_only: true, perPage: 100 })
      .then((result) => {
        if (!cancelled) {
          setFoodCategories(result.items.filter((c) => (c.type ?? 'food') === 'food'))
        }
      })
      .catch(() => {
        if (!cancelled) setFoodCategories([])
      })
    return () => {
      cancelled = true
    }
  }, [drawerOpen, editingRule, form.scope_type, form.kitchen_uuid, kitchens])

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
    setSelectedMeal(null)
    setMealSearch('')
    setDebouncedMealSearch('')
    setForm({
      ...emptyRuleForm(),
      kitchen_uuid: kitchens[0]?.id ?? '',
    })
    setDrawerOpen(true)
  }

  const mealOptions = useMemo(() => {
    const byId = new Map(meals.map((meal) => [meal.id, meal]))
    if (selectedMeal && !byId.has(selectedMeal.id)) {
      byId.set(selectedMeal.id, selectedMeal)
    }
    return Array.from(byId.values()).map((meal) => ({
      value: meal.id,
      label: meal.name,
    }))
  }, [meals, selectedMeal])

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

    if (form.scope_type === 'category' && !form.category_uuid) {
      toast.error('Pick a food category')
      return false
    }
    if (form.scope_type === 'meal' && !form.meal_uuid) {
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
        const scopePayload =
          form.scope_type === 'category_type'
            ? {
                scope_type: 'category_type' as const,
                category_type: 'food' as const,
                kitchen_uuid: form.kitchen_uuid || undefined,
              }
            : form.scope_type === 'category'
              ? { scope_type: 'category' as const, category_uuid: form.category_uuid }
              : { scope_type: 'meal' as const, meal_uuid: form.meal_uuid }
        await createDiscountRule({
          ...scopePayload,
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
              {scopeTypeLabel(rule.scope_type)}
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
              {rule.discount_type === 'flat' ? 'Flat / meal unit' : 'Percent / meal unit'}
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

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Pricing"
        description="Staff discount for meal. Daily limit is how many meal units each staff member can discount per day."
        actions={
          <Button
            type="button"
            className="h-10 rounded-full px-4"
            onClick={openCreate}
          >
            <Plus className="size-4" aria-hidden />
            New discount
          </Button>
        }
      />

      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 max-w-xl">
            <h2 className="text-sm font-semibold text-ink">Daily discount</h2>
            <p className="mt-1 text-sm leading-relaxed text-ink-muted">
              Discounted meal units allowed per staff member each day.
              Extra units of the discount meal (and all other meals) stays at full price.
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
                  / unit meal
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
            Unsaved change — currently live limit is {limit} / unit meal.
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
          description="Create a meal discount to get started. Pick the subsidised meal and the flat or percent amount off each discounted unit."
          action={
            <Button
              type="button"
              className="h-10 rounded-full px-4"
              onClick={openCreate}
            >
              New discount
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
        title={editingRule ? 'Edit discount' : 'New discount'}
        description={
          editingRule
            ? 'What it applies to stays fixed. Update discount, end date, or status.'
            : 'Staff discounts apply to food only. Drinks and snacks are always full price.'
        }
        onClose={closeDrawer}
      >
        <div className="space-y-4">
          {editingRule ? (
            <div className="rounded-xl border border-border bg-canvas/60 px-3.5 py-3">
              <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                {scopeTypeLabel(editingRule.scope_type)}
              </p>
              <p className="mt-1 text-sm font-semibold capitalize text-ink">
                {scopeLabel(editingRule)}
              </p>
              <p className="mt-2 text-xs text-ink-muted">
                Started {new Date(editingRule.effective_from).toLocaleString()}
              </p>
            </div>
          ) : (
            <>
              <Select
                label="Kitchen"
                value={form.kitchen_uuid}
                options={kitchens.map((kitchen) => ({
                  value: kitchen.id,
                  label: kitchen.name,
                }))}
                onChange={(value) => {
                  setSelectedMeal(null)
                  setMealSearch('')
                  setDebouncedMealSearch('')
                  setForm((current) => ({
                    ...current,
                    kitchen_uuid: value,
                    category_uuid: '',
                    meal_uuid: '',
                  }))
                }}
                fullWidth
              />
              <Select
                label="Applies to"
                value={form.scope_type}
                options={APPLIES_TO_OPTIONS}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    scope_type: value as AppliesTo,
                    category_uuid: '',
                    meal_uuid: '',
                  }))
                }
                fullWidth
              />
              {form.scope_type === 'category_type' ? (
                <p className="rounded-xl border border-border bg-canvas/60 px-3.5 py-3 text-xs text-ink-muted">
                  Covers every category marked Food, including ones you add later.
                  A rule for one category or meal takes priority over this one.
                </p>
              ) : null}
              {form.scope_type === 'category' ? (
                <Select
                  label="Food category"
                  value={form.category_uuid}
                  options={foodCategories.map((c) => ({ value: c.id, label: c.name }))}
                  placeholder="Pick a category"
                  emptyMessage="No food categories. Set a category's type to Food on the Menu page."
                  onChange={(value) =>
                    setForm((current) => ({ ...current, category_uuid: value }))
                  }
                  fullWidth
                />
              ) : null}
              {form.scope_type === 'meal' ? (
                <Select
                  label="Discount meal"
                  value={form.meal_uuid}
                  options={mealOptions}
                  searchable
                  searchPlaceholder="Search meals…"
                  emptyMessage="No meals match"
                  onSearchChange={setMealSearch}
                  onChange={(value) => {
                    const meal =
                      meals.find((item) => item.id === value) ??
                      (selectedMeal?.id === value ? selectedMeal : null)
                    setSelectedMeal(meal)
                    setForm((current) => ({
                      ...current,
                      meal_uuid: value,
                    }))
                  }}
                  fullWidth
                />
              ) : null}
            </>
          )}
          <Select
            label="Discount type"
            value={form.discount_type}
            options={[
              { value: 'flat', label: 'Flat amount (per meal unit)' },
              { value: 'percent', label: 'Percent (per meal unit)' },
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
            <FormField label="Flat off each unit (₦)" htmlFor="discount-flat" required>
              <Input
                id="discount-flat"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={form.discount_flat_naira}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    discount_flat_naira: formatNairaInput(event.target.value),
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
            {editingRule ? 'Save changes' : 'Create discount'}
          </Button>
        </div>
      </Drawer>

      <ConfirmDialog
        open={saveConfirmOpen}
        title={
          editingRule ? 'Save changes to this discount?' : 'Create this discount?'
        }
        description={
          <>
            Meal discount
            {' · '}
            {form.discount_type === 'flat'
              ? `₦${form.discount_flat_naira || '0'} off each discounted unit`
              : `${form.discount_percent}% off each discounted unit`}
            {form.effective_to ? ' with an end date' : ' with no end date'}.
          </>
        }
        confirmLabel={editingRule ? 'Save changes' : 'Create discount'}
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
            ? 'Deactivate this discount?'
            : 'Activate this discount?'
        }
        description="Checkout uses active meal discounts for staff entitlement."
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
        title="Delete this discount?"
        description="This permanently removes the discount. Past orders keep their recorded prices."
        confirmLabel="Delete discount"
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
