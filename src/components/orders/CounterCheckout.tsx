import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Minus, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  fetchAvailability,
  fetchAllCategories,
  type MealAvailability,
  type MenuCategory,
} from '../../api/menu'
import {
  createOrder,
  lookupCustomers,
  lookupStaff,
  quoteOrder,
  type CustomerHit,
  type OrderQuote,
  type StaffHit,
} from '../../api/orders'
import { emptyPageMeta, type PageMeta } from '../../api/pagination'
import { ConfirmDialog } from '../patterns/ConfirmDialog'
import { EmptyState } from '../patterns/EmptyState'
import { FormField } from '../patterns/FormField'
import { Pagination } from '../patterns/Pagination'
import { Badge, Button, Input, Select } from '../ui'
import { cn } from '../../lib/cn'
import { formatNaira } from '../../lib/money'
import { TILL_PAYMENT_OPTIONS, type TillChannel } from '../../lib/orderChannels'
import { localIsoDate } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'

function todayIso() {
  return localIsoDate()
}

const BOARD_PAGE_SIZE = 12

type BuyerType = 'guest' | 'staff'

type CartLine = {
  meal_id: string
  meal_name: string
  unit_price_kobo: number
  quantity: number
  portions_remaining: number
}

type CounterCheckoutProps = {
  kitchenUuid: string
  kitchenLabel: string
  onOrderLogged?: () => void
}

/**
 * Servings that can still be sold. Inventory-linked meals (e.g. drinks) are
 * limited by stock, not by the daily portion count, so prefer the server's
 * sellable_remaining when it's there.
 */
function leftFor(row: { portions_remaining: number; sellable_remaining?: number }) {
  return row.sellable_remaining ?? row.portions_remaining
}

export function CounterCheckout({
  kitchenUuid,
  kitchenLabel,
  onOrderLogged,
}: CounterCheckoutProps) {
  const [availability, setAvailability] = useState<MealAvailability[]>([])
  const [boardMeta, setBoardMeta] = useState<PageMeta>(
    emptyPageMeta(BOARD_PAGE_SIZE),
  )
  const [boardPage, setBoardPage] = useState(1)
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [loadingBoard, setLoadingBoard] = useState(true)
  const [menuQuery, setMenuQuery] = useState('')
  const [debouncedMenuQuery, setDebouncedMenuQuery] = useState('')
  const [categoryId, setCategoryId] = useState('all')
  const [buyerType, setBuyerType] = useState<BuyerType>('guest')
  const [payment, setPayment] = useState<TillChannel>('pos')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerHits, setCustomerHits] = useState<CustomerHit[]>([])
  const [staffQuery, setStaffQuery] = useState('')
  const [staffHits, setStaffHits] = useState<StaffHit[]>([])
  const [selectedStaff, setSelectedStaff] = useState<StaffHit | null>(null)
  const [cart, setCart] = useState<Record<string, CartLine>>({})
  const [quote, setQuote] = useState<OrderQuote | null>(null)
  const [quoting, setQuoting] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  async function loadCategories() {
    try {
      const result = await fetchAllCategories({
        kitchen_uuid: kitchenUuid,
        active_only: true,
      })
      setCategories(result)
    } catch {
      setCategories([])
    }
  }

  async function loadBoard(page = boardPage) {
    setLoadingBoard(true)
    try {
      const avail = await fetchAvailability({
        kitchenUuid,
        availableOn: todayIso(),
        availableOnly: true,
        search: debouncedMenuQuery || undefined,
        categoryUuid: categoryId === 'all' ? undefined : categoryId,
        page,
        perPage: BOARD_PAGE_SIZE,
      })
      setAvailability(avail.items)
      setBoardMeta(avail.meta)
      setCart((current) => {
        const next = { ...current }
        for (const row of avail.items) {
          const line = next[row.meal_id]
          if (!line) continue
          next[row.meal_id] = {
            ...line,
            portions_remaining: leftFor(row),
            quantity: Math.min(line.quantity, leftFor(row)),
            unit_price_kobo: row.price_kobo ?? line.unit_price_kobo,
          }
          if (next[row.meal_id].quantity <= 0) delete next[row.meal_id]
        }
        return next
      })
    } catch (error) {
      toast.error('Could not load today’s board', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setLoadingBoard(false)
    }
  }

  useEffect(() => {
    const id = window.setTimeout(
      () => setDebouncedMenuQuery(menuQuery.trim()),
      300,
    )
    return () => window.clearTimeout(id)
  }, [menuQuery])

  useEffect(() => {
    setBoardPage(1)
  }, [debouncedMenuQuery, categoryId, kitchenUuid])

  useEffect(() => {
    void loadCategories()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kitchenUuid])

  useEffect(() => {
    void loadBoard(boardPage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kitchenUuid, boardPage, debouncedMenuQuery, categoryId])

  useEffect(() => {
    if (buyerType !== 'guest') {
      setCustomerHits([])
      return
    }
    const q = customerPhone.trim()
    if (q.length < 3) {
      setCustomerHits([])
      return
    }
    // A newer search cancels the one still on its way.
    const controller = new AbortController()
    const id = window.setTimeout(() => {
      void lookupCustomers({ kitchen_uuid: kitchenUuid, q, signal: controller.signal })
        .then((hits) => {
          if (!controller.signal.aborted) setCustomerHits(hits)
        })
        .catch(() => {
          if (!controller.signal.aborted) setCustomerHits([])
        })
    }, 280)
    return () => {
      window.clearTimeout(id)
      controller.abort()
    }
  }, [customerPhone, kitchenUuid, buyerType])

  useEffect(() => {
    if (buyerType !== 'staff' || selectedStaff) {
      setStaffHits([])
      return
    }
    const q = staffQuery.trim()
    if (q.length < 2) {
      setStaffHits([])
      return
    }
    const controller = new AbortController()
    const id = window.setTimeout(() => {
      void lookupStaff({ q, signal: controller.signal })
        .then((hits) => {
          if (!controller.signal.aborted) setStaffHits(hits)
        })
        .catch(() => {
          if (!controller.signal.aborted) setStaffHits([])
        })
    }, 280)
    return () => {
      window.clearTimeout(id)
      controller.abort()
    }
  }, [staffQuery, buyerType, selectedStaff])

  const cartLines = useMemo(() => Object.values(cart), [cart])

  const cartBaseTotalKobo = useMemo(
    () =>
      cartLines.reduce(
        (sum, line) => sum + line.unit_price_kobo * line.quantity,
        0,
      ),
    [cartLines],
  )
  const cartCount = useMemo(
    () => cartLines.reduce((sum, line) => sum + line.quantity, 0),
    [cartLines],
  )

  useEffect(() => {
    if (cartLines.length === 0) {
      setQuote(null)
      setQuoting(false)
      return
    }

    const staffId =
      buyerType === 'staff' && selectedStaff ? selectedStaff.id : undefined

    let cancelled = false
    const id = window.setTimeout(() => {
      setQuoting(true)
      void quoteOrder({
        kitchen_uuid: kitchenUuid,
        user_uuid: staffId,
        available_on: todayIso(),
        items: cartLines.map((line) => ({
          meal_uuid: line.meal_id,
          quantity: line.quantity,
        })),
      })
        .then((result) => {
          if (!cancelled) setQuote(result)
        })
        .catch(() => {
          if (!cancelled) setQuote(null)
        })
        .finally(() => {
          if (!cancelled) setQuoting(false)
        })
    }, 280)

    return () => {
      cancelled = true
      window.clearTimeout(id)
    }
  }, [cartLines, buyerType, selectedStaff, kitchenUuid])

  const quoteByMeal = useMemo(() => {
    const map = new Map<string, OrderQuote['items'][number]>()
    for (const item of quote?.items ?? []) {
      map.set(item.meal_id, item)
    }
    return map
  }, [quote])

  const displaySubtotalKobo = quote?.subtotal_kobo ?? cartBaseTotalKobo
  const displayDiscountKobo = quote?.discount_kobo ?? 0
  const displayTotalKobo = quote?.total_kobo ?? cartBaseTotalKobo
  const staffDiscountApplied = Boolean(quote?.staff_discount_applied)
  const dailyRemaining = quote?.daily_discount_remaining
  const dailyLimit = quote?.daily_discount_limit

  function setMealQty(
    meal: {
      meal_id: string
      meal_name: string
      portions_remaining: number
      sellable_remaining?: number
      price_kobo?: number | null
      unit_price_kobo?: number
    },
    next: number,
  ) {
    const max = leftFor(meal)
    const clamped = Math.max(0, Math.min(max, next))
    const unitPrice =
      meal.price_kobo ?? meal.unit_price_kobo ?? 0
    setCart((current) => {
      if (clamped <= 0) {
        const rest = { ...current }
        delete rest[meal.meal_id]
        return rest
      }
      return {
        ...current,
        [meal.meal_id]: {
          meal_id: meal.meal_id,
          meal_name: meal.meal_name,
          unit_price_kobo: unitPrice,
          quantity: clamped,
          portions_remaining: max,
        },
      }
    })
  }

  function clearCart() {
    setCart({})
    setQuote(null)
  }

  function resetBuyer() {
    setCustomerPhone('')
    setCustomerName('')
    setCustomerHits([])
    setStaffQuery('')
    setStaffHits([])
    setSelectedStaff(null)
  }

  function requestLogOrder() {
    if (saving) return
    if (cartLines.length === 0) {
      toast.error('Add at least one meal')
      return
    }

    if (buyerType === 'guest') {
      if (!customerPhone.trim()) {
        toast.error('Customer phone is required')
        return
      }
      if (!customerName.trim()) {
        toast.error('Customer name is required')
        return
      }
    } else if (!selectedStaff) {
      toast.error('Select the staff member')
      return
    }

    setConfirmOpen(true)
  }

  async function onLogOrder() {
    if (saving) return
    setSaving(true)
    try {
      await createOrder({
        kitchen_uuid: kitchenUuid,
        channel: payment,
        customer_name:
          buyerType === 'guest' ? customerName.trim() : undefined,
        customer_phone:
          buyerType === 'guest' ? customerPhone.trim() : undefined,
        user_uuid: buyerType === 'staff' ? selectedStaff?.id : undefined,
        available_on: todayIso(),
        items: cartLines.map((line) => ({
          meal_uuid: line.meal_id,
          quantity: line.quantity,
        })),
      })
      setConfirmOpen(false)
      toast.success('Counter order logged')
      clearCart()
      resetBuyer()
      await loadBoard()
      onOrderLogged?.()
    } catch (error) {
      toast.error('Could not create order', {
        description: errorMessage(error, 'Check portions and try again.'),
      })
      await loadBoard()
    } finally {
      setSaving(false)
    }
  }

  const canSubmit =
    cartCount > 0 &&
    !saving &&
    (buyerType === 'guest'
      ? Boolean(customerPhone.trim() && customerName.trim())
      : Boolean(selectedStaff))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">Counter</h2>
          <p className="text-sm text-ink-muted">
            Today’s board for {kitchenLabel}
          </p>
        </div>
        <Badge tone="info">Today</Badge>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,0.9fr)]">
        <section className="space-y-4 rounded-xl border border-border bg-surface p-4 shadow-md sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Input
              value={menuQuery}
              onChange={(e) => setMenuQuery(e.target.value)}
              placeholder="Search meals…"
              className="h-10 min-w-0 flex-1 rounded-full shadow-sm sm:max-w-md"
              aria-label="Search meals on board"
            />
            <Select
              label="Category"
              value={categoryId}
              options={[
                { value: 'all', label: 'All categories' },
                ...categories.map((cat) => ({
                  value: cat.id,
                  label: cat.name,
                })),
              ]}
              onChange={(value) => {
                setCategoryId(value)
                setBoardPage(1)
              }}
            />
          </div>

          {loadingBoard ? (
            <p className="text-sm text-ink-muted">Loading board…</p>
          ) : availability.length === 0 && boardMeta.total === 0 ? (
            <EmptyState
              title={
                debouncedMenuQuery || categoryId !== 'all'
                  ? 'No matching meals'
                  : 'No meals on today’s board'
              }
              description={
                debouncedMenuQuery || categoryId !== 'all'
                  ? 'Try another search or category.'
                  : 'Activate meals and set portions on the Menu page first.'
              }
              action={
                debouncedMenuQuery || categoryId !== 'all' ? undefined : (
                  <Link
                    to="/menu"
                    className="inline-flex h-10 items-center justify-center rounded-full border border-border bg-surface px-4 text-sm font-semibold text-ink shadow-sm transition hover:bg-canvas"
                  >
                    Go to Menu
                  </Link>
                )
              }
            />
          ) : (
            <>
              <ul className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-2 2xl:grid-cols-3">
                {availability.map((row) => {
                  const value = cart[row.meal_id]?.quantity ?? 0
                  const max = leftFor(row)
                  const selected = value > 0
                  return (
                    <li key={row.meal_id}>
                      <article
                        className={cn(
                          'flex h-full flex-col overflow-hidden rounded-xl border bg-surface shadow-sm transition',
                          selected
                            ? 'border-brand/40 ring-1 ring-brand/20'
                            : 'border-border',
                        )}
                      >
                        <button
                          type="button"
                          className="group cursor-pointer text-left disabled:cursor-not-allowed disabled:opacity-50"
                          onClick={() => setMealQty(row, value + 1)}
                          disabled={value >= max}
                          aria-label={`Add ${row.meal_name}`}
                        >
                          <div className="aspect-[4/3] bg-[var(--table-head)]">
                            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-canvas to-[var(--table-head)]">
                              <span className="text-xs font-semibold uppercase tracking-wide text-ink-faint">
                                {row.category_name || 'Meal'}
                              </span>
                            </div>
                          </div>
                          <div className="space-y-1 px-3.5 pt-3 sm:px-4">
                            <p className="line-clamp-2 text-sm font-semibold text-ink group-hover:text-brand">
                              {row.meal_name}
                            </p>
                            <p className="text-xs text-ink-muted tabular-nums">
                              {max} left
                            </p>
                          </div>
                        </button>
                        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3.5 pb-3.5 pt-2 sm:px-4 sm:pb-4">
                          <p className="min-w-0 text-sm tabular-nums">
                            {row.price_kobo != null ? (
                              <>
                                <span className="font-semibold text-ink">
                                  {formatNaira(row.price_kobo)}
                                </span>
                                {row.staff_price_kobo != null &&
                                row.staff_price_kobo < row.price_kobo ? (
                                  <>
                                    <span
                                      className="mx-1.5 text-ink-faint"
                                      aria-hidden
                                    >
                                      /
                                    </span>
                                    <span className="font-medium text-ink-muted">
                                      {formatNaira(row.staff_price_kobo)}
                                    </span>
                                  </>
                                ) : null}
                              </>
                            ) : (
                              <span className="font-semibold text-ink">—</span>
                            )}
                          </p>
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              aria-label={`Decrease ${row.meal_name}`}
                              disabled={value <= 0}
                              onClick={() => setMealQty(row, value - 1)}
                              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-border bg-canvas text-ink-muted shadow-sm transition hover:border-border-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Minus className="size-3.5" aria-hidden />
                            </button>
                            <span className="w-7 text-center text-sm font-semibold tabular-nums text-ink">
                              {value}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase ${row.meal_name}`}
                              disabled={value >= max}
                              onClick={() => setMealQty(row, value + 1)}
                              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-brand/30 bg-brand-muted text-brand shadow-sm transition hover:border-brand/50 hover:bg-brand hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Plus className="size-3.5" aria-hidden />
                            </button>
                          </div>
                        </div>
                      </article>
                    </li>
                  )
                })}
              </ul>
              {boardMeta.total > boardMeta.perPage ? (
                <Pagination
                  page={boardMeta.currentPage}
                  pageSize={boardMeta.perPage}
                  total={boardMeta.total}
                  onPageChange={setBoardPage}
                  className="rounded-xl border border-border"
                />
              ) : null}
            </>
          )}
        </section>

        <aside className="flex flex-col rounded-xl border border-border bg-surface shadow-md xl:sticky xl:top-20 xl:self-start">
          <div className="border-b border-border px-4 py-4 sm:px-5">
            <h3 className="text-base font-semibold text-ink">Order cart</h3>
            <p className="mt-0.5 text-sm text-ink-muted">
              Review items before logging.
            </p>

            <div
              className="mt-4 inline-flex rounded-full border border-border bg-canvas p-1"
              role="group"
              aria-label="Buyer type"
            >
              {(
                [
                  { id: 'guest' as const, label: 'Guest' },
                  { id: 'staff' as const, label: 'Staff' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setBuyerType(item.id)
                    resetBuyer()
                  }}
                  className={cn(
                    'cursor-pointer rounded-full px-3 py-1.5 text-sm font-semibold transition',
                    buyerType === item.id
                      ? 'bg-ink text-white'
                      : 'text-ink-muted hover:text-ink',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-3">
              <Select
                label="Payment"
                value={payment}
                options={TILL_PAYMENT_OPTIONS}
                onChange={(value) => setPayment(value as TillChannel)}
                fullWidth
              />
              {buyerType === 'guest' ? (
                <>
                  <FormField label="Phone" htmlFor="guest-phone" required>
                    <Input
                      id="guest-phone"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="h-10 rounded-xl"
                      placeholder="0803…"
                      inputMode="tel"
                      autoComplete="tel"
                    />
                  </FormField>
                  {customerHits.length > 0 ? (
                    <ul className="overflow-hidden rounded-xl border border-border">
                      {customerHits.map((hit) => (
                        <li key={hit.id}>
                          <button
                            type="button"
                            className="flex w-full cursor-pointer flex-col gap-0.5 px-3 py-2 text-left text-sm hover:bg-canvas"
                            onClick={() => {
                              setCustomerPhone(hit.phone)
                              setCustomerName(hit.name)
                              setCustomerHits([])
                            }}
                          >
                            <span className="font-medium text-ink">
                              {hit.name}
                            </span>
                            <span className="text-xs text-ink-muted">
                              {hit.phone}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <FormField label="Name" htmlFor="guest-name" required>
                    <Input
                      id="guest-name"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="h-10 rounded-xl"
                      placeholder="Customer name"
                    />
                  </FormField>
                </>
              ) : (
                <>
                  {selectedStaff ? (
                    <div className="flex items-start justify-between gap-2 rounded-xl border border-border bg-canvas px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">
                          {selectedStaff.name}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {selectedStaff.employee_number ||
                            selectedStaff.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Clear staff"
                        className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-surface hover:text-ink"
                        onClick={() => {
                          setSelectedStaff(null)
                          setStaffQuery('')
                        }}
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    </div>
                  ) : (
                    <>
                      <FormField label="Find staff" htmlFor="staff-search" required>
                        <Input
                          id="staff-search"
                          value={staffQuery}
                          onChange={(e) => setStaffQuery(e.target.value)}
                          className="h-10 rounded-xl"
                          placeholder="Name, employee #, phone…"
                        />
                      </FormField>
                      {staffHits.length > 0 ? (
                        <ul className="max-h-48 overflow-y-auto rounded-xl border border-border">
                          {staffHits.map((hit) => (
                            <li key={hit.id}>
                              <button
                                type="button"
                                className="flex w-full cursor-pointer flex-col gap-0.5 px-3 py-2 text-left text-sm hover:bg-canvas"
                                onClick={() => {
                                  setSelectedStaff(hit)
                                  setStaffHits([])
                                  setStaffQuery(hit.name)
                                }}
                              >
                                <span className="font-medium text-ink">
                                  {hit.name}
                                </span>
                                <span className="text-xs text-ink-muted">
                                  {hit.employee_number || hit.email}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </>
                  )}
                  <p className="text-xs text-ink-muted">
                    Staff pay by Card / POS at the till — same as guests.
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5">
            {cartLines.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-muted">
                Tap meals to add them here.
              </p>
            ) : (
              <ul className="space-y-2">
                {cartLines.map((line) => {
                  const priced = quoteByMeal.get(line.meal_id)
                  const unitShown =
                    priced?.unit_price_kobo ?? line.unit_price_kobo
                  const lineTotal =
                    priced?.line_total_kobo ??
                    line.unit_price_kobo * line.quantity
                  const pct = priced?.discount_percent ?? 0

                  return (
                    <li
                      key={line.meal_id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-border px-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-ink">
                          {line.meal_name}
                        </p>
                        <p className="text-xs text-ink-muted tabular-nums">
                          {formatNaira(unitShown)} each
                          {pct > 0 ? (
                            <span className="text-brand">
                              {' '}
                              · {pct}% off
                            </span>
                          ) : null}
                        </p>
                        <div className="mt-2 flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Decrease ${line.meal_name}`}
                            onClick={() =>
                              setMealQty(line, line.quantity - 1)
                            }
                            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-border bg-canvas text-ink-muted"
                          >
                            <Minus className="size-3.5" aria-hidden />
                          </button>
                          <span className="w-6 text-center text-sm font-semibold tabular-nums">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase ${line.meal_name}`}
                            disabled={
                              line.quantity >= line.portions_remaining
                            }
                            onClick={() =>
                              setMealQty(line, line.quantity + 1)
                            }
                            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-brand/30 bg-brand-muted text-brand disabled:opacity-40"
                          >
                            <Plus className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${line.meal_name}`}
                            onClick={() => setMealQty(line, 0)}
                            className="ml-1 inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-danger hover:bg-danger-muted"
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </button>
                        </div>
                      </div>
                      <p className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                        {formatNaira(lineTotal)}
                      </p>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-border px-4 py-4 sm:px-5">
            {buyerType === 'staff' && selectedStaff && cartCount > 0 ? (
              <p className="mb-3 text-xs text-ink-muted">
                {quoting && !quote
                  ? 'Pricing…'
                  : staffDiscountApplied
                    ? `Staff discount applied${
                        dailyRemaining != null && dailyLimit != null
                          ? ` · ${Math.max(0, dailyRemaining - 1)} of ${dailyLimit} left after this order`
                          : ''
                      }`
                    : dailyRemaining === 0
                      ? 'Daily discount used up — charging base price'
                      : 'Base price (no staff discount on this cart)'}
              </p>
            ) : null}
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-sm text-ink-muted">
                  {cartCount === 0
                    ? 'No items'
                    : `${cartCount} item${cartCount === 1 ? '' : 's'}`}
                </p>
                {displayDiscountKobo > 0 ? (
                  <p className="text-xs tabular-nums text-ink-muted">
                    Subtotal {formatNaira(displaySubtotalKobo)}
                    {' · '}
                    Discount −{formatNaira(displayDiscountKobo)}
                  </p>
                ) : null}
                <p className="text-xl font-semibold tabular-nums text-ink">
                  {formatNaira(displayTotalKobo)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {cartCount > 0 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-11 rounded-full px-4"
                    onClick={clearCart}
                  >
                    Clear
                  </Button>
                ) : null}
                <Button
                  type="button"
                  className="h-11 rounded-full px-5"
                  disabled={!canSubmit}
                  onClick={requestLogOrder}
                >
                  Log order
                </Button>
              </div>
            </div>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Log this order?"
        description={
          <span className="block space-y-1.5">
            <span className="block">
              {cartCount} item{cartCount === 1 ? '' : 's'} ·{' '}
              {formatNaira(displayTotalKobo)}
              {displayDiscountKobo > 0
                ? ` (−${formatNaira(displayDiscountKobo)} discount)`
                : ''}
            </span>
            <span className="block">
              {buyerType === 'staff'
                ? `Staff · ${selectedStaff?.name ?? '—'}`
                : `Guest · ${customerName.trim() || '—'}`}
              {' · '}
              {TILL_PAYMENT_OPTIONS.find((opt) => opt.value === payment)
                ?.label ?? payment}
            </span>
            {buyerType === 'staff' && staffDiscountApplied ? (
              <span className="block">Staff discount will be applied.</span>
            ) : null}
          </span>
        }
        confirmLabel="Log order"
        cancelLabel="Back"
        busy={saving}
        onCancel={() => {
          if (!saving) setConfirmOpen(false)
        }}
        onConfirm={() => void onLogOrder()}
      />
    </div>
  )
}
