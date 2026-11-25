# WayTara App DV01 (Android + iOS)

This folder is the **WayTara customer mobile app**, a separate project from the website. Read `PLAN.md` first: it holds the scope, the stack, the live-data design, the phases and the open decisions. Keep `PLAN.md` (decision log) and `SHARED_WITH_WEB.md` up to date as you work.

## The project in one paragraph
WayTara Energy sells and monitors solar, battery and EV charging systems in India. The website (`D:\Manoj-Waytara\Projects`, Next.js 16 + Supabase, pnpm monorepo: `apps/web`, `apps/admin`, `packages/supabase`, `packages/ui`) has the customer dashboard. The app gives the same customers the same data on their phone, with push notifications. Same Supabase project (id `yxenvzcfypfqzbpfyuiz`, region Seoul), same users, same Row Level Security.

## Rules
- Name and identity: the app is called **WayTara** (display name, can change later); the live identifier is **`ems.waytaraenergy.app`** (fixed after the first store release), variants `.dv` and `.tv`. Versions use the labels DV (development), TV (test), V (live) plus the line, e.g. `DV1.4.2` -> `TV1.4.2` -> `V1.4.2` (PLAN section 7A). Only `app.config.ts` knows about variants (via `APP_VARIANT`).
- `GLOSSARY.md` explains every key name, short code and abbreviation. **Whenever you introduce a new one (a preference key, notification channel, env variable, table, tag, abbreviation), add its row there in the same change.**
- Permissions (notifications, biometrics, camera) are asked only when needed, after a pre-screen, and can be turned on later from the Permissions screen (PLAN section 6A). Never declare a permission the app does not use.
- Stack: Expo + React Native + TypeScript (strict), Expo Router, TanStack Query, MMKV, expo-secure-store, expo-notifications, NativeWind, EAS Build. pnpm.
- This repo never imports from the website repo. Anything reused is **copied** and listed in `SHARED_WITH_WEB.md` (what, from which file, date).
- Live data: one framework-free store and one ref-counted realtime hub (PLAN section 4). A screen never keeps its own copy of server data and never opens its own channel. `src/core/` has no React and no Expo imports and is unit tested first.
- Only the Supabase **anon key + the user's session** in the app. Never a service-role key, never any secret. Privileged work goes through the website's API routes.
- Preferences: one typed module (`src/core/prefs`), no screen reads storage keys directly.
- Check each screen on a small Android and an iPhone-size screen, light and dark.
- Commits: one per task, with a timesheet-style body (task, date, start/end IST, hours, work done, files, verification, open items). **No Co-Authored-By line or other attribution trailer.** Commit only when told; push only when told.
- Do not test after every tiny tweak: run the checks when two or three changes have piled up.
- Changes needed in the website repo (push tables, bearer-token API routes, link files: PLAN section 9) are made **there**, with its own rules (migration + test, draft PR for CI proof, live changes only with approval). Ask before touching it.
- The owner is not a mobile specialist: explain choices in plain words, recommend one option, and say what you did and did not verify.

## Where the web code to look at is
- Live telemetry store: `Projects\apps\web\src\lib\telemetry\` (store, live-manager, cache, coalesce, combine, types)
- Realtime provider and refresh: `Projects\packages\ui\src\realtime-provider.tsx`, `apps\web\src\components\dashboard\realtime-refresh.tsx`
- Roles: `Projects\packages\supabase\src\roles.ts`; client helpers in the same package
- Dashboard pages: `Projects\apps\web\src\app\dashboard\*`
- Alerts and e-mails pipeline: `Projects\docs\OPERATIONS.md` (section "Device alerts and e-mails"), cron routes in `apps\web\src\app\api\cron\*`
- Database migrations: `Projects\packages\supabase\supabase\migrations\`
