# POCCH Kitchen Admin

React + TypeScript + Vite admin app for Kitchen: organisation, users/roles, menu, counter checkout, and the live orders queue.

## Local setup

```bash
npm install
cp .env.example .env   # if needed
npm run dev
```

Default Vite URL: `http://localhost:5175`.

Point the API and Identity issuer at your local backends:

```env
VITE_OIDC_ISSUER=http://localhost:8000
VITE_OIDC_CLIENT_ID=kitchen-admin
VITE_OIDC_REDIRECT_URI=http://localhost:5175/auth/callback
VITE_KITCHEN_API_URL=http://localhost:8001/api/v1
```

Auth uses Identity OIDC plus a Kitchen Sanctum SPA cookie session (`credentials: 'include'` + CSRF).

## Live order queue (WebSockets)

Orders page shows a **Live / Offline** badge and updates the queue without a full refresh when:

- a counter (or API) order is created
- an order status changes (prepare / ready / complete / cancel)

### Stack

- **laravel-echo** + **pusher-js** talking to **Laravel Reverb** on the Kitchen API
- Private channel: `kitchens.{kitchenUuid}.orders`
- Event: `.order.updated` (`change: created | status`, plus full order payload)
- Channel auth: `POST {API origin}/broadcasting/auth` with SPA cookies + `X-XSRF-TOKEN`

### Frontend env

Must match Kitchen API Reverb settings:

```env
VITE_REVERB_APP_KEY=...        # same as REVERB_APP_KEY
VITE_REVERB_HOST=localhost
VITE_REVERB_PORT=8080
VITE_REVERB_SCHEME=http
```

Restart `npm run dev` after changing these.

### Run alongside the API

```bash
# kitchen-pocch-be
php artisan serve --port=8001
php artisan reverb:start

# kitchen-admin-fe
npm run dev
```

If Reverb is not running, the badge stays **Offline**; list loads still work over HTTP.

### Key files

| Path | Role |
| --- | --- |
| `src/realtime/echo.ts` | Echo / Reverb client + cookie authorizer |
| `src/realtime/useKitchenOrdersChannel.ts` | Subscribe / leave kitchen orders channel |
| `src/pages/OrdersPage.tsx` | Applies live payloads to queue / history UI |

## Scripts

```bash
npm run dev      # Vite HMR
npm run build    # tsc + production bundle
npm run lint     # ESLint
npm run preview  # preview production build
```
