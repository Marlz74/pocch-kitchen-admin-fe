import { useEffect, useRef, useState } from 'react'
import type { Order } from '../api/orders'
import { getEcho, leaveKitchenOrdersChannel } from './echo'

export type OrderUpdatedPayload = {
  change: 'created' | 'status' | string
  order: Order
}

type Options = {
  kitchenUuid: string
  enabled?: boolean
  onEvent: (payload: OrderUpdatedPayload) => void
}

export function useKitchenOrdersChannel({
  kitchenUuid,
  enabled = true,
  onEvent,
}: Options) {
  const [live, setLive] = useState(false)
  const onEventRef = useRef(onEvent)
  // Keep the latest callback without re-subscribing.
  useEffect(() => {
    onEventRef.current = onEvent
  })

  useEffect(() => {
    if (!enabled || !kitchenUuid) {
      setLive(false)
      return
    }

    const echo = getEcho()
    if (!echo) {
      setLive(false)
      return
    }

    const channelName = `kitchens.${kitchenUuid}.orders`
    const channel = echo.private(channelName)

    const markLive = () => setLive(true)
    const markOffline = () => setLive(false)

    channel.subscribed(markLive)
    channel.error(markOffline)
    channel.listen('.order.updated', (payload: OrderUpdatedPayload) => {
      onEventRef.current(payload)
    })

    return () => {
      channel.stopListening('.order.updated')
      leaveKitchenOrdersChannel(kitchenUuid)
      setLive(false)
    }
  }, [kitchenUuid, enabled])

  return { live }
}
