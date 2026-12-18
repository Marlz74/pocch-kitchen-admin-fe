import { useEffect, useRef, useState } from 'react'
import { getEcho } from './echo'

export type TicketMessagePayload = {
  id: string
  body: string
  is_staff_reply: boolean
  user_name?: string | null
  created_at?: string | null
}

export type TicketMessageCreatedPayload = {
  ticket_id: string
  ticket_status: string | null
  message: TicketMessagePayload
}

type Options = {
  ticketUuid: string | null | undefined
  enabled?: boolean
  onEvent: (payload: TicketMessageCreatedPayload) => void
}

const FALLBACK_POLL_MS = 20_000

/** Live ticket thread via Reverb. Returns `live` so callers can poll when offline. */
export function useTicketChannel({
  ticketUuid,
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
    if (!enabled || !ticketUuid) {
      setLive(false)
      return
    }

    const echo = getEcho()
    if (!echo) {
      setLive(false)
      return
    }

    const channelName = `tickets.${ticketUuid}`
    const channel = echo.private(channelName)

    const markLive = () => setLive(true)
    const markOffline = () => setLive(false)

    channel.subscribed(markLive)
    channel.error(markOffline)
    channel.listen(
      '.ticket.message.created',
      (payload: TicketMessageCreatedPayload) => {
        onEventRef.current(payload)
      },
    )

    return () => {
      channel.stopListening('.ticket.message.created')
      echo.leave(channelName)
      setLive(false)
    }
  }, [ticketUuid, enabled])

  return { live, fallbackPollMs: FALLBACK_POLL_MS }
}
