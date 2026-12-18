import type { Order } from '../api/orders'

/**
 * Kitchen tickets are printed by the browser on the kitchen PC.
 *
 * The thermal printer is that PC's default printer and Chrome runs with
 * --kiosk-printing, so print() goes straight to the printer with no dialog.
 * Each ticket is rendered into its own hidden iframe sized for 80 mm paper.
 */

function escapeHtml(value: string | null | undefined): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-NG', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

const TICKET_CSS = `
  @page { size: 80mm auto; margin: 0; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 4mm 3mm 8mm;
    width: 80mm;
    font-family: 'Courier New', ui-monospace, monospace;
    font-size: 13px;
    line-height: 1.35;
    color: #000;
  }
  .center { text-align: center; }
  .big { font-size: 26px; font-weight: 700; letter-spacing: 1px; }
  .label { font-size: 11px; text-transform: uppercase; }
  .rule { border-top: 1px dashed #000; margin: 6px 0; }
  .item { display: flex; gap: 8px; font-size: 16px; font-weight: 700; margin: 4px 0; }
  .qty { min-width: 32px; }
  .notes { font-size: 14px; font-weight: 700; border: 1px solid #000; padding: 4px; margin-top: 6px; }
  .ready { font-size: 18px; font-weight: 700; }
`

export function kitchenTicketHtml(order: Order, options: { reprint?: boolean } = {}): string {
  const who = order.staff_name || order.customer_name || 'Walk-in'
  const items = (order.items ?? [])
    .map(
      (item) =>
        `<div class="item"><span class="qty">${item.quantity}×</span><span>${escapeHtml(item.meal_name)}</span></div>`,
    )
    .join('')

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${escapeHtml(order.order_number)}</title><style>${TICKET_CSS}</style></head>
<body>
  <div class="center label">Kitchen ticket${options.reprint ? ' · REPRINT' : ''}</div>
  <div class="center big">${escapeHtml(order.order_number)}</div>
  <div class="center">${escapeHtml(who)}</div>
  ${order.delivery_location_name ? `<div class="center">Deliver to: ${escapeHtml(order.delivery_location_name)}</div>` : ''}
  <div class="center label">Ordered ${escapeHtml(formatTime(order.ordered_at))}</div>
  <div class="rule"></div>
  ${items}
  ${order.notes ? `<div class="notes">Note: ${escapeHtml(order.notes)}</div>` : ''}
  <div class="rule"></div>
  ${
    order.ready_by
      ? `<div class="center ready">Ready by ${escapeHtml(formatTime(order.ready_by))}</div>`
      : ''
  }
  ${order.prep_minutes ? `<div class="center label">Prep ${order.prep_minutes} min</div>` : ''}
</body>
</html>`
}

/** Print one ticket. Resolves once the browser has handed it to the printer. */
export function printKitchenTicket(order: Order, options: { reprint?: boolean } = {}): Promise<void> {
  return printHtml(kitchenTicketHtml(order, options))
}

export function printTestTicket(): Promise<void> {
  const now = new Date().toISOString()
  return printHtml(
    kitchenTicketHtml({
      id: 'test',
      order_number: 'TEST',
      kitchen_id: '',
      kitchen_name: '',
      channel: 'pos',
      buyer_type: 'guest',
      staff_id: null,
      staff_name: null,
      status: 'preparing',
      customer_name: 'Printer test',
      customer_phone: null,
      customer_id: null,
      total_kobo: 0,
      notes: 'If you can read this, auto-print works.',
      ordered_at: now,
      ready_by: now,
      completed_at: null,
      items: [{ meal_name: 'Test item', quantity: 1, unit_price_kobo: 0, line_total_kobo: 0 }],
    }),
  )
}

function printHtml(html: string): Promise<void> {
  return new Promise((resolve) => {
    const frame = document.createElement('iframe')
    frame.setAttribute('aria-hidden', 'true')
    frame.style.position = 'fixed'
    frame.style.right = '0'
    frame.style.bottom = '0'
    frame.style.width = '0'
    frame.style.height = '0'
    frame.style.border = '0'

    // Print as soon as the ticket has loaded. No timers: Chrome slows timers
    // down in a hidden or minimised window, which would delay the ticket.
    frame.onload = () => {
      const win = frame.contentWindow
      try {
        win?.focus()
        win?.print()
      } finally {
        // With --kiosk-printing, print() hands the job over and returns at
        // once. Removing the frame can safely wait, even if slowed down.
        window.setTimeout(() => frame.remove(), 5000)
        resolve()
      }
    }

    frame.srcdoc = html
    document.body.appendChild(frame)
  })
}
