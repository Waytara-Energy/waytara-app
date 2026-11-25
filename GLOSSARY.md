# Glossary: key names and their full forms

Every short name, code or abbreviation used in this project is explained here. **Add a row the moment a new one appears** (code, plan, tickets, commit messages). Keep each explanation to one plain line.

## Versions and stages

| Name | Full form | Meaning |
|---|---|---|
| **DV01** | WayTara App **D**evelopment **01** | This whole project: the first mobile-app development effort (the name of the folder and of the chat). Not a version number |
| **DV** (as in DV1.4.2) | **D**e**v**elopment build | A build for the developer's own phones. Changes daily. Talks to staging / demo data only |
| **TV** (as in TV1.4.2) | **T**est build | A build for the team and chosen testers, installed through TestFlight / Play internal testing |
| **V** (as in V1.4.2) | Live **V**ersion | The build customers get from the App Store / Google Play |
| **1** in DV1 / TV1 / V1 | Line number | The generation of the app. A big redesign starts line 2 |
| **4.2** in V1.4.2 | Feature number . fix number | Inside a line: 4th set of features, 2nd fix |
| **build number** | Build number | Counter the stores need, goes up on every build, never reused (Android `versionCode`, iOS build) |
| **variant** | App variant | Which of DV / TV / V an installed app is (`APP_VARIANT` = `dv`, `tv`, `v`) |

## Identifiers and names

| Name | Full form / meaning |
|---|---|
| **WayTara** | The display name of the app on the phone (can change later in `app.config.ts`) |
| **ems.waytaraenergy.app** | The app identifier of the live app: Android package name and iOS bundle id. **Cannot change after the first store release** |
| **ems.waytaraenergy.app.dv / .tv** | Identifiers of the development and test variants, so all three can be installed side by side |
| **EMS** | Energy Management System (the part of WayTara that watches and controls a site's solar, battery and grid) |
| **waytara://, waytara-dv://, waytara-tv://** | Link schemes: addresses that open the app (a tapped push notification opens `waytara://device/<id>`) |
| **bundle id** | iOS name for the app identifier |
| **package name** | Android name for the app identifier |

## Tools and services

| Name | Full form / meaning |
|---|---|
| **Expo** | The toolkit on top of React Native that gives navigation, notifications, builds, updates |
| **React Native** | Facebook's framework that makes real Android and iOS apps from TypeScript |
| **EAS** | Expo Application Services: the cloud that builds (EAS Build), submits (EAS Submit) and updates (EAS Update) the app |
| **OTA** | Over-the-air update: a JavaScript fix delivered without a store review (EAS Update) |
| **Expo Router** | File-based screen navigation (screens are files in `app/`) |
| **TanStack Query** | Library that fetches, caches, retries and de-duplicates server requests |
| **MMKV** | Very fast local key-value storage on the phone (our "shared preferences" and small caches) |
| **SecureStore** | Encrypted storage in the phone's keychain / keystore (login tokens) |
| **FlashList** | Fast list component for long lists |
| **NativeWind** | Tailwind CSS style classes for React Native |
| **Reanimated** | Animation library that runs on the UI thread (smooth) |
| **Skia** | Drawing engine (for heavy charts or shader effects, if needed later) |
| **Sentry** | Crash and performance reporting from real phones |
| **Maestro** | Tool that runs end-to-end flows on a real phone or emulator |
| **FCM** | Firebase Cloud Messaging: Google's push delivery to Android |
| **APNs** | Apple Push Notification service: Apple's push delivery to iPhones |
| **Expo push** | Expo's service that sends one push request to FCM or APNs for us |
| **TestFlight** | Apple's way to give testers a pre-release iOS build |
| **Play internal testing** | Google Play's way to give testers a pre-release Android build |
| **CI** | Continuous integration: GitHub Actions run type-check, lint and tests on every push |

## Data and backend (shared with the website)

| Name | Full form / meaning |
|---|---|
| **Supabase** | The database, login and realtime service used by both the website and the app (project id `yxenvzcfypfqzbpfyuiz`, region Seoul) |
| **RLS** | Row Level Security: database rules that let a person see only their own rows |
| **anon key** | The public Supabase key that is safe inside the app (RLS protects the data). The service-role key must never be in the app |
| **JWT** | JSON Web Token: the signed login proof sent with each request |
| **Realtime channel** | A live connection the server uses to push changes (one per device, shared by all screens) |
| **RealtimeHub** | Our class that opens, shares, counts and re-opens those channels |
| **EntityStore** | Our single in-memory store of sites, devices, tickets, alerts (one copy of each) |
| **TelemetryStore** | Our single store of readings: today's buckets, live values, device status |
| **bucket** | A 15-minute (or 1 h / 1 day) slice of readings with sums, min, max, last |
| **tick** | One live message the database sends per agent upload |
| **heartbeat** | The device unit's check-in every minute; the server turns it into the online / offline verdict |
| **agent** | The program on the gateway unit that reads the inverter and uploads to the server |
| **outbox** | A table (or queue) of things waiting to be sent, so nothing is sent twice (`push_outbox`) |
| **SWR** | Stale-while-revalidate: show the saved value at once, then replace it with fresh data |
| **IST** | Indian Standard Time (UTC+05:30), used for "today" |
| **DPDP** | India's Digital Personal Data Protection Act 2023 |
| **EPC / CPMS** | Engineering-Procurement-Construction (solar installation route) / Charge Point Management System (EV chargers) |

## Plan and project codes

| Name | Meaning |
|---|---|
| **B-01 ... B-06** | Backend / web-side tasks the app needs (PLAN section 9) |
| **D-01 ...** | Decision log entries (PLAN section 12) |
| **Phase 0 ... 9** | Roadmap phases (PLAN section 8) |
| **PLAN / GLOSSARY / SHARED_WITH_WEB** | The planning, name-list and copied-from-web-list files in this folder |

## Preferences and storage keys (fill in as they are created)

| Key | Meaning |
|---|---|
| (none yet) | Every preference key gets a row here: name, type, default, who reads it |

## Notification channels (Android) and kinds (fill in as they are created)

| Name | Meaning |
|---|---|
| `critical` | Critical alerts (offline, serious fault): sound, shown on lock screen |
| `support` | Support ticket replies |
| `maintenance` | Maintenance updates |
| `general` | Everything else |
