# POCCH Kitchen Admin

Operations console for centre kitchens: overview, live order queue, menu board, pricing, packs & grants, finance, tickets, sales export links, users & roles, organisation, and audit history.

Built with **React 19**, **TypeScript**, **Vite**, and **Tailwind CSS**.

## Overview

| Concern | How it works |
| --- | --- |
| Sign-in | Identity OIDC (`kitchen-admin`) → Kitchen `POST /auth/login` → Sanctum cookie |
| Access | Backend `can_access_admin_portal`; staff-only accounts see **No access** |
| Scope | Kitchen switcher filters queues, finance, and overview |
| Live queue | Reverb websocket on Orders |
| Public exports | `/share/sales/:token` (no sign-in) |

## Related services

| Service | Default URL |
| --- | --- |
| Kitchen Admin | `http://localhost:5175` |
| Kitchen API | `http://localhost:8001` |
| Staff app | `http://localhost:5176` |
| Identity (OIDC) | `http://localhost:8000` |
| Reverb | `ws://localhost:8080` |

## Prerequisites

- Node.js 20+ (LTS)
- npm 10+
- Kitchen API + Identity running

## Getting started

```bash
npm install
cp .env.example .env
# Fill VITE_* — see Configuration
npm run dev
```

Open `http://localhost:5175`.

## Configuration

| Variable | Purpose |
| --- | --- |
| `VITE_OIDC_ISSUER` | Identity issuer |
| `VITE_OIDC_CLIENT_ID` | `kitchen-admin` |
| `VITE_OIDC_REDIRECT_URI` | `http://localhost:5175/auth/callback` |
| `VITE_KITCHEN_API_URL` | `http://localhost:8001/api/v1` |
| `VITE_REVERB_APP_KEY` / `HOST` / `PORT` / `SCHEME` | Must match API `REVERB_*` |

Restart `npm run dev` after changing env vars.

## Local stack

```bash
# Identity — port 8000 (separate repo)

# Kitchen API
cd ../kitchen-pocch-be
php artisan serve --port=8001
php artisan reverb:start

# Kitchen Admin
npm run dev
```

## What you can manage

- **Overview** — period sales, attention, recent orders
- **Orders** — live queue, history, counter checkout, payment issues deep-link
- **Menu** — catalogue and daily availability
- **Pricing** — staff discounts and entitlements
- **Packs** — wallet packs
- **Finance** — sales vs books, tills, gateway clearing, wallet liability, ledger
- **Tickets** — staff support threads
- **Sales exports** — date-range share links (public summary page)
- **Users / Roles** — directory, role assignment, **Sync staff**
- **Organisation** — kitchens, delivery locations
- **Audit** — sensitive actions

## Important notes

### Access

Kitchen Admin is for **operations / admin / kitchen** roles only. Synced staff with the default `staff` role belong in the staff app.

### Staff sync — switch to HRIS when ready

> **Reminder:** **Sync staff** currently pulls from **Group Identity** on the API (`HRIS_DRIVER=identity`). That is interim. When centre HRIS is available, the backend should use `HRIS_DRIVER=http` so only this centre’s employees are imported. See [`kitchen-pocch-be/docs/staff-sync.md`](../kitchen-pocch-be/docs/staff-sync.md).

### Sales export URLs

Copied share links use the API’s `FRONTEND_URL`. Ensure the API `.env` has `FRONTEND_URL=http://localhost:5175` (not `APP_URL`).

### Live orders

Orders page shows **Live** / **Offline**. If Reverb is down, HTTP still works; the queue will not auto-refresh.

## Scripts

```bash
npm run dev
npm run build
npm run preview
npm run lint
```

## Related repositories

- [`kitchen-pocch-be`](../kitchen-pocch-be) — Kitchen API (+ Postman collection)
- [`kitchen-pocch-fe`](../kitchen-pocch-fe) — staff-facing app
