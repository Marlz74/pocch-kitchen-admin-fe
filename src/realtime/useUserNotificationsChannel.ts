import { useEffect, useRef, useState } from 'react'
import type { InboxNotification } from '../api/notifications'
import { getEcho } from './echo'

export type NotificationCreatedPayload = {
  notification: InboxNotification
  unread_count: number
}

type Options = {
  userUuid: string | null | undefined
  enabled?: boolean
  onEvent: (payload: NotificationCreatedPayload) => void
}

export function useUserNotificationsChannel({
  userUuid,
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
    if (!enabled || !userUuid) {
      setLive(false)
      return
    }

    const echo = getEcho()
    if (!echo) {
      setLive(false)
      return
    }

    const channelName = `users.${userUuid}`
    const channel = echo.private(channelName)

    const markLive = () => setLive(true)
    const markOffline = () => setLive(false)

    channel.subscribed(markLive)
    channel.error(markOffline)
    channel.listen(
      '.notification.created',
      (payload: NotificationCreatedPayload) => {
        onEventRef.current(payload)
      },
    )

    return () => {
      channel.stopListening('.notification.created')
      echo.leave(channelName)
      setLive(false)
    }
  }, [userUuid, enabled])

  return { live }
}
