import Echo from 'laravel-echo'
import Pusher from 'pusher-js'

const apiBase =
  import.meta.env.VITE_KITCHEN_API_URL ?? 'http://localhost:8001/api/v1'
const apiOrigin = new URL(apiBase, window.location.origin).origin

function readXsrfToken(): string | null {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/)
  if (!match?.[1]) return null
  try {
    return decodeURIComponent(match[1])
  } catch {
    return match[1]
  }
}

let echoInstance: Echo<'reverb'> | null = null

function reverbConfigured(): boolean {
  return Boolean(import.meta.env.VITE_REVERB_APP_KEY)
}

/** Shared Echo client for Kitchen Reverb (SPA cookie auth). */
export function getEcho(): Echo<'reverb'> | null {
  if (!reverbConfigured()) return null
  if (echoInstance) return echoInstance

  // pusher-js is the transport Reverb speaks; Echo expects it globally.
  ;(window as unknown as { Pusher: typeof Pusher }).Pusher = Pusher

  const scheme = import.meta.env.VITE_REVERB_SCHEME ?? 'http'
  const port = Number(import.meta.env.VITE_REVERB_PORT ?? 8080)
  const forceTLS = scheme === 'https'

  echoInstance = new Echo({
    broadcaster: 'reverb',
    key: import.meta.env.VITE_REVERB_APP_KEY,
    wsHost: import.meta.env.VITE_REVERB_HOST ?? 'localhost',
    wsPort: port,
    wssPort: port,
    forceTLS,
    enabledTransports: ['ws', 'wss'],
    authEndpoint: `${apiOrigin}/broadcasting/auth`,
    authorizer: (channel) => ({
      authorize: (socketId, callback) => {
        void fetch(`${apiOrigin}/broadcasting/auth`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            ...(readXsrfToken()
              ? { 'X-XSRF-TOKEN': readXsrfToken() as string }
              : {}),
          },
          body: JSON.stringify({
            socket_id: socketId,
            channel_name: channel.name,
          }),
        })
          .then(async (response) => {
            const data = (await response.json()) as {
              auth?: string
              channel_data?: string
              shared_secret?: string
              message?: string
            }
            if (!response.ok || typeof data.auth !== 'string') {
              callback(
                new Error(data.message ?? 'Broadcast auth failed'),
                null,
              )
              return
            }
            callback(null, {
              auth: data.auth,
              channel_data: data.channel_data,
              shared_secret: data.shared_secret,
            })
          })
          .catch((error: unknown) => {
            callback(
              error instanceof Error ? error : new Error('Broadcast auth failed'),
              null,
            )
          })
      },
    }),
  })

  return echoInstance
}

export function leaveKitchenOrdersChannel(kitchenUuid: string): void {
  echoInstance?.leave(`kitchens.${kitchenUuid}.orders`)
}
