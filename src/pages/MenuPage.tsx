import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { toast } from 'sonner'
import {
  createCategory,
  createMeal,
  fetchAllCategories,
  fetchAvailability,
  fetchCategories,
  fetchMeals,
  updateCategory,
  updateMeal,
  upsertAvailability,
  CATEGORY_TYPE_OPTIONS,
  DEFAULT_PREP_MINUTES,
  type Meal,
  type MealAvailability,
  type MenuCategory,
  type MenuCategoryType,
} from '../api/menu'
import { emptyPageMeta, fetchAllPages, type PageMeta } from '../api/pagination'
import { fetchStockItems, type StockItem } from '../api/stock'
import { ConfirmDialog } from '../components/patterns/ConfirmDialog'
import {
  DataTable,
  type DataTableColumn,
} from '../components/patterns/DataTable'
import { Drawer } from '../components/patterns/Drawer'
import { EmptyState } from '../components/patterns/EmptyState'
import { FormField } from '../components/patterns/FormField'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { Pagination } from '../components/patterns/Pagination'
import {
  BoardPageSkeleton,
  ListPageSkeleton,
} from '../components/patterns/pageSkeletons'
import { Badge, Button, Input, Select, Switch } from '../components/ui'
import { useMe } from '../context/Me'
import { useWorkspaceScope } from '../context/WorkspaceScope'
import { usePaginatedQuery } from '../hooks/usePaginatedQuery'
import { cn } from '../lib/cn'
import {
  formatNaira,
  formatNairaInput,
  koboToNairaInput,
  nairaToKobo,
  parseNairaInput,
} from '../lib/money'
import { localIsoDate } from '../lib/dates'
import { errorMessage } from '../lib/errors'

type Tab = 'catalogue' | 'today'
type StatusFilter = 'all' | 'active' | 'inactive'

type MealFormState = {
  name: string
  categoryId: string
  priceNaira: string
  prepMinutes: string
  description: string
  isActive: boolean
}

function categoryTypeLabel(type: MenuCategoryType | null | undefined) {
  return CATEGORY_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? 'Food'
}

/** Food is the only type that gets the staff discount. */
function CategoryTypeBadge({
  type,
}: {
  type: MenuCategoryType | null | undefined
}) {
  const value = type ?? 'food'
  return (
    <Badge
      tone={value === 'food' ? 'brand' : 'neutral'}
      className="font-medium"
    >
      {categoryTypeLabel(value)}
    </Badge>
  )
}

type DayRow = {
  meal: Meal
  portions: string
  isAvailable: boolean
  remaining: number | null
  inventoryLinked: boolean
}

function todayIso() {
  return localIsoDate()
}

function shiftDate(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00`)
  date.setDate(date.getDate() + days)
  return localIsoDate(date)
}

function formatBoardDate(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${iso}T12:00:00`))
}

function emptyMealForm(categoryId = ''): MealFormState {
  return {
    name: '',
    categoryId,
    priceNaira: '1,500',
    prepMinutes: String(DEFAULT_PREP_MINUTES),
    description: '',
    isActive: true,
  }
}

/** Today's board rows: each meal with its availability and linked stock. */
function buildDayRows(
  meals: Meal[],
  availability: MealAvailability[],
  stockItems: StockItem[],
): DayRow[] {
  const byMeal = new Map(availability.map((row) => [row.meal_id, row]))
  const stockByMeal = new Map(
    stockItems
      .filter((item) => item.meal?.id)
      .map((item) => [item.meal!.id, item] as const),
  )
  return meals.map((meal) => {
    const slot = byMeal.get(meal.id)
    const stock = stockByMeal.get(meal.id)
    const linked = Boolean(slot?.inventory_linked) || Boolean(stock)
    const sellableFromStock = stock
      ? Math.floor(
          Math.max(0, stock.remaining_quantity) /
            Math.max(1, stock.meal?.quantity_per_sale ?? 1),
        )
      : null
    return {
      meal,
      portions: String(slot?.portions_total ?? 0),
      isAvailable: slot?.is_available ?? false,
      remaining: linked
        ? (slot?.sellable_remaining ?? sellableFromStock)
        : slot
          ? slot.portions_remaining
          : null,
      inventoryLinked: linked,
    }
  })
}

const CATALOGUE_PAGE_SIZE = 15
const BOARD_PAGE_SIZE = 15
const CATEGORY_PAGE_SIZE = 15

export function MenuPage() {
  const {
    kitchen: workspaceKitchen,
    setKitchen: setWorkspaceKitchen,
    kitchenLabel,
    kitchens,
    kitchensReady,
  } = useWorkspaceScope()
  const { hasPermission } = useMe()
  // Counter and kitchen staff set today's menu and sold-out only;
  // editing meals, prices and categories needs "Manage the menu".
  const canEditMenu = hasPermission('menu.manage')
  const [tab, setTab] = useState<Tab>(canEditMenu ? 'catalogue' : 'today')
  // Category options per kitchen, so switching back and forth doesn't refetch.
  const [categoryCache, setCategoryCache] = useState<Record<string, MenuCategory[]>>({})
  const [saving, setSaving] = useState(false)

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState('all')

  const [mealDialogOpen, setMealDialogOpen] = useState(false)
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null)
  const [mealForm, setMealForm] = useState<MealFormState>(emptyMealForm())

  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [categoryQuery, setCategoryQuery] = useState('')
  const [newCategoryName, setNewCategoryName] = useState('')
  const [newCategoryType, setNewCategoryType] =
    useState<MenuCategoryType>('food')
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null,
  )
  const [editingCategoryName, setEditingCategoryName] = useState('')

  const [confirmMeal, setConfirmMeal] = useState<{
    meal: Meal
    nextActive: boolean
  } | null>(null)

  const [boardDate, setBoardDate] = useState(todayIso)
  const [boardPageState, setBoardPageState] = useState({ key: '', page: 1 })
  const [boardReload, setBoardReload] = useState(0)
  const [boardLoadedKey, setBoardLoadedKey] = useState<string | null>(null)
  const [boardMeta, setBoardMeta] = useState<PageMeta>(
    emptyPageMeta(BOARD_PAGE_SIZE),
  )
  const [dayRows, setDayRows] = useState<DayRow[]>([])
  const [boardDirty, setBoardDirty] = useState(false)
  const [confirmSaveBoard, setConfirmSaveBoard] = useState(false)

  const kitchenUuid = useMemo(() => {
    if (workspaceKitchen === 'all') return kitchens[0]?.id ?? ''
    return (
      kitchens.find(
        (k) =>
          k.code.toLowerCase() === workspaceKitchen ||
          k.id === workspaceKitchen,
      )?.id ??
      kitchens[0]?.id ??
      ''
    )
  }, [kitchens, workspaceKitchen])

  const categories = useMemo(
    () => categoryCache[kitchenUuid] ?? [],
    [categoryCache, kitchenUuid],
  )
  const categoriesReady = !kitchenUuid || kitchenUuid in categoryCache

  // "All kitchens" isn't a thing on this page: pin the workspace to the kitchen shown.
  useEffect(() => {
    if (workspaceKitchen !== 'all' || !kitchenUuid) return
    const selected = kitchens.find((k) => k.id === kitchenUuid)
    if (selected) setWorkspaceKitchen(selected.code.toLowerCase())
  }, [workspaceKitchen, kitchenUuid, kitchens, setWorkspaceKitchen])

  const loadCategoryOptions = useCallback(async (selectedId: string) => {
    const items = await fetchAllCategories({ kitchen_uuid: selectedId })
    setCategoryCache((current) => ({ ...current, [selectedId]: items }))
    return items
  }, [])

  // Categories: once per kitchen (refreshed after a category is changed).
  useEffect(() => {
    if (!kitchenUuid || categoriesReady) return
    let active = true
    fetchAllCategories({ kitchen_uuid: kitchenUuid })
      .then((items) => {
        if (active) setCategoryCache((current) => ({ ...current, [kitchenUuid]: items }))
      })
      .catch((error) => {
        if (!active) return
        setCategoryCache((current) => ({ ...current, [kitchenUuid]: [] }))
        toast.error('Could not load menu', {
          description: errorMessage(error, 'Try again.'),
        })
      })
    return () => {
      active = false
    }
  }, [kitchenUuid, categoriesReady])

  const catalogue = usePaginatedQuery<
    Meal,
    { kitchenUuid: string; statusFilter: StatusFilter; categoryFilter: string }
  >({
    params: { kitchenUuid, statusFilter, categoryFilter },
    search: query,
    perPage: CATALOGUE_PAGE_SIZE,
    enabled: tab === 'catalogue' && Boolean(kitchenUuid),
    fetchPage: ({ params, search, page, perPage, signal }) =>
      fetchMeals({
        kitchen_uuid: params.kitchenUuid,
        search: search || undefined,
        category_uuid:
          params.categoryFilter === 'all' ? undefined : params.categoryFilter,
        is_active:
          params.statusFilter === 'all'
            ? undefined
            : params.statusFilter === 'active',
        page,
        perPage,
        signal,
      }),
    onError: (error) =>
      toast.error('Could not load menu', {
        description: errorMessage(error, 'Try again.'),
      }),
  })
  const meals = catalogue.rows
  const mealMeta = catalogue.meta
  const setMealPage = catalogue.setPage
  const reloadCatalogue = catalogue.reload

  const managed = usePaginatedQuery<MenuCategory, { kitchenUuid: string }>({
    params: { kitchenUuid },
    search: categoryQuery,
    perPage: CATEGORY_PAGE_SIZE,
    enabled: categoriesOpen && Boolean(kitchenUuid),
    fetchPage: ({ params, search, page, perPage, signal }) =>
      fetchCategories({
        kitchen_uuid: params.kitchenUuid,
        search: search || undefined,
        page,
        perPage,
        signal,
      }),
  })
  const managedCategories = managed.rows
  const categoryMeta = managed.meta
  const setCategoryPage = managed.setPage

  // Today's board: back to page 1 when the kitchen or day changes.
  const boardFilterKey = `${kitchenUuid}|${boardDate}`
  const boardPage =
    boardPageState.key === boardFilterKey ? boardPageState.page : 1
  const setBoardPage = (page: number) =>
    setBoardPageState({ key: boardFilterKey, page })
  const boardRequestKey = `${boardFilterKey}|${boardPage}|${boardReload}`
  const boardLoading = boardLoadedKey !== boardRequestKey

  useEffect(() => {
    if (tab !== 'today' || !kitchenUuid) return
    let active = true
    Promise.all([
      fetchMeals({
        kitchen_uuid: kitchenUuid,
        active_only: true,
        page: boardPage,
        perPage: BOARD_PAGE_SIZE,
      }),
      fetchAllPages((page) =>
        fetchAvailability({
          kitchenUuid,
          availableOn: boardDate,
          page,
          perPage: 100,
        }),
      ),
      fetchAllPages((page) =>
        fetchStockItems({
          kitchen_uuid: kitchenUuid,
          active_only: true,
          page,
          perPage: 100,
        }),
      ).catch(() => [] as StockItem[]),
    ])
      .then(([mealResult, availability, stockItems]) => {
        if (!active) return
        setBoardMeta(mealResult.meta)
        setDayRows(buildDayRows(mealResult.items, availability, stockItems))
        setBoardDirty(false)
      })
      .catch((error) => {
        if (!active) return
        toast.error('Could not load menu', {
          description: errorMessage(error, 'Try again.'),
        })
      })
      .finally(() => {
        if (active) setBoardLoadedKey(boardRequestKey)
      })
    return () => {
      active = false
    }
  }, [tab, kitchenUuid, boardDate, boardPage, boardRequestKey])

  /** Reload meals everywhere on the page (catalogue and today's board). */
  function reloadMeals() {
    reloadCatalogue()
    setBoardReload((n) => n + 1)
  }

  const loading =
    !kitchensReady ||
    !categoriesReady ||
    (tab === 'catalogue' ? !catalogue.hasLoaded : boardLoadedKey === null)

  const boardSummary = useMemo(() => {
    const on = dayRows.filter((row) => row.isAvailable).length
    const soldOut = dayRows.filter(
      (row) => row.isAvailable && row.remaining !== null && row.remaining <= 0,
    ).length
    const off = dayRows.length - on
    return { on, soldOut, off }
  }, [dayRows])

  const boardGrouped = useMemo(() => {
    const groups = new Map<string, DayRow[]>()
    for (const row of dayRows) {
      const key = row.meal.category_name || 'Uncategorised'
      const list = groups.get(key) ?? []
      list.push(row)
      groups.set(key, list)
    }
    return [...groups.entries()]
  }, [dayRows])

  function openCreateMeal() {
    const firstActive =
      categories.find((c) => c.is_active)?.id ?? categories[0]?.id ?? ''
    setEditingMeal(null)
    setMealForm(emptyMealForm(firstActive))
    setMealDialogOpen(true)
  }

  function openEditMeal(meal: Meal) {
    setEditingMeal(meal)
    setMealForm({
      name: meal.name,
      categoryId: meal.category_id,
      priceNaira: koboToNairaInput(meal.price_kobo),
      prepMinutes: String(meal.prep_minutes ?? DEFAULT_PREP_MINUTES),
      description: meal.description ?? '',
      isActive: meal.is_active,
    })
    setMealDialogOpen(true)
  }

  async function onSaveMeal() {
    if (!kitchenUuid || saving) return
    if (!mealForm.name.trim()) {
      toast.error('Enter a meal name')
      return
    }
    if (!mealForm.categoryId) {
      toast.error('Pick a category')
      return
    }
    const naira = parseNairaInput(mealForm.priceNaira)
    if (naira === null || naira < 0) {
      toast.error('Enter a valid price')
      return
    }
    const prepMinutes = Number.parseInt(mealForm.prepMinutes, 10)
    if (!Number.isFinite(prepMinutes) || prepMinutes < 1 || prepMinutes > 240) {
      toast.error('Prep time must be between 1 and 240 minutes')
      return
    }

    setSaving(true)
    try {
      const payload = {
        name: mealForm.name.trim(),
        category_uuid: mealForm.categoryId,
        description: mealForm.description.trim() || undefined,
        price_kobo: nairaToKobo(naira),
        prep_minutes: prepMinutes,
        is_active: mealForm.isActive,
      }
      if (editingMeal) {
        await updateMeal(editingMeal.id, {
          ...payload,
          description: mealForm.description.trim() || null,
        })
        toast.success('Meal updated')
      } else {
        await createMeal({
          kitchen_uuid: kitchenUuid,
          ...payload,
        })
        toast.success('Meal added')
      }
      setMealDialogOpen(false)
      setEditingMeal(null)
      reloadMeals()
    } catch (error) {
      toast.error(
        editingMeal ? 'Could not update meal' : 'Could not add meal',
        {
          description: errorMessage(error, 'Try again.'),
        },
      )
    } finally {
      setSaving(false)
    }
  }

  async function applyMealStatus() {
    if (!confirmMeal || saving) return
    setSaving(true)
    try {
      await updateMeal(confirmMeal.meal.id, {
        is_active: confirmMeal.nextActive,
      })
      toast.success(
        confirmMeal.nextActive ? 'Meal activated' : 'Meal deactivated',
      )
      setConfirmMeal(null)
      reloadMeals()
    } catch (error) {
      toast.error('Could not update meal', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  async function refreshCategories() {
    if (!kitchenUuid) return
    managed.reload()
    await loadCategoryOptions(kitchenUuid)
  }

  async function onAddCategory() {
    if (!kitchenUuid || !newCategoryName.trim() || saving) return
    setSaving(true)
    try {
      await createCategory({
        kitchen_uuid: kitchenUuid,
        name: newCategoryName.trim(),
        type: newCategoryType,
      })
      setNewCategoryName('')
      setNewCategoryType('food')
      toast.success('Category added')
      await refreshCategories()
      reloadMeals()
    } catch (error) {
      toast.error('Could not add category', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  async function onSaveCategoryName(category: MenuCategory) {
    if (!editingCategoryName.trim() || saving) return
    setSaving(true)
    try {
      await updateCategory(category.id, {
        name: editingCategoryName.trim(),
      })
      setEditingCategoryId(null)
      toast.success('Category updated')
      await refreshCategories()
      reloadMeals()
    } catch (error) {
      toast.error('Could not update category', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  async function onChangeCategoryType(
    category: MenuCategory,
    type: MenuCategoryType,
  ) {
    if (type === category.type) return
    setSaving(true)
    try {
      await updateCategory(category.id, { type })
      toast.success(`${category.name} is now ${categoryTypeLabel(type)}`)
      await refreshCategories()
      reloadMeals()
    } catch (error) {
      toast.error('Could not update category', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  async function onToggleCategory(category: MenuCategory) {
    setSaving(true)
    try {
      await updateCategory(category.id, { is_active: !category.is_active })
      toast.success(
        category.is_active ? 'Category deactivated' : 'Category activated',
      )
      await refreshCategories()
      reloadMeals()
    } catch (error) {
      toast.error('Could not update category', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  function updateDayRow(mealId: string, patch: Partial<DayRow>) {
    setDayRows((current) =>
      current.map((row) =>
        row.meal.id === mealId ? { ...row, ...patch } : row,
      ),
    )
    setBoardDirty(true)
  }

  async function onSaveBoard() {
    if (!kitchenUuid || dayRows.length === 0 || saving || boardLoading) return
    setSaving(true)
    try {
      await upsertAvailability({
        available_on: boardDate,
        items: dayRows.map((row) => ({
          meal_uuid: row.meal.id,
          // Linked meals ignore daily portions; stock is the source of truth.
          portions_total: row.inventoryLinked
            ? 0
            : row.isAvailable
              ? Math.max(0, Number(row.portions || 0))
              : 0,
          is_available: row.isAvailable,
        })),
      })
      toast.success('Availability saved')
      setConfirmSaveBoard(false)
      setBoardDirty(false)
      setBoardReload((n) => n + 1)
    } catch (error) {
      toast.error('Could not save availability', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  function requestDateChange(next: string) {
    if (boardDirty) {
      const leave = window.confirm(
        'You have unsaved availability changes. Leave without saving?',
      )
      if (!leave) return
    }
    setBoardDate(next)
  }

  const mealColumns: DataTableColumn<Meal>[] = [
    {
      id: 'meal',
      header: 'Meal',
      cell: (row) => (
        <div>
          <p className="font-medium text-ink">{row.name}</p>
          {row.description ? (
            <p className="mt-0.5 line-clamp-1 text-xs text-ink-muted">
              {row.description}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      id: 'category',
      header: 'Category',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="neutral" className="font-medium">
            {row.category_name}
          </Badge>
          {row.category_type && row.category_type !== 'food' ? (
            <CategoryTypeBadge type={row.category_type} />
          ) : null}
        </div>
      ),
    },
    {
      id: 'price',
      header: 'Price',
      className: 'tabular-nums',
      cell: (row) => formatNaira(row.price_kobo),
    },
    {
      id: 'prep',
      header: 'Prep time',
      className: 'tabular-nums',
      cell: (row) => `${row.prep_minutes ?? DEFAULT_PREP_MINUTES} min`,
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
            onClick={() => openEditMeal(row)}
          >
            Edit
          </Button>
          <Button
            type="button"
            variant="secondary"
            className={
              row.is_active
                ? 'h-9 rounded-xl border-warn/30 bg-warn-muted px-3 text-warn hover:border-warn/50'
                : 'h-9 rounded-xl border-success/30 bg-success-muted px-3 text-success hover:border-success/50'
            }
            onClick={() =>
              setConfirmMeal({ meal: row, nextActive: !row.is_active })
            }
          >
            {row.is_active ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Menu"
        description={
          canEditMenu
            ? `${kitchenLabel} — catalogue and daily availability.`
            : `${kitchenLabel} — what is on today and what has sold out.`
        }
        actions={
          tab === 'catalogue' ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                className="h-10 shrink-0 whitespace-nowrap rounded-full px-4"
                disabled={!kitchenUuid}
                onClick={() => setCategoriesOpen(true)}
              >
                Manage categories
              </Button>
              <Button
                type="button"
                className="h-10 shrink-0 whitespace-nowrap rounded-full px-4"
                disabled={!kitchenUuid || categories.length === 0}
                onClick={openCreateMeal}
              >
                <Plus className="size-4 shrink-0" aria-hidden />
                Add meal
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              className="h-10 shrink-0 whitespace-nowrap rounded-full px-4"
              disabled={!kitchenUuid || dayRows.length === 0 || !boardDirty || boardLoading}
              onClick={() => setConfirmSaveBoard(true)}
            >
              {saving ? 'Saving…' : 'Save availability'}
            </Button>
          )
        }
      />

      {loading ? (
        <PageLoading label="Loading menu…">
          {tab === 'today' ? (
            <BoardPageSkeleton />
          ) : (
            <ListPageSkeleton showTabs />
          )}
        </PageLoading>
      ) : !kitchenUuid ? (
        <EmptyState
          title="No active kitchen"
          description="Create a kitchen under Organisation first."
        />
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Menu sections"
            className="inline-flex rounded-full border border-border bg-surface p-1 shadow-sm"
          >
            {(
              [
                { id: 'catalogue' as const, label: 'Catalogue' },
                { id: 'today' as const, label: 'Today’s board' },
              ] as const
            )
              .filter((item) => canEditMenu || item.id === 'today')
              .map((item) => {
                const active = tab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(item.id)}
                    className={cn(
                      'cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition',
                      active
                        ? 'bg-ink text-white'
                        : 'text-ink-muted hover:text-ink',
                    )}
                  >
                    {item.label}
                  </button>
                )
              })}
          </div>

          {tab === 'catalogue' ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search meals…"
                  className="h-10 max-w-md rounded-full shadow-sm"
                  aria-label="Search meals"
                />
                <Select
                  label="Status"
                  value={statusFilter}
                  options={[
                    { value: 'all', label: 'All statuses' },
                    { value: 'active', label: 'Active' },
                    { value: 'inactive', label: 'Inactive' },
                  ]}
                  onChange={(value) => setStatusFilter(value as StatusFilter)}
                />
                <Select
                  label="Category"
                  value={categoryFilter}
                  options={[
                    { value: 'all', label: 'All categories' },
                    ...categories.map((c) => ({
                      value: c.id,
                      label: c.name,
                    })),
                  ]}
                  onChange={setCategoryFilter}
                />
              </div>

              {categories.length === 0 ? (
                <EmptyState
                  title="No categories yet"
                  description="Create a category before adding meals."
                  action={
                    <button
                      type="button"
                      className="text-sm font-semibold text-brand hover:text-brand-hover"
                      onClick={() => setCategoriesOpen(true)}
                    >
                      Manage categories
                    </button>
                  }
                />
              ) : meals.length === 0 ? (
                <EmptyState
                  title={
                    query.trim() ||
                    statusFilter !== 'all' ||
                    categoryFilter !== 'all'
                      ? 'No meals match'
                      : 'No meals yet'
                  }
                  description={
                    query.trim() ||
                    statusFilter !== 'all' ||
                    categoryFilter !== 'all'
                      ? 'Try another search or filter.'
                      : 'Add your first meal for this kitchen.'
                  }
                  action={
                    !query.trim() &&
                    statusFilter === 'all' &&
                    categoryFilter === 'all' ? (
                      <button
                        type="button"
                        className="text-sm font-semibold text-brand hover:text-brand-hover"
                        onClick={openCreateMeal}
                      >
                        Add meal
                      </button>
                    ) : undefined
                  }
                />
              ) : (
                <DataTable
                  columns={mealColumns}
                  rows={meals}
                  getRowId={(row) => row.id}
                  footer={
                    <Pagination
                      page={mealMeta.currentPage}
                      pageSize={mealMeta.perPage}
                      total={mealMeta.total}
                      onPageChange={setMealPage}
                    />
                  }
                />
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-md sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    className="size-9 rounded-xl p-0"
                    aria-label="Previous day"
                    onClick={() => requestDateChange(shiftDate(boardDate, -1))}
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {formatBoardDate(boardDate)}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {boardDate === todayIso() ? 'Today' : 'Selected day'}
                      {boardDirty ? ' · Unsaved changes' : ''}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    className="size-9 rounded-xl p-0"
                    aria-label="Next day"
                    onClick={() => requestDateChange(shiftDate(boardDate, 1))}
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                  <Input
                    type="date"
                    value={boardDate}
                    onChange={(e) => {
                      if (e.target.value) requestDateChange(e.target.value)
                    }}
                    className="ml-2 h-9 w-auto rounded-xl"
                    aria-label="Pick date"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="success">On menu · {boardSummary.on}</Badge>
                  <Badge tone="warn">Sold out · {boardSummary.soldOut}</Badge>
                  <Badge tone="neutral">Off · {boardSummary.off}</Badge>
                </div>
              </div>

              {dayRows.length === 0 ? (
                <EmptyState
                  title="No active meals"
                  description={
                    canEditMenu
                      ? 'Activate meals in Catalogue before setting availability.'
                      : 'No meals are set up yet. Ask a manager to add them.'
                  }
                  action={
                    !canEditMenu ? undefined : (
                      <button
                        type="button"
                        className="text-sm font-semibold text-brand hover:text-brand-hover"
                        onClick={() => setTab('catalogue')}
                      >
                        Go to Catalogue
                      </button>
                    )
                  }
                />
              ) : (
                <div className="space-y-5">
                  {boardGrouped.map(([categoryName, rows]) => (
                    <section
                      key={categoryName}
                      className="overflow-hidden rounded-xl border border-border bg-surface shadow-md"
                    >
                      <div className="border-b border-border bg-[var(--table-head)] px-4 py-3">
                        <h2 className="text-sm font-semibold text-ink">
                          {categoryName}
                        </h2>
                      </div>
                      <ul className="divide-y divide-border">
                        {rows.map((row) => {
                          const soldOut =
                            row.isAvailable &&
                            row.remaining !== null &&
                            row.remaining <= 0
                          return (
                            <li
                              key={row.meal.id}
                              className={cn(
                                'grid gap-4 px-4 py-3.5 sm:items-center',
                                row.inventoryLinked
                                  ? 'sm:grid-cols-[minmax(0,1fr)_9.5rem_4.5rem]'
                                  : 'sm:grid-cols-[minmax(0,1fr)_9.5rem_5.5rem_4.5rem]',
                              )}
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-medium text-ink">
                                    {row.meal.name}
                                  </p>
                                  {row.inventoryLinked ? (
                                    <Badge tone="neutral">Inventory</Badge>
                                  ) : null}
                                  {soldOut ? (
                                    <Badge tone="warn">Sold out</Badge>
                                  ) : null}
                                </div>
                                <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                                  {formatNaira(row.meal.price_kobo)}
                                  {row.inventoryLinked
                                    ? ' · left follows stock'
                                    : null}
                                </p>
                              </div>

                              <Switch
                                id={`avail-${row.meal.id}`}
                                checked={row.isAvailable}
                                ariaLabel={`${row.meal.name} on menu`}
                                onLabel="On"
                                offLabel="Off"
                                onCheckedChange={(checked) =>
                                  updateDayRow(row.meal.id, {
                                    isAvailable: checked,
                                    portions: row.inventoryLinked
                                      ? '0'
                                      : checked
                                        ? row.portions === '0'
                                          ? '20'
                                          : row.portions
                                        : '0',
                                  })
                                }
                              />

                              {row.inventoryLinked ? null : (
                                <div className="flex flex-col gap-1">
                                  <label
                                    htmlFor={`portions-${row.meal.id}`}
                                    className="text-xs font-medium text-ink-muted"
                                  >
                                    Portions
                                  </label>
                                  <Input
                                    id={`portions-${row.meal.id}`}
                                    value={row.portions}
                                    disabled={!row.isAvailable}
                                    onChange={(e) =>
                                      updateDayRow(row.meal.id, {
                                        portions: e.target.value.replace(
                                          /\D/g,
                                          '',
                                        ),
                                      })
                                    }
                                    className="h-9 w-full rounded-xl tabular-nums"
                                    inputMode="numeric"
                                  />
                                </div>
                              )}

                              <div
                                className={cn(
                                  'flex flex-col gap-1',
                                  !row.isAvailable && 'opacity-50',
                                )}
                              >
                                <p className="text-xs font-medium text-ink-muted">
                                  Left
                                </p>
                                <p className="flex h-9 items-center text-sm font-semibold tabular-nums text-ink">
                                  {!row.isAvailable || row.remaining === null
                                    ? '—'
                                    : row.remaining}
                                </p>
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    </section>
                  ))}
                  <Pagination
                    page={boardMeta.currentPage}
                    pageSize={boardMeta.perPage}
                    total={boardMeta.total}
                    onPageChange={(next) => {
                      if (boardDirty) {
                        const leave = window.confirm(
                          'You have unsaved availability changes. Leave without saving?',
                        )
                        if (!leave) return
                      }
                      setBoardPage(next)
                    }}
                    className="rounded-xl border border-border bg-surface"
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}

      <MealDialog
        open={mealDialogOpen}
        editing={Boolean(editingMeal)}
        form={mealForm}
        categories={categories}
        saving={saving}
        onChange={setMealForm}
        onClose={() => {
          if (!saving) {
            setMealDialogOpen(false)
            setEditingMeal(null)
          }
        }}
        onSave={() => void onSaveMeal()}
      />

      <Drawer
        open={categoriesOpen}
        title="Categories"
        description="Group meals for this kitchen."
        onClose={() => {
          if (!saving) setCategoriesOpen(false)
        }}
      >
        <div className="space-y-5">
          <div className="space-y-3 rounded-xl border border-border bg-canvas/50 p-4">
            <h3 className="text-sm font-semibold text-ink">Add category</h3>
            <FormField label="Name" htmlFor="new-category">
              <Input
                id="new-category"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Rice, Soup, Soft drinks…"
                className="h-10 rounded-xl"
              />
            </FormField>
            <Select
              label="Type"
              value={newCategoryType}
              options={CATEGORY_TYPE_OPTIONS}
              onChange={(value) =>
                setNewCategoryType(value as MenuCategoryType)
              }
              fullWidth
            />
            <p className="text-xs text-ink-muted">
              Staff discounts only apply to Food. Drinks and snacks are always
              full price.
            </p>
            <Button
              type="button"
              className="h-10 w-full rounded-xl"
              disabled={saving || !newCategoryName.trim()}
              onClick={() => void onAddCategory()}
            >
              {saving ? 'Saving…' : 'Add category'}
            </Button>
          </div>

          <Input
            value={categoryQuery}
            onChange={(e) => setCategoryQuery(e.target.value)}
            placeholder="Search categories…"
            className="h-10 rounded-full shadow-sm"
            aria-label="Search categories"
          />

          {managedCategories.length === 0 ? (
            <p className="text-sm text-ink-muted">No categories yet.</p>
          ) : (
            <ul className="space-y-2">
              {managedCategories.map((category) => {
                const mealCount = category.meal_count ?? 0
                const editing = editingCategoryId === category.id
                return (
                  <li
                    key={category.id}
                    className="rounded-xl border border-border px-3 py-3 shadow-sm"
                  >
                    {editing ? (
                      <div className="space-y-2">
                        <Input
                          value={editingCategoryName}
                          onChange={(e) =>
                            setEditingCategoryName(e.target.value)
                          }
                          className="h-9 rounded-xl"
                          autoFocus
                        />
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            className="h-9 flex-1 rounded-xl"
                            onClick={() => setEditingCategoryId(null)}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            className="h-9 flex-1 rounded-xl"
                            disabled={saving}
                            onClick={() => void onSaveCategoryName(category)}
                          >
                            Save
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium text-ink">
                            {category.name}
                          </p>
                          <p className="mt-1 text-xs text-ink-muted">
                            {mealCount} meal{mealCount === 1 ? '' : 's'}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <CategoryTypeBadge type={category.type} />
                            <Badge
                              tone={category.is_active ? 'success' : 'neutral'}
                            >
                              {category.is_active ? 'Active' : 'Inactive'}
                            </Badge>
                          </div>
                          <div
                            className="mt-2 flex gap-1"
                            role="group"
                            aria-label={`Type for ${category.name}`}
                          >
                            {CATEGORY_TYPE_OPTIONS.map((option) => (
                              <button
                                key={option.value}
                                type="button"
                                disabled={saving}
                                aria-pressed={
                                  (category.type ?? 'food') === option.value
                                }
                                onClick={() =>
                                  void onChangeCategoryType(
                                    category,
                                    option.value,
                                  )
                                }
                                className={cn(
                                  'rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
                                  (category.type ?? 'food') === option.value
                                    ? 'border-brand bg-brand text-white'
                                    : 'border-border text-ink-muted hover:text-ink',
                                )}
                              >
                                {option.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="flex flex-col gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            className="h-8 rounded-xl px-3"
                            onClick={() => {
                              setEditingCategoryId(category.id)
                              setEditingCategoryName(category.name)
                            }}
                          >
                            Rename
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            className={
                              category.is_active
                                ? 'h-8 rounded-xl border-warn/30 bg-warn-muted px-3 text-warn'
                                : 'h-8 rounded-xl border-success/30 bg-success-muted px-3 text-success'
                            }
                            disabled={saving}
                            onClick={() => void onToggleCategory(category)}
                          >
                            {category.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {categoryMeta.total > 0 ? (
            <Pagination
              page={categoryMeta.currentPage}
              pageSize={categoryMeta.perPage}
              total={categoryMeta.total}
              onPageChange={setCategoryPage}
              className="rounded-xl border border-border"
            />
          ) : null}
        </div>
      </Drawer>

      <ConfirmDialog
        open={Boolean(confirmMeal)}
        title={
          confirmMeal?.nextActive
            ? `Activate ${confirmMeal.meal.name}?`
            : confirmMeal
              ? `Deactivate ${confirmMeal.meal.name}?`
              : 'Confirm'
        }
        description={
          confirmMeal?.nextActive
            ? 'It will appear on Today’s board for availability.'
            : 'It will leave Today’s board until activated again. Existing orders are unchanged.'
        }
        confirmLabel={confirmMeal?.nextActive ? 'Activate' : 'Deactivate'}
        tone={confirmMeal?.nextActive ? 'brand' : 'danger'}
        busy={saving}
        onCancel={() => {
          if (!saving) setConfirmMeal(null)
        }}
        onConfirm={() => void applyMealStatus()}
      />

      <ConfirmDialog
        open={confirmSaveBoard}
        title="Save availability?"
        description={`This updates on-menu status for ${formatBoardDate(boardDate)}. Inventory-linked meals use stock for Left; other meals use the portions you set.`}
        confirmLabel="Save availability"
        tone="brand"
        busy={saving}
        onCancel={() => {
          if (!saving) setConfirmSaveBoard(false)
        }}
        onConfirm={() => void onSaveBoard()}
      />
    </div>
  )
}

function MealDialog({
  open,
  editing,
  form,
  categories,
  saving,
  onChange,
  onClose,
  onSave,
}: {
  open: boolean
  editing: boolean
  form: MealFormState
  categories: MenuCategory[]
  saving: boolean
  onChange: (next: MealFormState) => void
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

  const activeCategories = categories.filter(
    (c) => c.is_active || c.id === form.categoryId,
  )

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
          {editing ? 'Edit meal' : 'Add meal'}
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Name, category, price and prep time for the catalogue.
        </p>

        <div className="mt-5 space-y-4">
          <FormField label="Name" htmlFor="meal-name" required>
            <Input
              id="meal-name"
              value={form.name}
              onChange={(e) => onChange({ ...form, name: e.target.value })}
              placeholder="Jollof rice"
              className="h-10 rounded-xl"
              autoFocus
            />
          </FormField>
          <Select
            label="Category"
            value={form.categoryId}
            options={activeCategories.map((c) => ({
              value: c.id,
              label: c.name,
            }))}
            onChange={(value) => onChange({ ...form, categoryId: value })}
            fullWidth
          />
          <FormField label="Price (₦)" htmlFor="meal-price" required>
            <Input
              id="meal-price"
              value={form.priceNaira}
              onChange={(e) =>
                onChange({
                  ...form,
                  priceNaira: formatNairaInput(e.target.value),
                })
              }
              className="h-10 rounded-xl tabular-nums"
              inputMode="numeric"
              placeholder="1,500"
              autoComplete="off"
            />
          </FormField>
          <FormField
            label="Prep time (minutes)"
            htmlFor="meal-prep"
            hint="How long the kitchen needs to prepare it. The clock starts when payment is confirmed."
            required
          >
            <Input
              id="meal-prep"
              value={form.prepMinutes}
              onChange={(e) =>
                onChange({
                  ...form,
                  prepMinutes: e.target.value
                    .replace(/[^0-9]/g, '')
                    .slice(0, 3),
                })
              }
              className="h-10 rounded-xl tabular-nums"
              inputMode="numeric"
              placeholder={String(DEFAULT_PREP_MINUTES)}
              autoComplete="off"
            />
          </FormField>
          <FormField label="Description" htmlFor="meal-description">
            <Input
              id="meal-description"
              value={form.description}
              onChange={(e) =>
                onChange({ ...form, description: e.target.value })
              }
              placeholder="Optional short note"
              className="h-10 rounded-xl"
            />
          </FormField>
          <label className="flex cursor-pointer items-center gap-3 text-sm text-ink">
            <input
              type="checkbox"
              className="size-4 rounded border-border"
              checked={form.isActive}
              onChange={(e) =>
                onChange({ ...form, isActive: e.target.checked })
              }
            />
            Active — appears on Today’s board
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
            disabled={saving || !form.name.trim() || !form.categoryId}
            onClick={onSave}
          >
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Add meal'}
          </Button>
        </div>
      </div>
    </div>
  )
}
