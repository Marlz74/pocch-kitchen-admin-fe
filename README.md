# POCCH Kitchen Admin

Web admin for kitchen operations: overview, orders queue, menu, pricing, packs, finance, users & roles, organisation, and audit history.

Built with **React 19**, **TypeScript**, **Vite**, and **Tailwind CSS**.

## Prerequisites

- Node.js 20+ (LTS recommended)
- npm 10+

Related services (run separately):

| Service | Default URL |
| --- | --- |
| Kitchen Admin | `http://localhost:5175` |
| Kitchen API | `http://localhost:8001` |
| Identity (OIDC) | `http://localhost:8000` |
| Reverb (live updates) | `ws://localhost:8080` |

## Getting started

```bash
npm install
cp .env.example .env
# Edit .env — see Configuration below
npm run dev
```

Open `http://localhost:5175`.

## Configuration

| Variable | Purpose |
| --- | --- |
| `VITE_OIDC_ISSUER` | Identity issuer URL |
| `VITE_OIDC_CLIENT_ID` | OIDC client (`kitchen-admin`) |
| `VITE_OIDC_REDIRECT_URI` | Callback URL (`…/auth/callback`) |
| `VITE_KITCHEN_API_URL` | Kitchen API base (`…/api/v1`) |
| `VITE_REVERB_APP_KEY` | Same as API `REVERB_APP_KEY` |
| `VITE_REVERB_HOST` / `PORT` / `SCHEME` | Websocket endpoint |

Sign-in uses Identity (OIDC), then a Kitchen cookie session (Sanctum) with CSRF.

Restart `npm run dev` after changing env vars.

## Local stack

Typical three-terminal setup:

```bash
# Identity (separate repo) — port 8000

# Kitchen API
cd ../kitchen-pocch-be
php artisan serve --port=8001
php artisan reverb:start

# Kitchen Admin
npm run dev
```

## What you can manage

- **Overview** — sales, attention items, recent orders
- **Orders** — live queue, history, counter checkout
- **Menu** — catalogue and today’s board
- **Pricing** — staff discounts and daily limits
- **Packs** — staff wallet packs and grants
- **Finance** — sales, balances, transaction history
- **Users** — staff directory, visitors, roles
- **Roles** — permissions for Kitchen Admin
- **Organisation** — kitchens
- **Audit logs** — sensitive actions

## Live order queue

On the Orders page, a **Live** / **Offline** badge shows websocket status. The queue updates when:

- a counter order is created
- an order status changes (preparing, ready, completed, cancelled)

If Reverb is not running, the badge stays **Offline**; the page still loads over HTTP.

## Scripts

```bash
npm run dev       # local development
npm run build     # typecheck + production bundle
npm run preview   # serve the production build
npm run lint      # ESLint
```

## Related repositories

- [`kitchen-pocch-be`](../kitchen-pocch-be) — Kitchen API
- [`kitchen-pocch-fe`](../kitchen-pocch-fe) — staff-facing app
