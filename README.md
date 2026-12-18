# POCCH Kitchen Admin

The admin and counter app for POCCH Kitchen. Admins manage the menu, prices, packs, users, roles, kitchens and printers. Finance staff see sales and exports. Counter staff take orders and payments (POS). Kitchen staff use the full-screen **Kitchen screen**. Everyone signs in with their POCCH account and sees only what their role allows. People with only the `staff` role see **No access**; they use the staff app.

Built with React 19, TypeScript, Vite 8 and Tailwind CSS 4. It is a static single-page app: no Node server in production.

## Development setup

You need Node.js 20.19+ or 22.12+, npm 10+, and POCCH Identity on port 8000.

1. **Install packages.**

   ```bash
   npm install
   ```

2. **Create `.env`.** The defaults in `.env.example` are already the local values.

   ```bash
   cp .env.example .env
   ```

   Set `VITE_REVERB_APP_KEY` to the API's `REVERB_APP_KEY` (leave it empty to run without live updates).

3. **Start the Kitchen API** in other terminals:

   ```bash
   cd ../kitchen-pocch-be
   php artisan serve --port=8001
   php artisan reverb:start        # live updates, port 8080
   ```

   The API's `.env.example` already allows `localhost:5175` (`SANCTUM_STATEFUL_DOMAINS`, `FRONTEND_URLS`, `FRONTEND_URL`).

4. **Start the app.**

   ```bash
   npm run dev
   ```

5. **Open http://localhost:5175 and sign in.** Use `localhost` everywhere, never `127.0.0.1`, or the session cookie won't be shared.

Restart `npm run dev` after changing any `VITE_` variable.

## Production deployment

1. **Set the `VITE_` variables** in `.env.production` or the build environment (see [Settings](#settings)). They are **baked in at build time**; a missing one quietly falls back to `localhost`.
2. **Build.**

   ```bash
   npm ci
   npm run build        # type-checks, then builds to dist/
   ```

3. **Serve `dist/` over HTTPS**, sending every unknown path to `index.html` (the app uses real URLs like `/orders`).
4. **Caching:** `assets/` can be cached for a year (file names are hashed). `index.html` and `downloads/` must be `no-cache`, or people keep the old version.

   ```nginx
   server {
       listen 443 ssl http2;
       server_name admin.kitchen.example.com;
       root /var/www/kitchen-admin/dist;

       location /assets/    { add_header Cache-Control "public, max-age=31536000, immutable"; try_files $uri =404; }
       location /downloads/ { add_header Cache-Control "no-cache"; try_files $uri =404; }
       location /           { add_header Cache-Control "no-cache"; try_files $uri $uri/ /index.html; }
   }
   ```

5. **Set up the API and Identity.** The app and API must share a parent domain (for example `admin.kitchen.example.com` and `api.kitchen.example.com`). On the API:
   - `SESSION_DOMAIN=.kitchen.example.com` and `SESSION_SECURE_COOKIE=true`
   - `SANCTUM_STATEFUL_DOMAINS` includes `admin.kitchen.example.com`
   - `FRONTEND_URL=https://admin.kitchen.example.com`, and `FRONTEND_URLS` (CORS) includes it
   - `REVERB_*` uses the public host, port 443, scheme `https`

   On Identity, the `kitchen-admin` client must allow `https://admin.kitchen.example.com/auth/callback` (redirect) and `https://admin.kitchen.example.com/login` (after logout).
6. **Set up the kitchen PCs** with [docs/kitchen-screen-setup.md](docs/kitchen-screen-setup.md) and [docs/kitchen-print-agent.md](docs/kitchen-print-agent.md).

To try a build locally: `npm run build && npm run preview -- --port 5175` (stop `npm run dev` first; sign-in needs port 5175).

## Settings

All settings are public (they end up in the browser). Never put a secret here.

| Variable | Development | Production |
|---|---|---|
| `VITE_KITCHEN_API_URL` | `http://localhost:8001/api/v1` | `https://api.kitchen.example.com/api/v1` |
| `VITE_OIDC_ISSUER` | `http://localhost:8000` | your Identity URL |
| `VITE_OIDC_CLIENT_ID` | `kitchen-admin` | `kitchen-admin` |
| `VITE_OIDC_REDIRECT_URI` | `http://localhost:5175/auth/callback` | `https://admin.kitchen.example.com/auth/callback` |
| `VITE_OIDC_POST_LOGOUT_REDIRECT_URI` | `http://localhost:5175/login` | `https://admin.kitchen.example.com/login` |
| `VITE_REVERB_APP_KEY` | the API's `REVERB_APP_KEY` | the API's `REVERB_APP_KEY` |
| `VITE_REVERB_HOST` | `localhost` | `api.kitchen.example.com` |
| `VITE_REVERB_PORT` | `8080` | `443` |
| `VITE_REVERB_SCHEME` | `http` | `https` |

## Checks before pushing

There are no automated tests. Run:

```bash
npx tsc -b         # must pass
npm run lint       # about 35 older react-hooks/set-state-in-effect errors exist; don't add new ones
npm run build      # must pass
```

Then sign in and open the screens you changed, with a role that has access and one that doesn't.

## Code conventions

- Single quotes, no semicolons, 2-space indent. Match the file you're in.
- **No Prettier.** Don't add or run it; it would rewrite every file.
- Reuse shared components in `src/components/patterns` and `src/components/ui`, and `usePaginatedQuery` for paged lists.
- New page: a lazy route wrapped in `RequirePermission` in `src/App.tsx`, plus an item in `src/config/navigation.ts` with the same permission.
- Words on screen: plain language staff understand. Say what happened and what to do next.

## Troubleshooting

| Problem | Fix |
|---|---|
| Sent back to sign-in, or "Could not start a secure Kitchen session" | Dev: use `localhost` everywhere. Prod: app and API share a parent domain, `SESSION_DOMAIN` set, HTTPS. Clear cookies and sign in again. |
| `419` on save | Same cookie fixes as above. |
| CORS error in the console | Add the app's exact origin to the API's `FRONTEND_URLS`, then `php artisan config:clear`. |
| Identity rejects the redirect | `VITE_OIDC_REDIRECT_URI` must match what Identity has for `kitchen-admin`. |
| **No access** after sign-in | Give the person a role on the Users page. |
| **Offline** / **Reconnecting…** | Reverb isn't reachable. Is `reverb:start` running? Do `VITE_REVERB_*` match the API? Restart dev or rebuild. |
| Changed `.env`, nothing changed | Restart `npm run dev`, or rebuild in production. |
| Blank page or 404 on refresh | Add the `index.html` fallback on the server. |
| Old version after deploy | Serve `index.html` with `Cache-Control: no-cache`. |
| Print agent download 404 | Run `make release VERSION=x.y.z` in `kitchen-print-agent`, commit, rebuild, deploy. |

## Related docs

- [Kitchen screen setup](docs/kitchen-screen-setup.md)
- [Kitchen printers and the print agent](docs/kitchen-print-agent.md)
- [Kitchen API README](../kitchen-pocch-be/README.md) and [staff sync](../kitchen-pocch-be/docs/staff-sync.md)
- [Staff app README](../kitchen-pocch-fe/README.md)
- [Print agent README](../kitchen-print-agent/README.md)
