# WayTara Charge database

The database for the charge app (driver side and charger management), for the self-hosted Supabase on our server.
Designed fresh; nothing is copied from Supabase Cloud. The plan is in `docs/CHARGE_SELF_HOST_PLAN.md`.

## Files

| File | What it holds |
| --- | --- |
| `migrations/…100_base.sql` | Schemas (`public` for the API, `private` for helpers), extensions, every fixed list (enums) |
| `migrations/…200_tables.sql` | All tables, checks, indexes |
| `migrations/…300_access_rules.sql` | Who may see what: helper checks, row security on every table, grants, linking numbers to accounts, audit log |
| `migrations/…400_actions.sql` | What people do: staff setup, the owner's team, stores and flats, lists, offers, chargers, reviews, reports; the management views |
| `migrations/…500_charging.sql` | Prices, start and stop, the hub's functions, settling a charge, wallet, payments, refunds, bookings, bills, payouts, clock jobs |
| `migrations/…600_jobs.sql` | pg_cron schedule, Realtime tables, Storage buckets and their rules |
| `migrations/…700_car_models.sql` | The cars drivers choose from (real data, made from the app's list) |
| `migrations/…800_driver_reads.sql` | What the driver app reads besides tables: when a charger is taken, a site's ratings |
| `migrations/…900_team_reads.sql` | What the management screens read: my seats, ratings with first names, the offer a charge used; restarting a charger; the driver map's chargers |
| `migrations/…1000_payments.sql` | What paying with Cashfree needs: a charge's payment keeps its charger, the paid amount not used yet, refunds of unstarted charges after 2 hours, the refunds job (every minute) |
| `migrations/…1100_advisor.sql` | The Supabase advisor's points: views run as the caller (their checks in private functions), checked actions live in `private` (or `visitor` for the few visitors may call) behind plain wrappers of the same name in `public`, row rules ask who is signed in once per query, every foreign key has an index |
| `migrations/…20261220000000_hub_login_check.sql` | The hub's own sign-in (role `charge_hub`: only the hub_* functions) and the "Check connection" request (`check_charger`) |
| `migrations/…20261221000000_hub_open_transactions.sql` | The charges started from the app that are still running, which the hub reads again after it restarts (`hub_open_transactions`) |
| `migrations/…20261222000000_one_phone.sql` | One phone at a time: signing in on a phone ends the sign-in of the phone used before (`claim_phone`); the website's sign-ins are not counted |
| `migrations/…20261223000000_push.sql` | Push notifications for the phone app: new notifications and silent live-card updates of running charges, sent every 10 s through Expo (`register_push` keeps one phone, `forget_push` at sign-out) |
| `migrations/…20261225000000_legal_notes_wrappers.sql` | The legal advisor's notes functions (`legal_notes_read`, `legal_note_save`) moved to `visitor` behind plain wrappers, like all others |
| `functions/payments/` | The Edge Function that talks to Cashfree: makes orders, UPI app links and QR codes, checks a payment, takes Cashfree's signed messages, sends refunds |
| `seed/sample.sql` | Sample customers, sites, people, lists, offers, 30 days of charges, bookings, ratings, a pretend hub |
| `seed/remove-sample.sql` | Removes all sample data; `seed/check-sample.sql` proves nothing is left |
| `tests/` | The local test database and the role-by-role checks |

## Who gives which role

- WayTara admin (`staff`) sets the **owner** of a customer (`customer_owners`), and only that.
- The owner gives every other role at their sites (`site_members`): manager, operator, viewer, and each store, flat or room its admin.
- Drivers, family and guests have no role: they charge where the map or a site's list lets them.

Reads go through row security; every change that matters goes through a function that checks the person first.
The management screens read the views `site_people`, `site_team`, `site_sessions`, `site_bookings`, which hide phone numbers and money from roles that may not see them.

## Testing on a PC (no Docker)

```
npm i -D @electric-sql/pglite
pnpm test:db
```

It loads every migration and the sample data into Postgres running in Node (PGlite), then runs each role against the rules
(what they may read, change and call, including direct calls they should not be able to make), a paid charge from start to
refund, and the sample removal. The Supabase parts the migrations need are imitated in `tests/supabase-stub.sql`.

## Sample sign-ins

Test numbers with the fixed code set in Supabase (see the top of `seed/sample.sql`): 99999 00001 is the test driver,
99999 00010 the owner Sanjay R, 99999 00011 to 00013 the mall's manager, operator and viewer, 99999 00030 the café's admin,
99999 00103 Flat 4B's admin, 99999 00090 to 00092 WayTara staff.

## On our server

The database runs on WayTara's own Supabase (Coolify service "Charge Supabase" on the WayTara server).

- API: `https://supabase.waytaraenergy.com` (`/rest/v1`, `/auth/v1`, `/storage/v1`, `/realtime/v1`). It needs the API key.
- Studio: the same address, behind the company e-mail lock and Supabase's own password.
- The database port is not open to the internet. Migrations are applied on the server, one file at a time, each all-or-nothing.
- Sign-up is off until the SMS hook is ready; sample people are made by `seed/sample.sql`.
- A backup is made every night at 03:00 IST and kept for 14 days.
- `tests/api-check.py` checks the API on the server as a stranger, a driver and the owner.
- The payments function lives in the service's `volumes/functions/payments/` folder on the server. It reads `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET` and `CASHFREE_ENV` ("sandbox" or "production") from the service's settings in Coolify. After a change to its file, restart the functions container.
- Cashfree's messages go to `https://supabase.waytaraenergy.com/functions/v1/payments/webhook` (set on each order, and in Cashfree's dashboard for live mode). The refunds job finds the function through two Vault entries, `payments_url` and `payments_key`.
- Keys and passwords live only in Coolify, never in this repository.
