/** Mirrors backend OrderStatus transition rules. */

export type BoardStatus =
  | 'awaiting_approval'
  | 'preparing'
  | 'ready'
  | 'completed'

export const BOARD_COLUMNS: Array<{
  id: BoardStatus
  label: string
}> = [
  { id: 'awaiting_approval', label: 'Awaiting approval' },
  { id: 'preparing', label: 'Preparing' },
  { id: 'ready', label: 'Ready' },
  { id: 'completed', label: 'Completed' },
]

const TRANSITIONS: Record<string, string[]> = {
  awaiting_payment: ['cancelled'],
  // Confirm payment is a dedicated action → preparing.
  awaiting_approval: ['cancelled'],
  // Legacy `pending` folds into Preparing on the board.
  pending: ['ready', 'completed', 'cancelled'],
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

/** Map API status onto a board column (`pending` folds into Preparing). */
export function boardColumnForStatus(status: string): BoardStatus | null {
  if (status === 'pending') return 'preparing'
  if (isBoardStatus(status)) return status
  return null
}

/** Status options for the card dropdown (board columns only). */
export function boardStatusOptions(current: string): Array<{
  value: string
  label: string
}> {
  const column = boardColumnForStatus(current) ?? current
  const allowed = new Set([
    column,
    ...allowedTransitions(current).filter((status) => status !== 'pending'),
  ])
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
