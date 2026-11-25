# How to start the separate chat

1. In the Claude desktop app, start a **new Code session** with this folder as the working directory: `D:\Manoj-Waytara\waytara-app-dv01`.
2. Name the chat **WayTara App Development DV01**.
3. When it asks, allow it to also read `D:\Manoj-Waytara\Projects` (the website) so it can look at the telemetry store and the pages.
4. Paste the message below as the first message.

---

You are starting WayTara App Development DV01, the Android and iOS customer app for WayTara Energy. Read `CLAUDE.md` and `PLAN.md` in this folder first, and the memory notes you already have about the WayTara project.

Today: begin Phase 0 and Phase 1 of the plan.
1. Walk me through the open Phase 0 questions (PLAN section 10; the name WayTara, the identifier ems.waytaraenergy.app and the DV / TV / V version labels are already decided) one short group at a time, recommend an answer for each, and record my answers in the decision log.
2. Then create the Expo project here (TypeScript strict, Expo Router, pnpm), with lint, tests, theme tokens from the website (light and dark), the tab shell with empty screens, and typed preferences.
3. Set up the three variants (DV, TV, V) in `app.config.ts` and `eas.json`, the notification and biometric permission flow with the Permissions screen, and `GLOSSARY.md` rows for everything new.
4. Make a first EAS development build (DV) I can install on my Android phone (I have no Mac; iOS builds go through EAS cloud once the Apple account exists).
5. Stop after that and tell me exactly what I need to do (accounts, keys, phone setup) and what you verified.

Plain words, one recommendation per decision, and tell me what you did not verify.
