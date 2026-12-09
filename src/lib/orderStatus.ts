/** Mirrors backend OrderStatus transition rules. */

export type BoardStatus = 'pending' | 'preparing' | 'ready' | 'completed'

export const BOARD_COLUMNS: Array<{
  id: BoardStatus
  label: string
}> = [
  { id: 'pending', label: 'Pending' },
  { id: 'preparing', label: 'Preparing' },
  { id: 'ready', label: 'Ready' },
  { id: 'completed', label: 'Completed' },
]

const TRANSITIONS: Record<string, string[]> = {
  awaiting_payment: ['cancelled'],
  pending: ['preparing', 'ready', 'completed', 'cancelled'],
  preparing: ['ready', 'completed', 'cancelled'],
  ready: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
}

export function allowedTransitions(status: string): string[] {
  return TRANSITIONS[status] ?? []
}

export function canTransitionTo(from: string, to: string): boolean {
  if (from === to) return true
  return allowedTransitions(from).includes(to)
}

/** Status options for the card dropdown (board columns only). */
export function boardStatusOptions(current: string): Array<{
  value: string
  label: string
}> {
  const allowed = new Set([current, ...allowedTransitions(current)])
  return BOARD_COLUMNS.filter((col) => allowed.has(col.id)).map((col) => ({
    value: col.id,
    label: col.label,
  }))
}

export function isBoardStatus(status: string): status is BoardStatus {
  return BOARD_COLUMNS.some((col) => col.id === status)
}

export function canCancelOrder(status: string): boolean {
  return allowedTransitions(status).includes('cancelled')
}

/** Local calendar date as Y-m-d for completed_on filter. */
export function todayIsoDate(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isCompletedToday(order: {
  status: string
  completed_at: string | null
}): boolean {
  if (order.status !== 'completed' || !order.completed_at) return false
  return order.completed_at.slice(0, 10) === todayIsoDate()
}
