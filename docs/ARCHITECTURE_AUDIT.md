# Room Zero (White Room) — Phase 0 Architecture Audit

> **Status:** Read-Only Audit Complete (zero code changes made in Phase 0)  
> **App Name:** Room Zero (`room-zero` v1.0.0, UI v2.4.0 — Adaptive Crucible)  
> **Base Branch / Commit Audited:** `design/redesign` @ `7d9ec1d`  
> **Audit Branch:** `feat/phase-0-audit`  
> **Audit Date:** 2026-11-29 (Africa/Porto-Novo / WAT)

---

## 1. Executive Summary & Stack Map

Room Zero is a MERN monorepo (`client/` + `server/`) with shared root test/Playwright tooling.

| Layer | Technology / Details | Key Files |
| :--- | :--- | :--- |
| **Frontend Framework** | React `18.3.1`, ES Modules | `client/package.json`, `client/src/main.jsx` |
| **Build Tool** | Vite `5.4.14` + `@vitejs/plugin-react` `4.3.4`; dev/preview `:5174`, proxies `/api` -> `http://localhost:5000` | `client/vite.config.js` |
| **Router** | `react-router-dom` `6.29.0`; only `/dev/design-system` and `/dev/preview/:slug` use `React.lazy`, all main pages are eagerly imported | `client/src/App.jsx` |
| **State & HTTP** | React Context API (`AuthContext`, `PreferencesContext`, `NowContext` synced via `GET /api/v1/time`, `ToastContext`, `FeatureTogglesContext` with `localStorage` `rz_feature_toggles_v1:<userId>` + `BroadcastChannel('rz_feature_toggles_sync')`); Axios `1.7.9` (`withCredentials: true`, baseURL `VITE_API_URL \|\| http://localhost:5000/api/v1`) | `client/src/context/*`, `client/src/api/axios.js` |
| **Styling & Design System** | Tailwind CSS `3.4.17` (`darkMode: 'class'`), Warm Studio Utility v2 CSS custom properties (`#F7F5F0` stone light / `#121110` graphite dark, accent `#C2410C` / `#F26B21`), `@fontsource-variable/*` (Plus Jakarta Sans, Inter, JetBrains Mono), `lucide-react` `0.475.0`, WCAG 2.2 AA (`>= 44px` touch targets) UI primitives | `client/tailwind.config.js`, `client/src/index.css`, `client/src/components/ui/index.jsx` |
| **Backend** | Node.js `v24.15.0` ESM, Express `4.21.2`, `zod` `3.24.2`, `helmet` `8.0.0`, `cors` `2.8.5`, `express-rate-limit` `7.5.0`, `cookie-parser`, `morgan`, `multer` `2.5.0` | `server/package.json`, `server/src/app.js`, `server/src/server.js`, `server/src/routes/index.js` |
| **Database & ORM** | MongoDB Atlas (`MONGODB_URI`) + Mongoose `8.10.1` (87 model files in `server/src/models/`). **No SQL/migration tool exists**; ad-hoc migration scripts live in `server/src/scripts/` and JSON backups in `server/backups/` | `server/src/config/db.js`, `server/src/models/*`, `server/src/scripts/*` |
| **Auth** | HS256 JWT (`jsonwebtoken` `9.0.2`, 7d expiry, `JWT_SECRET` >= 32 chars) in `httpOnly` cookie `token` (`sameSite: 'none'`, `secure: true` in prod; `lax` in dev) + `Bearer` header fallback; `bcryptjs` `3.0.2` (12 salt rounds). No 2FA or refresh tokens yet | `server/src/middleware/auth.middleware.js`, `server/src/services/auth.service.js`, `server/src/controllers/auth.controller.js` |
| **Hosting & Runtime** | Local Windows workstation via PM2 single-instance fork (`instances: 1` for Telegram polling); `DEPLOYMENT.md` documents Render/Docker + Vercel/Netlify + MongoDB Atlas | `ecosystem.config.cjs`, `DEPLOYMENT.md` |
| **PWA & Offline** | `manifest.webmanifest` + static-shell & Web Push SW (`white-room-shell-v3`), caches `/`, `/icons/*`, `/assets/*`, `/manifest.webmanifest`, never `/api/*` or `/uploads/*` | `client/public/manifest.webmanifest`, `client/public/sw.js` |
| **AI & Speech** | `aiGateway.service.js` (multi-key Groq failover, OpenRouter/Cerebras optional), `groqService.js`, `geminiVision.service.js`, `tts.service.js` (Browser Neural / Groq Orpheus / Kokoro / Piper), `voiceAudioService.js` | `server/src/services/aiGateway.service.js`, `server/src/services/tts.service.js`, `client/src/services/voiceAudioService.js` |
| **Testing** | Node native `node --test` (`client/test/*.test.js` — 10 files; `server/test/*.test.js` — 102 files) + Playwright `1.65.0` (`tests/e2e/*.spec.js` — 93 files) | `package.json`, `playwright.config.js` |

### Baseline Test Results (Observed in Phase 0)
- **Client Unit Tests (`npm run test:client`):** 34 tests across 10 suites — **29 passed, 5 pre-existing failures**:
  1. `client/test/eradicateStickFigures.test.js` (2 failures): expects legacy `globalVideoManager` and `ExerciseVideoStage` instead of current `Exercise2DStage`.
  2. `client/test/exerciseRegistry.test.js` (1 failure): `TypeError: Cannot read properties of undefined (reading 'video')`.
  3. `client/test/featureRegistry.test.js` (1 failure): expects 4 parent groups `['drills', 'languages', 'bodyweight', 'chess']`, while `featureRegistry.js` already contains `'cs.opportunities'`.
  4. `client/test/noRenderDateGuardrail.test.js` (1 failure): `ENOENT` opening deleted `client/src/pages/WritingPage.jsx` (merged into `LanguagesPage.jsx` in Phase P4).
- **Server Unit/Integration Tests (`$env:TELEGRAM_DRY_RUN='true'; npm run test:server`):**
  - Default `npm run test:server` (`node --test`) **hung** at `server/test/t3ExerciseBankIntegrity.test.js` because that file calls `connectDB()` in `before()` without `mongoose.disconnect()` in an `after()` hook.
  - Re-run with `node --test --test-force-exit test/*.test.js` (`TELEGRAM_DRY_RUN='true'`): **627 tests across 121 suites — 614 passed, 13 pre-existing failures**:
    - `test\chessAnalysis.test.js` (1 failure)
    - `test\exerciseAnimations.test.js` (3 failures: expects 36 exercises instead of 69; `handstand_shoulder_taps` arm length; `scapular_pushup` ROM)
    - `test\frenchWritingAndDictation.test.js` (1 failure)
    - `test\languagesR6.test.js` (1 failure)
    - `test\quotaAdaptation.test.js` (1 failure)
    - `test\r1ExertionAndSkip.test.js` (1 failure)
    - `test\telegramCoachingEngine.test.js` (1 failure: `T9` date expectation vs `2026-11-28`)
    - `test\timeEndpoint.test.js` (1 failure: expects `'Africa/Lagos'`, env has `'Africa/Porto-Novo'`)
    - `test\workoutVoicePlayer.test.js` (1 failure)
    - `test\writingGrading.test.js` (2 failures)
- **Playwright E2E (`npm run test:e2e`):** 93 specs in `tests/e2e/`; **not run** in Phase 0 (requires running Vite `:5174` and Express `:5000` servers).

### Environment Configuration Audit (Keys Present vs Missing — No Secret Values)
- **Set in `server/.env`:** `PORT`, `NODE_ENV`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, `GROQ_API_KEY`, `GROQ_MODEL`, `DEFAULT_TZ`, `TELEGRAM_SCHEDULER_ENABLED`, `TELEGRAM_DRY_RUN`, `UNLOCK_ALL`, `AUTO_SEED`, `TELEGRAM_BOT_TOKEN`.
- **Not currently set in `server/.env` (needed by upcoming phases):**
  - Phase 2/10 Web Push: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
  - Phase 4 Treasury & Webhook: `TREASURY_ENCRYPTION_KEY`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_CHAT_ID`
  - Phase 6/8 Gemini Speech/AI: `GEMINI_API_KEY`
  - Phase 7 Cardio Routing (optional): `ORS_API_KEY`

---

## 2. Subsystem Architecture Maps

### 2.1 Notifications Creation & Delivery
- **Models (`server/src/models/`):**
  - `CsNotificationSetting.js`: per-user `timezone`, `channels` (`inApp`, `webPush.subscriptions[]`, `email`, `telegram` with `chatId`, `sourceToggles`, `ringMode`, `encouragement`, `bodyForgeSchedule`, `whatsapp`), `schedule` (`quietHoursStart`, `quietHoursEnd`, `dailyCap`, `mutedUntil`, `perTypeToggles`), `coaching` (`doneFlags`, `snoozes`, `pausedUntil`), `routine`.
  - `CsNotificationLog.js`: in-app notification inbox & delivery audit (`userId`, `localDate`, `triggerType` enum `['daily_lockin', 'not_started_nudge', 'switch_to_build', 'standby_revisit', 'test']`, `title`, `body`, `readAt`, `channelsAttempted[]`).
  - `CsNudge.js`: scheduled/actionable nudges (`nudgeType`, `status`, `snoozedUntil`, `title`, `messageText`, `ctaAction`, `readAt`).
  - `TelegramDelivery.js` (idempotency via `{ userId, idempotencyKey }`), `TelegramRingAlert.js`, `TelegramEncouragementLog.js`, `TelegramBotState.js`, `CalendarReminder.js`.
- **Services & Delivery Pipelines:**
  - `server/src/services/csNotifications.service.js`: `dispatchThroughProviders()` fans out across `inApp`, `webPush` (`web-push` VAPID), `email` (`nodemailer`), `telegram`, `whatsapp`, enforcing `isWithinQuietHours()`.
  - `server/src/services/csProactiveNudges.service.js`: generates CS nudges, queries `CsNudge`/`CsNotificationLog`, exposes `getWebPushCapabilityReport()`.
  - `server/src/services/telegramComposer.service.js`: `sendModuleTelegramNotification()` enforces `TELEGRAM_SOURCES` (`body_forge`, `calendar`, `chess_lab`, `cs_track`, `languages`, `prayer`, `north_star`, `encouragement`), `isFeatureEnabledForUser()`, per-source `sourceToggles`, `mutedUntil`, quiet hours (`23:00–06:00`), and `dailyCap`.
  - `server/src/services/telegramBot.service.js`: long-polling loop (`TELEGRAM_MODE=polling`) and webhook handler (`POST /api/v1/telegram/webhook` verified by `X-Telegram-Bot-Api-Secret-Token`, user resolved via `resolveAuthorizedUserByChatId`), plus command/NLP handlers (`/today`, `/status`, `/done`, `/chess`, `/pb`, `/birthday`, etc.).
  - **Boot Schedulers (`server/src/server.js`):** Starts 5 intervals when `NODE_ENV !== 'test'`: `startTelegramRingScheduler()`, `startTelegramBotPoller()`, `startCalendarReminderScheduler()`, `startTelegramCoachingScheduler()` (if `TELEGRAM_SCHEDULER_ENABLED`), with `startProactiveNudgeScheduler()` and `startBodyForgeTelegramScheduler()` also imported for shutdown cleanup.
- **Client Notification Surface:**
  - `client/src/layouts/RootLayout.jsx` (`GET /api/v1/cs-mentor/nudges` + `csAppBadge.js` `navigator.setAppBadge`).
  - `client/src/pages/CSPage.jsx` & `client/src/components/cs/CsPreferencesSheet.jsx` (inbox actions, `POST /api/v1/cs-mentor/notifications/subscribe` Web Push subscription).
  - `client/src/components/settings/TelegramHubCard.jsx` (`/api/v1/telegram/*`).
  - `client/public/sw.js` (`push` & `notificationclick` listeners).
- **Wellbeing Source (for Phase 2 Rest-Aware):** `server/src/models/WellbeingLog.js` stores per-day `mood` (1–5), `energy` (1–5), `sleepHours` (0–24), `stress` (1–5), `safetyEscalation`, `sessionAdjustment`.

### 2.2 Navbar, Routes & Feature Switches
- **Registries:**
  - `client/src/config/featureRegistry.js` & `server/src/config/featureRegistry.js`:
    - `CORE_NAV_ENTRIES`: `dashboard` (`order: 1`, `/`), `cs` (`order: 2`, `/cs`), `calendar` (`order: 7`, `/calendar`).
    - `FEATURE_REGISTRY`: toggleable parent modules (`drills` order 3, `languages` order 4, `bodyweight` order 5, `chess` order 6, `cs.opportunities` `navEntry: null`) and sub-features (`languages.igbo`, `languages.french`, `languages.write`, `languages.english`, `bodyweight.cardio`, `bodyweight.fuel`, `bodyweight.wellbeing`, `chess.puzzles`, `chess.learn`, `chess.style`).
    - `NON_TOGGLEABLE_IDS`: `['dashboard', 'calendar', 'cs', 'cs.mentor', 'settings', 'logout']`.
- **Rendering & Guards:**
  - **Desktop Navbar:** `client/src/components/AppHeader.jsx` renders `getVisibleNavItems(effectiveDisabledFeatureIds)` sorted by `order` in a single unclipped row (`hidden md:flex`) plus ThemeToggle, Settings (`/settings`), and Logout.
  - **Mobile Bottom Bar:** `client/src/layouts/RootLayout.jsx` uses an adaptive 5-slot layout (`<= 5` items direct, or top 4 from `MOBILE_PRIMARY_PRIORITY` + `"More"` `BottomSheet` containing overflow modules + Settings).
  - **Settings UI:** `client/src/pages/SettingsPage.jsx` renders `<ModulesFeaturesCard />` (`client/src/components/ModulesFeaturesCard.jsx`) with live navigation preview and parent/child switches.
  - **Route Guards:** `client/src/components/FeatureRouteGuard.jsx` redirects SPA transitions to `/` with a toast (`<Label> is turned off. Turn it on in Settings`) or renders `FeatureDisabledScreen` on direct deep-link. Server enforces `server/src/middleware/requireFeature.middleware.js` (`403 feature_disabled`) via `UserFeaturePreference.js`.
  - **Dashboard Launcher:** `client/src/config/miniApps.js` drives the `Crucible Mini-App Launcher` grid in `DashboardPage.jsx`.

### 2.3 Calendar Events, Observances & Search
- **Client:** `client/src/pages/CalendarPage.jsx` (1,285 lines) + `client/src/components/calendar/CalendarRemindersPanel.jsx`.
  - Views: `month` (Mon-first grid), `week`, `year` (52-week heatmap), module filter pills, Day Detail Drawer, Event/Observances modals.
  - **Search Bar:** `calendar-cs-search-input` (`CalendarPage.jsx:641-691`) currently calls `GET /api/v1/cs-mentor/ledger/search?q=...` and only matches CS Day Ledger topics/projects.
- **Server Feeds:**
  1. **Activity & Streaks:** `GET /api/v1/progress/calendar` & `/progress/summary` (`server/src/services/progressEvents.service.js`, `ProgressEvent.js` modules: `['cs', 'chess', 'languages', 'igbo', 'writing', 'drills', 'bodyweight', 'cardio']`).
  2. **Scheduled Events & Observances:** `GET /api/v1/calendar/events` (`server/src/services/calendar.service.js`, `CalendarEvent.js`, `CalendarReminder.js`, `CalendarSubscription.js`).
  3. **Liturgical & Public Holidays:** `server/src/services/calendarObservances.service.js` already implements:
     - Pure Gregorian Easter computus (`computeEasterSunday(year)`), Ash Wednesday (`-46d`), Palm Sunday (`-7d`), Holy Thursday (`-3d`), Good Friday (`-2d`), Divine Mercy (`+7d`), Ascension (`+39d`), Pentecost (`+49d`), Trinity, Corpus Christi, Advent, Christ the King, Christmas. *(Note: Easter Monday `+1d` is not yet included.)*
     - Islamic festivals via `Intl.DateTimeFormat('en-u-ca-islamic-civil')` with tabular Hijri fallback (`gregorianToTabularHijri`), labelled `"Astronomical estimate ±1 day by moon sighting"`.
     - 5 hardcoded Nigerian public holidays (`getNigerianPublicHolidaysForYear`: Jan 1, May 1, Jun 12, Oct 1, Dec 26 — currently static in JS, not an editable data file, and `nigerianPublicHolidays` defaults to `false` in `CalendarSubscription`).
  4. **CS Day Ledger & Money Logs:** `GET /api/v1/cs-mentor/ledger/day/:date` displays `CsMoneyLogEntry` rows in the Day Detail Drawer (`CalendarPage.jsx:1028-1040`).

### 2.4 Where the Calculator Lives
- **Finding:** There is **NO standalone Calculator page or top-level navbar item** in Room Zero.
- The only Calculator component in the application is **`Daily Fuel & Macro Calculator`** (`client/src/components/nutrition/MacroCalculatorCard.jsx`), rendered inside `client/src/components/nutrition/NutritionFuelTab.jsx` at route **`/bodyweight/fuel`** (Body Forge -> Me -> Fuel & Macros tab, gated by `bodyweight.fuel`).
- Adjacent numeric/financial surfaces:
  - **Cognitive Drills (Mental Maths):** `client/src/pages/DrillPage.jsx` (`/drills`, nav `order: 3`).
  - **CS Rate Card & Money Log:** `client/src/components/cs/CsOpportunitiesView.jsx` (`activeTab === 'pricing'`) and `CsMoneyLogEntry.js` inside `/cs` (`order: 2`).

### 2.5 Where the Body Forge Cardio Page Lives
- **Route & Entry:** `/bodyweight/cardio` tab inside `client/src/pages/BodyweightPage.jsx` (`viewMode === 'cardio'`, gated by `bodyweight.cardio`).
- **Client Components (`client/src/components/cardio/`):**
  - `CardioShell.jsx` (2,546 lines): geolocation lock, route mode (`loop | out-and-back | custom | free`), route generation, saved routes, tabs (`roadwork | history`).
  - `CardioLiveScreen.jsx` (1,209 lines): live tracking, `watchPosition`, wall-clock epoch timers, splits, auto-pause, Wake Lock, simulator replay, voice cues.
  - `CardioVectorMap.jsx` (lazy-loaded `maplibre-gl` `6.18.0`; `leaflet` `1.9.4` & `react-leaflet` `4.2.1` are also installed in `client/package.json`).
  - `CardioHistoryAndBests.jsx`, `CardioSummaryModal.jsx`, `CardioMapSkeleton.jsx`.
  - Utilities: `client/src/utils/cardioTrackingUtils.js` (haversine, `filterGpsFix`, `computeDistanceToPolyline`, checkpoints) and `client/src/utils/cardioKmMarkers.js`.
- **Server:**
  - `server/src/routes/cardio.routes.js` (`/api/v1/cardio/*`, `requireAuth` + `requireFeature('bodyweight.cardio')` + `cardioLimiter`).
  - `server/src/controllers/cardio.controller.js`, `server/src/services/cardioRoute.service.js` (4-tier OSRM -> Valhalla -> BRouter -> ORS fallback chain + TTL cache + circuit breaker), `server/src/services/cardioRun.service.js`.
  - Models: `CardioRoute.js` and `CardioRun.js` (**important:** user reference field is `user`, not `userId`).
  - Existing boundary documentation: `docs/native-wrapper-boundary.md`.

### 2.6 How Languages (Igbo) Is Structured
- **Client:** `client/src/pages/LanguagesPage.jsx` (2,161 lines) hosts Igbo (`subTrack === 'ig'`), French (`'fr'`), and English (`'en'`).
  - Igbo UI has 4 sub-modes (`shadowing | drills | bank | srs`), 7 curated levels, sub-dot/tone diacritics toolbar (`ị, ọ, ụ, ṅ, á, à, é, è, í, ì, ó, ò, ú, ù`), `MediaRecorder` audio capture, self-rating (`1–5`), and `Verified` vs `Unverified — Verify with Native Speaker` badges.
- **Server:**
  - `server/src/routes/languages.routes.js` (`/api/v1/languages/igbo/*`, guarded by `languages` and `languages.igbo`).
  - `server/src/controllers/languages.controller.js` and `server/src/services/igbo.service.js` (`stripIgboTones`, `normalizeIgbo`, `computeSM2`, `recordShadowingAttempt`, Listen & Pick / Typed / Phrase Builder drills).
  - Models: `IgboItem.js` (`igbo`, `english`, `level` 1–7, `type`, `notes`, `audioUrl`, `verified`, `source: 'seed'|'user'|'ai'`, `userId`), `IgboProgress.js`, `MissedWord.js`.
  - Seed: `server/src/seeds/seedIgbo.js` currently has **89** items (auto-seeded on boot if `IgboItem` count is 0).
  - Existing design notes: `docs/igbo-improvement-plan.md`.

---

## 3. Extension Points for Phases 1–10

All new functionality will live in isolated module folders (`client/src/modules/<name>/`, `server/src/modules/<name>/`) and attach only at narrow, additive extension points:

1. **Migrations & Pre-Migration Backup (All DB Phases):** Create `server/src/modules/migrations/` (reversible `up`/`down` runners + JSON snapshot backup script + migration ledger collection `ModuleMigration`), since Mongoose has no built-in migration CLI.
2. **Module Registry & Flags (Phase 1):** Add `client/src/modules/navigation/moduleRegistry.js` and `server/src/modules/navigation/moduleRegistry.js` + `ModulePreference` model so `UserFeaturePreference` defaults and existing `server/test/featureToggles.test.js` remain untouched. Add lazy routes in `App.jsx`, merge registry entries in `AppHeader.jsx` and `RootLayout.jsx`, and append a new section in `SettingsPage.jsx`.
3. **Motivation Engine (Phase 2):** Create `server/src/modules/motivation/` (`why_anchors`, `motivation_messages`, `motivation_settings` collections + selector/quiet-hours/lockscreen-safe/rest-aware service) plugging into `CsNotificationLog` / `dispatchThroughProviders()` (in-app + VAPID web push) and `sendModuleTelegramNotification()` (`source: 'motivation'`), plus `Today's why` widget slot in `DashboardPage.jsx`.
4. **Conquest & Meta AI Ads (Phase 3):** Create `server/src/modules/conquest/` + `client/src/modules/conquest/`. Read-only CS Track summary links to `/cs`; emit `Tracks` calendar items via `/api/v1/calendar/events` (or calendar aggregator); pipe paid jobs to Treasury (or queue in `PendingTreasuryTransfer` if Treasury is off).
5. **Treasury & Telegram Finance (Phase 4):** Create `server/src/modules/treasury/` + `client/src/modules/treasury/` with AES-256-GCM field-level encryption for amounts/notes (`TREASURY_ENCRYPTION_KEY`), rate-limited write routes, zero financial amounts/notes in `morgan`/console logs, and additive command/NLP hook in `telegramBot.service.js`.
6. **Calendar Search & Daily Spending (Phase 5):** Create `server/src/modules/calendar/` (unified search endpoint, editable Nigerian public holiday JSON, Easter Monday, nightly `DailySpendingReport` aggregator) and plug into `CalendarPage.jsx` search bar + month badge + Day Detail Drawer section.
7. **Igbo Studio Enhancements (Phase 6):** Create `server/src/modules/igboStudio/` + `client/src/modules/igboStudio/` (300+ curated pack items, batch AI generation tagged `needs_native_review`, `VoiceProvider` with server Gemini speech + cached/pre-recorded fallback, non-repeating 10,000+ sentence generator bank, Web Audio $F_0$ pitch contour comparison + honest transcription/tone note). Wire into `LanguagesPage.jsx` Igbo tab without touching French or English.
8. **Body Forge Live Route (Phase 7):** Create `client/src/modules/liveRoute/` + `server/src/modules/liveRoute/` (`LiveRouteSession` path collection referencing `CardioRun`). Open via an additive `"Live Route"` button inside `CardioShell.jsx` while keeping existing Cardio UI intact.
9. **Library (Phase 8):** Create `server/src/modules/library/` + `client/src/modules/library/` (private user-scoped EPUB/PDF/TXT upload, `epub.js` + `pdf.js` reader, TOC chapter detection, server-side AI post-chapter quiz/lesson/exercises/moral with guardrails) + Dashboard current-book widget.
10. **Scent Lab (Phase 9):** Create `server/src/modules/scentLab/` + `client/src/modules/scentLab/` (catalog seed NGN 3,500–35,000, tiered recommender, shelf/wishlist/ratings, `could sell this` -> Perfume E-commerce track link, one-tap Treasury log).
11. **Speed & Security Pass (Phase 10):** Route-level `React.lazy` splits, Workbox/custom SW offline cache + IndexedDB write queue, `helmet` CSP/HSTS, optional 2FA, cross-user isolation tests, backup/restore verification.

---

## 4. Fragile Spots & Risks

1. **Pre-Existing Test Failures & Hanging Runner:** Client suite has 5 pre-existing failures and server suite has 13 pre-existing failures, plus `t3ExerciseBankIntegrity.test.js` hangs `node --test` unless `--test-force-exit` is passed. Do NOT alter old tests; isolate new phase tests in `server/test/modules/` and `client/test/modules/`.
2. **`featureToggles.test.js` Strict Empty Default Assertion:** `P3-01` asserts `GET /api/v1/settings/features` returns `disabledFeatureIds: []` for a fresh user. Storing Phase 1's disabled placeholders in `UserFeaturePreference` would break `P3-01`; use a separate `ModulePreference` store for new modules.
3. **`tests/e2e/p3_feature_toggles.spec.js` Hardcodes 7 Desktop Nav Links:** Asserts `metrics.linkCount === 7` and exact `['nav-dashboard', 'nav-cs', 'nav-drills', 'nav-languages', 'nav-bodyweight', 'nav-chess', 'nav-calendar']`. Enabling Library by default in Phase 1 would increase the default visible nav count from 7 to 8.
4. **Desktop Header Width Pressure (`AppHeader.jsx`):** Rendering 10–11 horizontal nav links at `768px–1280px` risks wrapping or clipping (`tests/e2e/p3_feature_toggles.spec.js` asserts `distinctTops === 1` and zero overflow at `1280px`). Compact labels/responsive grouping will be needed when multiple new modules are enabled.
5. **No SQL / Schema Migration Framework:** Mongoose collections must use additive schemas + custom reversible `up`/`down` Node migration scripts + pre-migration JSON backup snapshots.
6. **Hardcoded `/cs` Web Push Deep-Links:** `csNotifications.service.js:300` and `client/public/sw.js:148` assume push notifications target `/cs`; Phase 2 must support dynamic `payload.url` without breaking CS push tests.
7. **Telegram Polling vs Webhook & Test Safety:** Local dev runs `TELEGRAM_MODE=polling` (single process only). Any test touching Telegram MUST use `TELEGRAM_DRY_RUN='true'` or mock `fetchImpl`.
8. **Existing `CsMoneyLogEntry` vs Phase 4 Treasury:** `CsMoneyLogEntry` is unencrypted and tightly coupled to CS Mentor's Naira Ledger and `CalendarPage` drawer. Keep it untouched; store encrypted Treasury records in separate Phase 4 collections.
9. **Monolithic Page Components:** `BodyweightPage.jsx` (3,682 lines), `CardioShell.jsx` (2,546 lines), `LanguagesPage.jsx` (2,161 lines), `CalendarPage.jsx` (1,285 lines), and `telegramBot.service.js` (1,657 lines) have complex hook ordering and E2E selectors — inject only tiny wrapper calls/slots.
10. **Bundle Size vs Phase 10 Budget (~170 KB gzipped):** `App.jsx` eagerly imports `ChessPage` (`stockfish.js`, `chess.js`), `BodyweightPage` (`maplibre-gl`), etc. Full lazy-loading in Phase 1 & Phase 10 will be essential.
11. **Timezone Naming Drift (`Africa/Lagos` vs `Africa/Porto-Novo`):** Both are UTC+1 (WAT), but `timeEndpoint.test.js` expects `Africa/Lagos` while `.env` uses `Africa/Porto-Novo`. Parameterize timezone from user/config in all new code.
12. **`CardioRun` / `CardioRoute` User Field:** Uses `user` instead of `userId` — keep consistent when linking Phase 7 paths and writing Phase 10 isolation checks.
13. **Missing Env Secrets:** `VAPID_*`, `GEMINI_API_KEY`, `TREASURY_ENCRYPTION_KEY`, `TELEGRAM_WEBHOOK_SECRET`, and `ORS_API_KEY` are currently unset; server features relying on them must degrade honestly with clear setup/status feedback.

---

## 5. Existing Files Expected to Be Touched (Across Phases 1–10)

| File Path | Minimal Extension Point | Phase(s) |
| :--- | :--- | :--- |
| `client/src/App.jsx` | Add `React.lazy` routes for new modules + `ModuleRouteGuard`; lazy-load existing routes in P10 | 1, 3, 4, 8, 9, 10 |
| `client/src/components/AppHeader.jsx` | Consume unified module registry for desktop nav items (preserving existing test IDs & look) | 1 |
| `client/src/layouts/RootLayout.jsx` | Consume unified module registry for mobile nav + overflow sheet; badge/notification hook | 1, 2 |
| `client/src/pages/SettingsPage.jsx` | Render new Modules section, Motivation admin/settings link, Treasury export/delete | 1, 2, 4, 8 |
| `client/src/components/ModulesFeaturesCard.jsx` | Keep existing switches unchanged or compose alongside new Modules card | 1 |
| `client/src/pages/DashboardPage.jsx` | Additive widget slots (`Today's why`, `Next step`, quick-add Treasury, current book) | 2, 3, 4, 8 |
| `client/src/pages/CalendarPage.jsx` | Unified search hook, `Tracks` category, spending badge layer & Day Drawer section | 3, 5 |
| `client/src/pages/LanguagesPage.jsx` | Wire enhanced Igbo Studio panels/controls inside `subTrack === 'ig'` | 6 |
| `client/src/components/cardio/CardioShell.jsx` | Add `"Live Route"` mode button launching the new Live Route overlay/view | 7 |
| `client/src/components/nutrition/NutritionFuelTab.jsx` | Optional shortcut link to Treasury beside `MacroCalculatorCard` (if desired) | 1 / 4 |
| `client/public/sw.js` | Honor `payload.url` on push click; Workbox/offline shell + sync queue in P10 | 2, 10 |
| `client/vite.config.js` | Code-splitting/chunking & PWA/compression build config | 10 |
| `client/package.json` | Add `epubjs`, `pdfjs-dist` (P8), Workbox/idb if needed (P10) | 7, 8, 10 |
| `server/src/routes/index.js` | Mount new `/api/v1/modules/*` routers (`motivation`, `conquest`, `treasury`, etc.) | 1–9 |
| `server/src/server.js` | Start/stop new background schedulers cleanly (gated by module flags & `NODE_ENV !== 'test'`) | 2, 4, 5, 6 |
| `server/src/config/env.js` | Optional Zod fields for `VAPID_*`, `TREASURY_ENCRYPTION_KEY`, `GEMINI_API_KEY`, etc. | 2, 4, 6, 10 |
| `server/src/services/csNotifications.service.js` | Support dynamic push `url`/lock-screen-safe payload from Motivation Engine without altering CS behavior | 2 |
| `server/src/services/telegramComposer.service.js` | Register new `TELEGRAM_SOURCES` entries (`motivation`, `treasury`) | 2, 4 |
| `server/src/services/telegramBot.service.js` | Delegate Treasury expense/alert messages & motivation callbacks to new module handlers | 2, 4 |
| `server/src/app.js` | CSP/security headers, compression/cache headers, webhook raw/secret route limits | 4, 10 |
| `server/src/config/modules.js` | Register new module models for account export/reset completeness | 3–9 |
| `server/src/controllers/account.controller.js` | Include new module data in account export / delete-my-data | 4, 10 |
| `server/package.json` | Any needed server deps (e.g., PDF/EPUB parsing, audit/CI scripts) | 8, 10 |
| `server/.env.example` | Document new optional env var names (never secrets) | 2, 4, 6 |

---

## 6. Three Questions to Confirm Before Phase 1

1. **Treasury Placement Beside Calculator:** Because Room Zero has no standalone Calculator nav item (only `Daily Fuel & Macro Calculator` inside `/bodyweight/fuel`), where should **Treasury** sit in the top-level navbar — right after `Body Forge` (nearest to the Macro Calculator tab), right after `Drills` (Mental Maths), or right after `Conquest`, plus an optional shortcut button inside `/bodyweight/fuel`?
2. **Library Default State in Phase 1 vs Phase 8:** Phase 1 item 3 says *"Register these new modules as disabled placeholders: Conquest ... Treasury ... Igbo Studio ... Library ... Scent Lab"*, while item 4 says *"Library must be switchable on and off (default on)"* (and existing E2E `p3_feature_toggles.spec.js` asserts 7 default nav items). Should Library start **OFF** as a placeholder in Phase 1 and flip to **default ON** when implemented in Phase 8, or start **ON** immediately in Phase 1?
3. **Existing `languages.igbo` ("Igbo Studio"):** `languages.igbo` already exists and is **ON** inside `Languages` (`/languages`). Should we keep it active inside Languages in Phase 1 (linking the new registry entry to it without breaking `/languages`) and build the Phase 6 upgrades inside it?
