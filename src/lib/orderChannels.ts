/** Till payment + list filter helpers for orders. */

export type TillChannel = 'pos'
export type OrderChannelFilter = 'all' | TillChannel | 'cash'
export type BuyerType = 'guest' | 'staff'

/** Queue / History filter — till payment is POS only (cash kept for historical filters). */
export const ORDER_CHANNEL_FILTER_OPTIONS: Array<{
  value: OrderChannelFilter
  label: string
}> = [
  { value: 'all', label: 'All channels' },
  { value: 'pos', label: 'Card / POS' },
]

/** Counter payment select — POS only. */
export const TILL_PAYMENT_OPTIONS: Array<{
  value: TillChannel
  label: string
}> = [{ value: 'pos', label: 'Card / POS' }]

export function tillChannelLabel(channel: string): string {
  if (channel === 'pos') return 'Card / POS'
  if (channel === 'cash') return 'Cash'
  if (channel === 'wallet') return 'Wallet'
  if (channel === 'bank_transfer') return 'Bank transfer'
  if (channel === 'gateway') return 'Card / transfer'
  if (channel === 'staff') return 'Staff account'
  return channel
}

export function formatPaymentGateway(value?: string | null): string | null {
  if (!value) return null
  const cleaned = value.trim().replaceAll('_', ' ')
  if (!cleaned || cleaned.toLowerCase() === 'gateway') return null
  return cleaned.replace(/\b\w/g, (char) => char.toUpperCase())
}

/** Badge label: till channel, wallet, or concrete gateway provider. */
export function orderPaymentLabel(order: {
  channel: string
  channel_label?: string
  payment_gateway?: string | null
}): string {
  if (order.channel === 'gateway') {
    return formatPaymentGateway(order.payment_gateway) ?? 'Card / transfer'
  }
  if (order.channel_label) return order.channel_label
  return tillChannelLabel(order.channel)
}

/** Badge tone for till payment — Card/POS blue, Cash green (legacy), Wallet brand. */
export function tillChannelTone(
  channel: string,
): 'info' | 'success' | 'warn' | 'neutral' | 'brand' {
  if (channel === 'pos') return 'info'
  if (channel === 'cash') return 'success'
  if (channel === 'wallet') return 'brand'
  if (channel === 'bank_transfer') return 'info'
  if (channel === 'gateway') return 'info'
  if (channel === 'staff') return 'warn'
  return 'neutral'
}

export function orderMatchesChannelFilter(
  order: { channel: string },
  filter: OrderChannelFilter,
): boolean {
  if (filter === 'all') return true
  return order.channel === filter
}
