import type { Order } from '../api/orders'

/**
 * Desktop notifications for the kitchen screen. They pop up with the system
 * sound even when the Kitchen window is minimised or behind other windows.
 */

export type DesktopAlertState = 'on' | 'off' | 'blocked' | 'unsupported'

export function desktopAlertState(): DesktopAlertState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'granted') return 'on'
  if (Notification.permission === 'denied') return 'blocked'
  return 'off'
}

/** Must be called from a click: browsers only show the permission prompt then. */
export async function enableDesktopAlerts(): Promise<DesktopAlertState> {
  if (desktopAlertState() === 'unsupported') return 'unsupported'
  try {
    await Notification.requestPermission()
  } catch {
    /* older browsers: state below still tells the truth */
  }
  return desktopAlertState()
}

export function showOrderNotification(order: Order): void {
  if (desktopAlertState() !== 'on') return
  try {
    const items = (order.items ?? [])
      .map((item) => `${item.quantity}× ${item.meal_name}`)
      .join(', ')
    const notification = new Notification(`New order ${order.order_number}`, {
      body: items || 'Open the kitchen screen',
      tag: `kitchen-order-${order.id}`,
      requireInteraction: true,
      // Sound again if the same order notifies twice (e.g. a reprint).
      renotify: true,
    } as NotificationOptions & { renotify?: boolean })
    notification.onclick = () => {
      window.focus()
      notification.close()
    }
  } catch {
    /* some platforms only allow notifications from a service worker */
  }
}
