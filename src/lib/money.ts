/** Format kobo as ₦ display (whole naira). */
export function formatNaira(kobo: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(kobo / 100)
}

/** Digits-only naira amount → grouped display, e.g. 5000 → "5,000". */
export function formatNairaInput(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits === '') return ''
  const naira = Number(digits)
  if (!Number.isFinite(naira)) return ''
  return new Intl.NumberFormat('en-NG', {
    maximumFractionDigits: 0,
  }).format(naira)
}

/** Parse formatted naira input ("5,000") to whole naira number. */
export function parseNairaInput(raw: string): number | null {
  const digits = raw.replace(/\D/g, '')
  if (digits === '') return null
  const naira = Number(digits)
  return Number.isFinite(naira) ? naira : null
}

export function nairaToKobo(naira: number): number {
  return Math.round(naira * 100)
}

export function koboToNairaInput(kobo: number): string {
  return formatNairaInput(String(Math.round(kobo / 100)))
}
