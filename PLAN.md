# WayTara App DV01: development plan

Mobile app (Android and iOS) for WayTara customers. One code base, built on the same Supabase backend as the website.
Written 2026-11-25 from a read of the web code base (`D:\Manoj-Waytara\Projects`). Keep this file up to date: it is the plan, and the decision log at the bottom is the memory.

---

## 1. What we are building (DV01 scope)

**Who it is for:** the customer who owns a solar / battery / EV site. Same account as the website (same `profiles` row, same login).
**Not in DV01:** partner area, staff / admin tools, site-engineer tools, the public marketing pages, the planner and the blog. (Partner and site-engineer views come in a later version, DV02+.)

**The app has to:**
1. Show the live state of the site (energy flow, battery, solar, grid, EV) and keep it live without the person pulling to refresh.
2. Tell the person when something happens (device offline, fault, alarm, support reply, ticket update, bill due) as a push notification, and open the right screen when tapped.
3. Be fast to open (cached data on screen at once, fresh data a moment later) and never show a blank screen on a bad network.
4. Remember the person's choices (site, theme, ranges, notification switches, last tab) in preferences.

### Screens (mirror the web dashboard, trimmed for a phone)

| Tab / area | Screens | Comes from (web) |
|---|---|---|
| **Overview** (home) | Energy flow, today's numbers, device status pill, weather sky header, alerts bell | `dashboard/(overview)`, `overview-sky`, `go-live` |
| **Monitoring** | Live values per device, charts (today, 7 d, 30 d), Go Live | `dashboard/monitoring` |
| **Devices** | Device list, device detail, settings log, health | `dashboard/devices`, `settings/instruments` |
| **Support** | Ticket list, ticket thread (text, files, rating), new ticket | `dashboard/support` |
| **More** | Performance, Reports, Billing, Maintenance, Weather, Sites, EV sessions, Settings (profile, appearance, notifications, security), Help, Sign out | the rest of `dashboard/*` |
| **Auth** (outside the tabs) | Welcome, Sign in, OTP, Forgot / reset password, Invite acceptance, Biometric unlock | `(auth)/*` |

Release order of screens is in section 8.

---

## 2. Technology choices (and why)

| Area | Choice | Why |
|---|---|---|
| Framework | **React Native with Expo (SDK current stable), TypeScript strict** | The team and the web app are TypeScript. Supabase's JS client runs unchanged. The web's framework-free logic (telemetry store, bucket maths, alert rules, formatters) can be reused almost line for line. |
| Builds | **EAS Build + EAS Submit (cloud)** | This PC is Windows with no Java / Android SDK, and iOS can only be built on a Mac or in the cloud. EAS builds both without local toolchains. |
| Over-the-air fixes | **EAS Update** | Ship JS fixes in minutes without a store review (native changes still need a build). |
| Navigation | **Expo Router** (file-based, on React Navigation) | Same mental model as Next.js routes; deep links and push-tap routing come for free. |
| Server data | **TanStack Query** | Caching, retries, background refetch, offline persistence, request de-duplication. |
| Realtime + shared live state | **One framework-free store + one realtime hub** (section 4), read through `useSyncExternalStore` selectors | This is the "centralised objects, no duplication" requirement. Same design as the web's `TelemetryStore`. |
| Local storage | **MMKV** for preferences and small caches (the "shared preferences"), **expo-secure-store** for the session tokens, **expo-sqlite** only if the chart cache outgrows MMKV | MMKV is synchronous and fast: the app can read the last site / theme before the first frame. |
| Push | **expo-notifications** with FCM (Android) and APNs (iOS), sent through Expo's push service (or FCM / APNs directly later) | One token format, one server call, works for both platforms. |
| Lists | **FlashList** | Smooth long lists (readings, tickets, sessions). |
| Charts | **react-native-svg** with our own light chart components first; **Skia (victory-native XL)** only if we need many thousand points or fancy animation | The web already shows bucketed series (15 min, 1 h, 1 day), so point counts are small. |
| Animation | **Reanimated 3 + Gesture Handler** | UI-thread animation (the energy flow and the sky). The weather sky shader is WebGL on the web: on the phone start with a gradient + simple animated layers, then try Skia shaders later (decision D-05). |
| Styling | **NativeWind** (Tailwind classes) with tokens copied from the web (`--primary #16A34A`, `--destructive #EF4444`, background `#FFFFFF` / dark `#0A0F0D`, fonts Poppins + Outfit) | Same look as the site, and the team already thinks in Tailwind. |
| Forms / validation | **react-hook-form + zod** | Same schemas as the web where they exist. |
| Errors / analytics | **Sentry** (crashes, performance), simple first-party event log in Supabase later | We need to see crashes from real phones. |
| Tests | **Vitest or Jest** for logic, **React Native Testing Library** for components, **Maestro** for end-to-end flows on a real build | Logic tests are the bulk (same as the web: 1100+ tests). |
| CI | **GitHub Actions**: type-check, lint, tests on every push; EAS Build on tags | Same discipline as the web repo. |
| Package manager | **pnpm** (already installed, v12) | Same as the web. |

**Considered and not chosen:** Flutter (new language, cannot reuse any web logic), native Swift + Kotlin (two code bases), PWA / Capacitor wrapper of the website (no real push on iOS reliability, weak performance for live charts, would not meet "proper app").

---

## 3. Folder and repository layout

The app lives **outside** the website repo: `D:\Manoj-Waytara\waytara-app-dv01\` (its own git repo, e.g. `waytara-app`). It never imports from `Projects`; shared things are **copied on purpose** and recorded in `SHARED_WITH_WEB.md`, so the web repo can change without breaking the app.

```
waytara-app-dv01/
  PLAN.md  CLAUDE.md  KICKOFF.md  SHARED_WITH_WEB.md  GLOSSARY.md  CHANGELOG.md
  app.config.ts  eas.json  package.json  tsconfig.json
  app/                         Expo Router screens (thin: they only compose)
    (auth)/  sign-in.tsx  otp.tsx  forgot.tsx  invite/[token].tsx
    (tabs)/  index.tsx (Overview)  monitoring.tsx  devices/  support/  more/
    _layout.tsx                providers, auth gate, push-tap routing
  src/
    core/                      framework-free, fully unit tested
      store/                   EntityStore, TelemetryStore, selectors
      realtime/                RealtimeHub (channels, ref-count, backoff, AppState)
      cache/                   MMKV adapters, stale-while-revalidate
      prefs/                   typed preferences (one place, one schema)
      format/                  units, dates (IST), energy, money
      alerts/ rules/           ported logic from the web
    data/                      Supabase client, queries, mappers, generated types
    features/                  overview, monitoring, devices, support, billing, ...
      <feature>/ components/ hooks/ queries.ts
    ui/                        design system: Button, Card, Pill, Sheet, Skeleton, charts
    notifications/             registration, channels, handlers, deep links
    theme/                     tokens, light / dark
  e2e/                         Maestro flows
  .github/workflows/
```

Rules: a screen file stays under about 80 lines; all logic is in `core/` or `features/`; `core/` has no React and no Expo imports so it is tested in plain Node.

---

## 4. The centralised live-data design (the core of the app)

This is what makes pages fast, reliable and free of duplicate work. The website already proves the idea (`apps/web/src/lib/telemetry/`: store, live-manager, cache, coalesce, combine) and DV01 reuses it.

```
Supabase Realtime (1 channel per device)   Supabase REST / RPC
            |                                       |
        RealtimeHub                          TanStack Query (request layer)
   (ref-counted, backoff,                    (de-duplicated, cached, retried)
    AppState + NetInfo aware)                         |
            |                                       |
            +--------------> STORES <---------------+
                     EntityStore (sites, devices, tickets, alerts)
                     TelemetryStore (buckets, live values, device status)
                                   |
                  selector hooks: useDevice(id), useLiveValue(id,key), ...
                                   |
                       every screen reads the same objects
```

Rules that give "no duplication, updates everywhere":
1. **One owner per fact.** A device, a ticket or an alert exists once, keyed by id, in the EntityStore. Screens never keep their own copy; they subscribe to a selector.
2. **One channel per device, however many screens want it.** The hub counts users (ref-count): first screen opens it, last screen closes it. Opening the same device on Overview and Monitoring uses one connection.
3. **Realtime patches the store; queries fill the store.** Query results are normalised into the store; a live message updates the same entry; every subscribed screen re-renders (only the ones whose selected value changed).
4. **Batch and coalesce.** Live messages are collected and applied at most every 150 ms (the web already does this) so a busy device cannot flood the UI thread.
5. **Server is the judge of status.** Device online / offline comes from the server verdict (10 s heartbeat, pg_cron + triggers), never guessed on the phone from timers. The phone only corrects for the clock difference.
6. **Stale-while-revalidate.** Open the app: the last known values show instantly (MMKV), marked "updated 2 min ago", then fresh data replaces them. Never a spinner over empty space.
7. **Foreground / background rules.** App in background: close the live channels after a short grace period (battery, data); push notifications carry anything urgent. App returns to the foreground: re-open channels and re-read the heartbeat, so a missed message cannot leave a healthy device looking offline (the same guard the web has with its 30 s poll).
8. **Offline.** Reads come from the cache; writes (a new ticket, a reply) are queued and retried with an "outbox", shown as "sending".
9. **Realtime for lists uses refresh, not hand-patching,** where rows are joined (the same reasoning as `RealtimeRefresh` on the web): invalidate the query, let it refetch once, debounced.
10. **Typed preferences in one place** (`core/prefs`): one schema, defaults, migrations of old values, and a React hook. No screen reads MMKV keys directly.

**Performance budget (checked on a mid-range Android, not only a new iPhone):** cold start to first useful screen under 2 s with cache; tab switch under 100 ms; 60 fps scrolling; JS memory stable after 30 minutes of live updates; live updates never trigger a whole-screen render.

---

## 5. Authentication and security

- Same Supabase project and the same users. Sign in with email + password, with the email one-time code flow the web already has. Optional **biometric unlock** (Face ID / fingerprint) that re-opens a saved session; the refresh token lives in **SecureStore**, never in plain preferences.
- The app uses only the **anon key + the user's JWT**, so Row Level Security protects the data exactly as on the web. **No service-role key and no secret ever goes in the app** (an app can be unpacked).
- Roles: DV01 lets in customers (`customer`, and `admin` viewing as a customer). Other roles get a polite "use the website" screen until their versions exist.
- Anything that needs a secret or a server (reports, billing and Cashfree, partner flows, the cadence / hub proxy) is called through the website's API routes. **Open item B-02:** those routes read the browser cookie today, so they must also accept `Authorization: Bearer <jwt>` before the app can use them.
- Deep links (invite, reset password, ticket, device) use universal links / app links on the WayTara domain (needs the association files on the website: B-03).
- Certificate pinning is not in DV01 (hard to maintain); the app refuses plain HTTP and checks for a rooted / jailbroken device only as a warning, later.
- Privacy: the web already lists personal data for the DPDP Act. The app adds the push token and device info; the store privacy forms and an in-app delete-account entry are part of the release phase.

---

## 6. Push notifications

**What sends them:** the website's existing cron jobs already decide when to alert (`detect-alerts`, `evaluate-alert-rules`, `send-device-notifications`, `send-support-notifications`, `detect-charging-sessions`). They send e-mail today. DV01 adds a push to the same moment, so e-mail and push never disagree.

**Database (new, on the existing migration chain):**
- `device_push_tokens` (profile_id, expo_push_token, platform, app_version, device_name, last_seen_at, enabled), RLS: a person manages only their own rows; one profile can have several phones.
- `notification_preferences` gets `push_alerts`, `push_support`, `push_maintenance`, `push_billing` next to the existing e-mail switches; the app's Settings screen edits them.
- A `push_outbox` table (id, profile_id, kind, title, body, data, created_at, sent_at, receipt) so every push is logged, retried and never sent twice (idempotency key = alert id + reminder number).

**Server side:** a small sender (in the web app's cron routes, or later an edge function) reads the outbox and calls Expo's push API in batches, checks receipts, and **disables tokens that come back as not registered**.

**In the app:** ask permission at a good moment (after sign-in, with a one-line reason, not on first launch); Android channels (Critical alerts, Support, Maintenance, General); show the notification while the app is open as an in-app banner; tapping opens the exact screen (`waytara://device/<id>`, `ticket/<id>`, `alerts`); badge count from unread alerts; remove the token on sign-out.

**Rules:** critical alerts reminder rhythm is the same as the e-mail's (first at once, then every 3 h until acknowledged); warnings once; "cleared" is a quiet notification; quiet hours later (DV02). Never push for every reading.

---

## 6A. Permissions: asked at the right moment, and how the person turns them on later

**Principle:** ask for a permission only when the person is about to use the feature that needs it, say why in one plain sentence first, and never ask for something DV01 does not use (the stores reject apps that do). A denied permission never breaks the app: the feature shows a clear "turn on" card.

| Permission | Why we need it | When we ask | If the person says no |
|---|---|---|---|
| **Notifications** (Android 13+ and iOS) | Device offline, faults, alarms, support replies, maintenance, bills | Right after the first sign-in, on a "Stay informed" screen with a **Turn on alerts** button (our own pre-screen first: iOS lets the system prompt appear only once, so we never waste it on first launch) | Overview shows a slim banner "Alerts are off: you will not hear when a device goes offline" with **Turn on** that opens the phone's settings for the app. Re-checked every time the app comes to the foreground, so turning it on in settings is noticed at once and the server's `enabled` flag is updated |
| **Biometrics** (Face ID / fingerprint) | Unlock the app without typing the password | Offered once after the first sign-in ("Unlock with fingerprint?"), and any time under Settings > Security | The password sign-in always works; the switch stays off |
| **Camera** | Take a photo for a support ticket or profile picture | Only when the person taps **Take photo** | The **Choose from gallery** path still works; camera card says how to enable |
| **Photos / files** | Attach an image or a document to a ticket | We use the system photo picker and file picker, which need **no permission** on current Android and iOS | n/a |
| **Internet** | Everything | Automatic (no prompt). If there is none, an "Offline" banner shows the last saved values with their age | Cached data stays readable |
| **Location** | Not used in DV01: the weather and map come from the site's saved address | Never asked | n/a. (Needed later only for installer tools, DV02+) |

**Permissions screen** (More > Settings > Permissions): one row per permission with its state (**On / Off / Not asked yet**), one line saying what it does, and a **Turn on** button. Not asked yet: shows the system prompt. Blocked (the person chose "Don't allow" twice, or iOS has already shown it once): opens the app's page in the phone settings, because the system will not show the prompt again.

**First-run checklist:** after the first sign-in a small card on Overview ("2 quick things: alerts, fingerprint") until both are answered or dismissed. Nothing blocks the person from reaching their data.

**Technical rules:**
- All permission code is in one module (`src/notifications/permissions.ts` and `src/core/permissions/`): states are `undetermined | granted | denied | blocked`, one function to read, one to ask, one to open settings, all unit tested with a fake.
- Texts for the system prompts are set in `app.config.ts` (iOS: `NSFaceIDUsageDescription`, `NSCameraUsageDescription`; Android: only the permissions we use, `POST_NOTIFICATIONS`, `USE_BIOMETRIC`, `CAMERA`). Nothing else is declared.
- The notification state is read again on every foreground and sent to the server with the push token, so the website's cron knows whether a push can reach this phone.
- A test matrix is part of Phase 5: first install, allow, deny once, deny twice (blocked), turn on later in settings, turn off later in settings, sign out and in again, update the app. Each on Android and iOS.

---

## 7. Quality, testing and release

- **Definition of done for every task:** types clean, lint clean, logic tests written first for anything in `core/`, a screen checked on **one small Android and one iPhone-size simulator or phone**, dark and light checked, no new console warnings, screen reader labels on controls, the plan / decision log updated.
- **Test pyramid:** many fast tests on `core/` (store, hub, cache, prefs, mappers, formatters), component tests for the design system, a handful of Maestro end-to-end flows (sign in, see live value change, open a ticket, receive a push on a test device).
- **Test data:** a staging Supabase branch or the existing demo account (the web has a demo login) so tests never touch real customers' sites. Live-channel tests use the injected-environment pattern from the web's `live-manager.test.ts`.
- **Release channels:** `development` (dev client on our phones), `preview` (internal installs, EAS Update on), `production` (store builds). Internal testing through **TestFlight** and the **Google Play internal track** before any public release.
- **Versioning:** see section 7A. A kill-switch / minimum-version check in the app (a row in Supabase) so a broken build can be told to update.
- **Monitoring after release:** Sentry crash-free rate target 99.5%+, push delivery rate, cold-start time, API error rate.

---

## 7A. Names, versions and variants (DV1, TV1, V1)

**The app is called "WayTara"** (a display name that can change later in one place: `app.config.ts`).
**The app identifier is `ems.waytaraenergy.app`** (Android package name and iOS bundle id). Unlike the display name it cannot change after the first store release.

**One code line, three stages.** The number is the *line* of the app; the letters say which stage a build is at.

| Label | Stage | Who gets it | Example |
|---|---|---|---|
| **DV** | **D**e**v**elopment | the developer's phones, changes every day | `DV1.4.2` |
| **TV** | **T**est (tester / pre-release) | team and chosen customers for checking | `TV1.4.2` |
| **V** | Live (stores) | all customers | `V1.4.2` |

- `1` is the line. A big redesign starts line 2 (`DV2`, `TV2`, `V2`). `4.2` is the feature / fix number inside the line.
- **The same code keeps its number as it moves up:** `DV1.4.2` -> `TV1.4.2` -> `V1.4.2`. Only the letters change, so everyone can say exactly what is live.
- The stores need a plain number, so the phone's version is always `1.4.2` (Android `versionName`, iOS `CFBundleShortVersionString`); the letters live in the bundle id, the app name and the label shown inside the app. The build number (Android `versionCode`, iOS build) goes up by itself on every build and is never reused.
- **Git tags:** `dv1.4.2`, `tv1.4.2`, `v1.4.2`. The live release also gets a changelog entry in `CHANGELOG.md`.

**Three installable variants on the same phone** (separate identifiers, so a tester can have all three side by side):

| Variant | App name on the phone | Identifier | Link scheme | EAS build profile + update channel | Data it talks to |
|---|---|---|---|---|---|
| Development (DV) | WayTara DV | `ems.waytaraenergy.app.dv` | `waytara-dv://` | `development`, channel `dv` | staging / demo only |
| Test (TV) | WayTara TV | `ems.waytaraenergy.app.tv` | `waytara-tv://` | `test`, channel `tv` | staging / demo, later a few real test accounts |
| Live (V) | WayTara | `ems.waytaraenergy.app` | `waytara://` | `production`, channel `v` | production |

- The three differ by a coloured ribbon on the icon (DV orange, TV blue, live none) so nobody mistakes one for another.
- `app.config.ts` reads one setting, `APP_VARIANT` (`dv`, `tv`, `v`), set by each profile in `eas.json`, and builds the name, identifier, scheme, icon and server address from it. No other file knows about variants.
- Each identifier needs its own push setup (Firebase app per identifier; the Apple push key works for all three), listed in the Phase 0 checklist.
- The About screen shows `WayTara DV1.4.2 (build 57)` and the channel, and a long-press copies it for bug reports. Sentry reports carry the same label.
- **Promotion path:** merge to `main` -> automatic `DV` build and update -> a person tags `tv` -> `TV` build to testers (TestFlight / Play internal) -> after sign-off a person tags `v` -> store build, then a staged rollout (10% -> 50% -> 100%).
- Every key name, short code and abbreviation used in the project is explained in `GLOSSARY.md`, which is updated whenever a new one is introduced (a rule in `CLAUDE.md`).

---

## 8. Phased roadmap

Sizes are relative effort for one person working with Claude: S under 3 days, M about a week, L about two weeks. Dates are decided after Phase 0.

| Phase | Name | What is delivered | Size |
|---|---|---|---|
| **0** | Decisions and accounts | Section 10 questions answered; Apple Developer, Google Play, Firebase, Expo accounts; app name, bundle id, icon; Supabase staging choice; this plan approved | S |
| **1** | Skeleton | Expo project, strict TS, lint, tests, CI, theme tokens + dark mode, Expo Router with the tab shell and auth gate, typed preferences, Sentry, first EAS development build installed on a real phone | M |
| **2** | Auth | Sign in, OTP, forgot / reset, biometric unlock, session in SecureStore, role gate, deep links for invite and reset (**B-02, B-03 on the web side**) | M |
| **3** | Data core | EntityStore, TelemetryStore (ported), RealtimeHub, MMKV cache, query layer, generated Supabase types, outbox; everything tested; a hidden "Diagnostics" screen showing channels, cache and rev counters | L |
| **4** | Overview + Monitoring | Site picker, energy flow (animated), today's numbers, status pill, alerts bell, live values, charts with ranges, Go Live; the weather sky (simple version) | L |
| **5** | Push notifications | Tables + sender (B-04), permission flow, channels, preferences, deep-link taps, sign-out cleanup, test on both platforms | M |
| **6** | Support + Devices | Ticket list / thread / new / files / rating, realtime thread; device list, detail, settings log | L |
| **7** | The rest | Performance, Reports (download / share PDF), Billing (view; paying stays on the web until D-07 is decided), Maintenance, Weather, Sites, EV sessions, Settings screens | L |
| **8** | Hardening | Performance pass on a mid-range Android, offline and bad-network drills, accessibility, localisation hooks, error and empty states, security review, load test of the realtime hub | M |
| **9** | Beta and launch | TestFlight + Play internal, fixes from real users, store listings and screenshots, privacy forms, review submission, staged rollout | M |

**Order logic:** data core before screens (every screen then gets live data for free), push before the long tail of screens (it is the feature customers feel most), billing payment last (money flow needs the most care).

---

## 9. Backend / web-side tasks the app needs (done in the website repo, with care)

| Id | Task | Needed by |
|---|---|---|
| B-01 | Staging path for tests (Supabase branch or demo accounts + seed) | Phase 3 |
| B-02 | API routes accept `Authorization: Bearer <jwt>` besides the cookie (`/api/reports`, `/api/hub`, `/api/cadence`, maintenance, EV) | Phase 2 and 7 |
| B-03 | Universal-link / app-link association files on the website domain (`apple-app-site-association`, `assetlinks.json`) | Phase 2 |
| B-04 | `device_push_tokens`, `push_outbox`, new preference keys, the sender and its cron hook; RLS tests in the existing database test suite | Phase 5 |
| B-05 | Minimum-app-version row + public read policy | Phase 8 |
| B-06 | Account deletion endpoint (store rule) | Phase 9 |

Each one follows the website repo's own rules (migration + test + CI proof via a draft PR, apply live only with approval, timesheet-style commit).

---

## 10. Open decisions (need the owner's answer in Phase 0)

1. ~~App name and identifiers~~ **Decided 2026-11-25:** the app is called **WayTara** (changeable later) and the identifier is **`ems.waytaraenergy.app`** (cannot be changed after the first store release). If that address is also meant as a website address for app links, say so: the link files (B-03) need a real domain.
2. **Accounts and cost:** Apple Developer Program (about USD 99 / year; no Mac needed because EAS builds in the cloud), Google Play (one-time USD 25), Firebase project (free), Expo (free tier is enough to start; paid tier for more builds). Who owns the accounts: the company.
3. **Who can sign in for DV01:** customers only (recommended), or also staff in a read-only mode?
4. **Billing in the app:** show invoices only, or also pay in the app? Store rules treat in-app payment for physical goods / energy services differently from digital goods; the safe route is to open the website's Cashfree page in the in-app browser. (Today the website runs on Cashfree sandbox keys: see the saved note.)
5. **Weather sky:** simple gradient + moving layers first, shader version later, or skip it on the phone?
6. **Languages:** English only for DV01, with the text kept in one file so Tamil / Hindi can be added later?
7. **Minimum OS:** Android 8+ and iOS 15+ (suggested).
8. **A real test phone each** (one Android, one iPhone) for the push and biometric tests: simulators cannot receive real push on iOS.

---

## 11. Risks and how we handle them

| Risk | Handling |
|---|---|
| Store review rejection (privacy, login demo, payments) | Phase 0 reads the rules; demo account for reviewers; payments via the website |
| Realtime drops on mobile networks | Hub with backoff + heartbeat re-read on foreground (already proven on the web) |
| Battery and data use from live channels | Channels only while the screen is open and the app is in the foreground; push for the rest |
| Supabase is in Seoul (the website learned this the hard way: slow sequential calls) | Few, batched calls per screen; RPCs that return a whole screen's data; cache first |
| iOS push cannot be tested on a simulator | A real iPhone from Phase 5 |
| Web and app drift apart | `SHARED_WITH_WEB.md` lists every copied piece; database types regenerated from the same project; the app reads the same RLS-protected tables |
| One person doing everything | Small phases, each ending in a build on a real phone; Claude does the heavy typing, the owner decides and tests |
| Secrets leaking in the app | Anon key only; everything privileged goes through the website's server routes |

---

## 12. Decision log

| Id | Date | Decision |
|---|---|---|
| D-01 | 2026-11-25 | React Native + Expo + TypeScript, EAS cloud builds (Windows PC, no Mac). |
| D-02 | 2026-11-25 | App code base lives outside the website repo, own git repo; shared logic is copied and listed. |
| D-03 | 2026-11-25 | One framework-free store + one ref-counted realtime hub; TanStack Query for requests. |
| D-04 | 2026-11-25 | Push through Expo push service, driven by the same cron jobs as the e-mails, with an outbox for idempotency. |
| D-05 | 2026-11-25 | Weather sky on the phone: simple version first (decision open for the shader). |
| D-06 | 2026-11-25 | DV01 is customers only. |
| D-07 | 2026-11-25 | App display name "WayTara" (changeable); identifier `ems.waytaraenergy.app` (fixed after first release). |
| D-08 | 2026-11-25 | Versions: DV (development), TV (test), V (live) plus the line number, e.g. DV1.4.2 -> TV1.4.2 -> V1.4.2; phone version is always plain 1.4.2; three variants installable side by side (`.dv`, `.tv`, none). |
| D-09 | 2026-11-25 | Permissions are asked only when the feature is used, with a pre-screen, and can be turned on later from a Permissions screen (section 6A). |
| D-10 | 2026-11-25 | Own git repo `waytara-app` under the Waytara-Energy organisation on GitHub (private). `GLOSSARY.md` explains every key name and abbreviation. |
