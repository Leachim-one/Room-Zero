# Room Zero Android App (Expo React Native): Engineering Plan

Branch: `feat/android-mobile-app`  
Platform Scope: **Android only** (no iOS / Apple Developer steps)  
Architecture Rule: Single source of truth in Node (`server/`) + MongoDB (`MONGODB_URI`). Zero direct phone-to-MongoDB connections and zero breaking changes to the web app (`client/`).

---

## 1. Requirements Traceability Matrix (`M1` to `M10`)

| ID | Requirement | Target Phase(s) | Implementation Task | Automated Test | Live Phone Check (Phase 8) |
| --- | --- | --- | --- | --- | --- |
| **M1** | Android app synced with web data both ways | Phase 1, 5 | Mobile REST client + `GET /api/v1/sync/changes` + `Idempotency-Key` offline write queue | Sync simulation tests (web -> mobile, mobile -> web, conflict resolution, offline retry) | Checks #1, #2, #3 |
| **M2** | React Native (Expo, TypeScript); Node + MongoDB backend | Phase 2, 3 | Scaffold `mobile/` on Expo SDK 58 (TS) + `shared/` pure package | Jest + RNTL suite, TypeScript `tsc --noEmit`, shared parser/sanitizer tests | Check #1 |
| **M3** | Keep screen on during workouts, cardio, and active timers | Phase 4 | `expo-keep-awake` wrapper activated on workout/cardio/timer mount and released on pause/leave/end + active pill indicator | Mocked hook unit tests verifying acquire/release lifecycle | Check #4 |
| **M4** | Cardio map: live GPS route, distance, pace, duration even when locked | Phase 4 | `@maplibre/maplibre-react-native` (`11.5.2`) + OpenFreeMap vector tiles + `shared/cardio/liveRouteCore.js` | GPS distance/pace/noise/pause/crash-recovery unit tests | Check #5 |
| **M5** | Background GPS tracking during workouts with locked screen | Phase 4 | `expo-location` + `expo-task-manager` Android Foreground Service (`FOREGROUND_SERVICE_LOCATION`) + persistent local point log & batch upload | Background task handler + crash recovery tests | Check #5 |
| **M6** | Reminders and Telegram messages arrive even when app is closed / locked | Phase 1 | Keep all 7 Node schedulers server-side (`Africa/Porto-Novo`), always-on hosting plan + Telegram unchanged | Scheduler schedule simulation + `/telegram` & quiet-hours tests | Checks #6, #8 |
| **M7** | Native pop-up push notifications from Room Zero itself + local backup alarms | Phase 1, 4 | `/api/v1/devices` registry, Expo Push / FCM delivery, per-type channel toggles, dedupe vs Telegram, mask-mode privacy, `expo-notifications` channels & backup alarms | Device registry, push dedupe, Treasury mask privacy, notification schedule tests | Checks #6, #7, #8, #9 |
| **M8** | Mobile app in `mobile/` beside `client/` and `server/` | Phase 2 | Create `mobile/` and `shared/` in same repo | Workspace build & web regression checks | Check #1 |
| **M9** | Easy file-based APK install + OTA updates without Play Store | Phase 7 | `eas.json` (`development`, `preview` APK, `production`), `docs/install-on-phone.md`, `eas update` OTA setup | Clean EAS config validation + no-secret bundle scan | Check #1 |
| **M10** | Keep every existing feature and look and feel natively | Phase 2, 3, 4 | Warm Stone / Warm Graphite theme tokens, prioritized P1 to P4 screen port with living parity table | RNTL screen render smoke tests + copy dash lint | Checks #1 to #9 |

---

## 2. Verified Libraries, Versions & Android Configuration

Verified against npm registry and official Expo / MapLibre documentation on 2026-12-08:

- **Expo SDK:** `expo` `58.1.1` (React Native TypeScript template, `expo-router` `58.0.34`, Development Build workflow via `expo-dev-client`, required because Expo Go cannot run native MapLibre, background location foreground services, or Android push credentials).
- **Maps (Keyless OpenStreetMap Stack):** `@maplibre/maplibre-react-native` `11.5.2` (v11+ `Map` / `Camera` API + Expo config plugin) pointing to **OpenFreeMap** vector tiles (`https://tiles.openfreemap.org/styles/liberty`) with visible *"© OpenStreetMap contributors, © OpenMapTiles"* attribution. Avoids `tile.openstreetmap.org` direct mobile tile scraping per OSMF tile usage policy, and requires zero API key or billing account.
- **Background Location & Keep-Awake:** `expo-location`, `expo-task-manager`, `expo-keep-awake` with Android permissions declared in `app.config.ts`:
  `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `WAKE_LOCK`.
- **Notifications & Push:** `expo-notifications` + Android notification channels (`Training`, `Calendar`, `Prayer`, `Reminders`, `Motivation`) + EAS Push / Firebase Cloud Messaging (FCM v1) credentials. Note Android exact-alarm rules (`SCHEDULE_EXACT_ALARM` / user settings prompt when needed) for time-critical backup local alarms.
- **Auth & Biometrics:** `expo-secure-store` (encrypted hardware-backed token storage) + `expo-local-authentication` (biometric gate enabled by default for Treasury).
- **Data & Offline Queue:** `@tanstack/react-query` + `@react-native-async-storage/async-storage` (or SQLite for dense GPS buffers), paired with `Idempotency-Key` headers on writes.
- **Build & OTA:** `eas-cli` (`28.2.0`) cloud builds (`preview` profile outputs a downloadable `.apk`) + `expo-updates` for JS-only over-the-air updates.

---

## 3. Phased Delivery Plan

### Phase 0: Recon and Safety Net (Complete)
- Clean `.gitignore`, create branch `feat/android-mobile-app`, export dated MongoDB snapshot, record 138-collection row counts and browser/API audit in `docs/mobile-recon.md`, save this plan to `docs/mobile-plan.md`, and ask the single hosting question.

### Phase 1: Backend Readiness (Additive Only)
1. **Always-On Hosting Documentation & Hardening:** Document plain-language always-on options (e.g., Render Starter / always-on paid instance vs free tier 15m sleep caveat, Railway/Fly.io alternatives) so 24/7 schedulers never sleep; verify `/api/v1/health`, safe request logging (no finance/PII leaks), Helmet, rate limits, Zod validation, `Africa/Porto-Novo` clock helpers.
2. **Mobile Token Auth (Alongside Web Cookies):** Add `UserSession` / rotating refresh token model (hashed token family, device label, expiry, revoked flag), short-lived HS256 access tokens (e.g., 15m), `POST /api/v1/auth/mobile/login` (or `clientType: 'mobile'` option on `/auth/login`), `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout-device`, and `POST /api/v1/auth/logout-all`. Preserve existing 7-day web cookies untouched.
3. **Device Registry & Push Notification Engine:**
   - Add `DeviceRegistration` model + routes: `POST /api/v1/devices`, `GET /api/v1/devices`, `DELETE /api/v1/devices/:id`. Auto-mark stale Expo/FCM tokens invalid (`DeviceNotRegistered`) on push errors.
   - Add `server/src/services/pushNotification.service.js` supporting Expo Push API, per-message-type channel config (`telegram | push | both`) stored on `CsNotificationSetting` (defaults: `both` for training, calendar, prayer, birthdays; `telegram` for motivation and chess), central delivery dedupe table so one event triggers at most one push per device, Treasury Mask Mode redaction (no money figures in push title/body when masked), typography sanitizer, and deep-link route payloads (`/bodyweight/workout`, `/languages`, `/calendar`, `/treasury`).
4. **Sync & Idempotency Contract:**
   - Ensure `updatedAt` and soft-delete (`deletedAt`) support on key mobile-synced models (workouts, cardio runs, day logs, calendar events/reminders, treasury transactions/goals/budgets, CS progress, language progress, motivation/why anchors) with reversible, backed-up migration.
   - Add shared `Idempotency-Key` middleware for create endpoints so offline retries never duplicate entries.
   - Add `GET /api/v1/sync/changes?since=<ISO>` returning paginated created, updated, and soft-deleted IDs per collection (including decrypted Treasury DTOs matching web).
   - Write typed OpenAPI contract to `docs/api-contract.yaml`.

### Phase 2: Scaffold `shared/` and `mobile/`
1. Extract pure modules into `shared/` (`treasury/parser.js`, `treasury/taxonomy.js`, `treasury/money.js`, `text/typographySanitizer.js`, `cardio/liveRouteCore.js`, `time/clock.js`, `theme/tokens.js`) and wire `client/` and `server/` to import from `shared/` cleanly; verify web build + existing tests pass 100%.
2. Confirm final Android package ID (e.g., `com.roomzero.app`) with user before initializing `mobile/`.
3. Scaffold `mobile/` with Expo SDK 58 + TypeScript + Expo Router, structured into `screens/`, `components/`, `api/`, `hooks/`, `state/`, `theme/`, `native/`, `utils/`, `tests/`. Configure env profiles (`development`, `preview`, `production`) reading `EXPO_PUBLIC_API_URL` (zero hard-coded production URLs or secrets). Verify zero em/en dashes or `" - "` copy rule.

### Phase 3: Port Screens in Priority Order (Living Parity Table)
- **P1:** Login (+ biometric unlock), Dashboard (Today's Why, Crucible Index, Daily Checklist, Treasury tile), Notifications & Settings (channels, quiet hours, Telegram status, test push button), Body Forge (today's workout, sets/reps logging, active progress, Cardio GPS map screen).
- **P2:** Treasury (Smart Quick Log with live preview chip, Spending Log with search/filters, Budgets & Family Goals, Insight & Investments; protected by biometric gate ON by default).
- **P3:** Languages (French, English, Igbo Studio audio & SRS), CS Track (stages, lessons, Focus Timer, Mentor streaming chat), Chess Lab (7d/5d habit tracking, puzzles, games/leaks/profile), Calendar (events, birthdays, prayer & Rosary of the day, smart search).
- **P4:** Reading Library, Cognitive Drills, Ventures, Scent Guide.
- Maintain a Screen | Web Features | Mobile Status | Verified parity table throughout.

### Phase 4: Native Android Capabilities
1. Keep-Awake (`M3`) during workouts, cardio, and active CS timers + optional user toggle and active badge.
2. Keyless MapLibre + OpenFreeMap Cardio Map (`M4`, `M5`) with two-step permission UX (foreground first, then background "Allow all the time" with plain explanation), foreground service ongoing notification (`"Room Zero is tracking your run"`), GPS de-noising (`maxAccuracyMeters`, speed clamp, pause gaps), local point persistence for crash recovery, and batched server upload with offline retry.
3. Push Notifications (`M6`, `M7`) with Android notification channels, foreground in-app toast/banner, `Done` and `Snooze 1h` notification actions, and local backup notifications (`expo-notifications`) synced from server schedule for calendar events, prayer, bedtime, and training times.
4. In-app Aggressive-Android Reliability Guide detecting OEM brand (Samsung, Xiaomi/Redmi, Tecno/Infinix/Itel, Oppo/Realme, Vivo, Pixel/Generic) with links to battery exemption / autostart settings and honest explanation that reminders originate on the server.

### Phase 5: Two-Way Sync & Offline Queue
- Foreground/focus/pull-to-refresh + push-triggered `invalidateQueries` / `/sync/changes` delta sync.
- Persistent offline write queue for quick logs, workout sets, `/done`, and journal entries with exponential backoff, `"pending sync"` badge, `Idempotency-Key` deduplication, server-wins field conflict notification banner, `Africa/Porto-Novo` local date keys everywhere, and soft-delete propagation.

### Phase 6: Automated Verification Gate
- Backend API contract, token rotation/revocation, device registry, push dedupe, Treasury mask privacy, boot env-fail tests.
- Shared package tests executed from both web and mobile.
- Mobile Jest + React Native Testing Library tests (API client, offline queue/retry, GPS math/crash recovery, timezone date keys, notification scheduling + quiet hours, screen render smoke checks).
- Full web regression check (`npm run build:client`, `npm run lint:typography`, server & client tests), DB row-count parity check vs Phase 0 baseline, and bundle secret scan confirming no `TELEGRAM_BOT_TOKEN`, `MONGODB_URI`, or `JWT_SECRET` in web or mobile bundles.

### Phase 7: Cloud Build, Install Guide & OTA Updates
- Configure `mobile/eas.json` (`development`, `preview` APK, `production`) and `expo-updates` for JS OTA shipping.
- Walk the user command-by-command through Expo account creation, `eas login`, EAS project linking, Firebase FCM push credential upload, and triggering the preview APK build.
- Write `docs/install-on-phone.md` (QR/download steps, Android unknown-sources & Play Protect prompts, first-run permissions, when native rebuild vs `eas update` OTA is required, versioning, and rollback).

### Phase 8: Live Verification on User's Real Android Phone
- Step through all 9 real-device checks interactively (sync both ways, airplane-mode offline queue, keep-awake, 10-minute pocket cardio walk, closed-app push + Telegram delivery, deep-link taps, 1-hour idle battery test, mask-mode lock-screen privacy) and track every item in a live M1 to M10 evidence table.
