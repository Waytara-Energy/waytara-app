# WayTara Charge

The WayTara Charge app: drivers find, book, pay for and follow a charge; charger owners and their teams run their
chargers (management mode). One code base for iPhone, Android and the website.

| Folder | What it is |
| --- | --- |
| `apps/mobile` | The app (Expo, React Native). Also built for the web and served by the website. Has its own lockfile. |
| `apps/charge` | The website and its server routes (Next.js), at charge.waytaraenergy.com |
| `packages/charge` | Charging rules shared by both: money, bookings, places, status |
| `packages/config` | Shared TypeScript, Tailwind and security header settings |
| `packages/supabase` | The database client for the website's server |
| `supabase/` | The database for our own Supabase: migrations, sample data, its removal, and the role-by-role tests |

## Working on it

```
pnpm install
pnpm app:install
pnpm --dir apps/mobile app        # the app, in Expo Go
pnpm --filter waytara-charge dev  # the website on port 3002
pnpm test:db                      # the database checks (no Docker needed)
```

Settings and keys are never in this repository: see `.env.example` for the names; the values live in Coolify.

## Status

The app and the website are being moved from Supabase Cloud to WayTara's own Supabase (see `supabase/README.md`).
Until then the website still talks to Supabase Cloud, and the database here holds sample data only.

Copyright © WayTara Energy. All rights reserved. The code is public to read; it is not licensed for reuse.
