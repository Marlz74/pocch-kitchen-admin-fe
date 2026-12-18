/**
 * Calendar dates in the device's local time zone (the kitchen runs on Lagos time).
 *
 * Never use `toISOString().slice(0, 10)` for "today": that is the UTC date,
 * which is yesterday between 00:00 and 01:00 in Lagos.
 */
export function localIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Local date `days` away from `from` (negative for the past). */
export function addDaysIso(days: number, from: Date = new Date()): string {
  const date = new Date(from)
  date.setDate(date.getDate() + days)
  return localIsoDate(date)
}

const dateTimeFormat = new Intl.DateTimeFormat('en-NG', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

/** e.g. "17 Dec 2026, 10:42" in the device's time zone. */
export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso))
}
