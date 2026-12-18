# WayTara Charge website (`apps/charge`)

The drivers' website. `pnpm --filter ./apps/charge build` first builds the Charge app (`apps/mobile`) as a website into `public/`
(`scripts/build-app.mjs`), then this Next.js server hands it out.

## Two ways it runs

| Site | What it serves | Settings |
| --- | --- | --- |
| charge-beta.waytaraenergy.com (Coolify "Waytara Charge Beta", from this repo) | The app on every page, talking to WayTara's own Supabase | `CHARGE_APP_ONLY=1`, `CHARGE_APP_DATA=server`, `CHARGE_APP_SUPABASE_URL`, `CHARGE_APP_SUPABASE_ANON_KEY` (the public key), `NEXT_PUBLIC_CHARGE_ORIGIN` |
| charge.waytaraenergy.com (Coolify "Waytara Charge", still from waytara-web) | The old pages; the app only after `/new` (cookie), `/old` goes back | Supabase Cloud, Cashfree and Firebase settings |

- `CHARGE_APP_ONLY=1`: no `/new` cookie needed; `/api/c`, `/j` and `/p` links and all files stay as they are.
- `CHARGE_APP_DATA=server`: the app reads and writes WayTara's own Supabase straight from the browser, as the signed-in person; the
  database's row rules decide what each person sees. The security rules (`next.config.ts`) then allow that address (https, wss, pictures).
- Only the public key goes into the app. Never put a service key into any `CHARGE_APP_*` or `NEXT_PUBLIC_*` setting.

## Deploys

Coolify builds on every push to `main` that touches `apps/charge/**`, `apps/mobile/**` or `packages/**`.
