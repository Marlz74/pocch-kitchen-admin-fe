import type { DateRangeValue } from '../components/ui'
import { localIsoDate } from './dates'

/** First and last day (Y-m-d, local time) of a date-filter choice. */
export function rangeBounds(range: DateRangeValue): { from: string; to: string } {
  const today = new Date()
  if (range.preset === 'custom' && range.from && range.to) {
    return { from: range.from, to: range.to }
  }
  if (range.preset === 'week') {
    const start = new Date(today)
    const day = start.getDay()
    const diff = day === 0 ? 6 : day - 1
    start.setDate(start.getDate() - diff)
    return { from: localIsoDate(start), to: localIsoDate(today) }
  }
  if (range.preset === 'month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1)
    return { from: localIsoDate(start), to: localIsoDate(today) }
  }
  return { from: localIsoDate(today), to: localIsoDate(today) }
}

/** "Today", "This week", "2026-12-01 → 2026-12-18"… */
export function rangeDescription(range: DateRangeValue): string {
  if (range.preset === 'today') return 'Today'
  if (range.preset === 'week') return 'This week'
  if (range.preset === 'month') return 'This month'
  if (range.from && range.to) return `${range.from} → ${range.to}`
  return 'Custom range'
}
