# Room Zero Android App: Phase 0 Recon and Safety Net

Generated: 2026-12-08  
Branch: `feat/android-mobile-app`  
Base Commit: `dec900ae7d94f52a5bacae289b99a65e002e1b12`

---

## 1. Backup & Safety Net

1. **Git State Before Branching:** Restored stray typo in `.gitignore` (`git checkout -- .gitignore`) so the working tree was clean before creating branch `feat/android-mobile-app`.
2. **Dated MongoDB Snapshot Export:** Exported all 137 non-sensitive collections (plus metadata-only record for `users` to avoid dumping password hashes) into the gitignored directory:
   `server/backups/pre-migration-2026-12-08T11-35-45-032Z-2026-12-08_mobile_phase0/`
3. **Database Baseline Summary:**
   - Database: `test` (MongoDB Atlas via Mongoose `8.10.1`)
   - Total collections: **138** (137 data collections + `users`)

<details>
<summary>Complete Baseline Row Counts (All 138 Collections)</summary>

| Collection | Baseline Rows | Indexes |
| --- | ---: | ---: |
| `accounts` | 138 | 3 |
| `advice_log` | 11 | 4 |
| `attempts` | 703 | 6 |
| `bodyforgephotos` | 25 | 4 |
| `bodyforgeprofiles` | 309 | 2 |
| `bodyweightprograms` | 473 | 4 |
| `bodyweightstates` | 303 | 4 |
| `budgets` | 0 | 3 |
| `calendarevents` | 17 | 5 |
| `calendarreminders` | 1,453 | 6 |
| `calendarsubscriptions` | 230 | 2 |
| `cardio_live_paths` | 0 | 3 |
| `cardioroutes` | 3 | 2 |
| `cardioruns` | 15 | 2 |
| `categories` | 548 | 3 |
| `chessgames` | 81 | 3 |
| `chessprofiles` | 265 | 2 |
| `chesspuzzleattempts` | 108 | 7 |
| `chesspuzzles` | 39 | 4 |
| `csactivetimers` | 10 | 2 |
| `csbuildreviews` | 0 | 4 |
| `csconceptmasteries` | 88 | 2 |
| `cscurriculumaudits` | 0 | 3 |
| `cscurriculumoverrides` | 0 | 2 |
| `cscurriculumsuggestions` | 0 | 5 |
| `csdailyschedules` | 1 | 4 |
| `csdayledgers` | 110 | 4 |
| `csdecisionjournals` | 47 | 4 |
| `csdirectionplans` | 2 | 4 |
| `csentrepreneurideas` | 0 | 3 |
| `csexchangeratecaches` | 1 | 2 |
| `csfailedtestlogs` | 24 | 2 |
| `csfocusedtrackprogresses` | 1 | 2 |
| `csfounderbooks` | 17 | 4 |
| `csfriendnotes` | 13 | 3 |
| `csleadsourcecaches` | 6 | 4 |
| `csledgersummaries` | 0 | 3 |
| `cslessoncaches` | 26 | 2 |
| `csmentalmodelentries` | 4 | 3 |
| `csmentormemories` | 3 | 4 |
| `csmentormessages` | 1,074 | 4 |
| `csmentorprofiles` | 255 | 2 |
| `csmentorthreads` | 201 | 4 |
| `csmindsetsnapshots` | 4 | 3 |
| `csmoneylogentries` | 2 | 7 |
| `csnotificationlogs` | 50 | 4 |
| `csnotificationsettings` | 8 | 2 |
| `csnudges` | 642 | 3 |
| `csopportunities` | 1 | 5 |
| `csopportunityleads` | 3 | 5 |
| `csopportunityprofiles` | 12 | 2 |
| `csplanversions` | 284 | 4 |
| `csportfolioreviews` | 26 | 3 |
| `csquestionfingerprints` | 220 | 3 |
| `csquests` | 5 | 6 |
| `csrevisiontasks` | 72 | 2 |
| `csrichprojects` | 1 | 4 |
| `cssiteauditcaches` | 0 | 4 |
| `csstagedefinitions` | 45 | 4 |
| `csstageprogresses` | 10,170 | 4 |
| `csstagetestattempts` | 44 | 3 |
| `csstudysessions` | 73 | 6 |
| `cstoolauditlogs` | 146 | 4 |
| `cstopicbreakdowns` | 7 | 3 |
| `cswealthladders` | 1 | 2 |
| `curriculumlevels` | 38 | 4 |
| `daily_log` | 0 | 5 |
| `dailynutritionlogs` | 49 | 4 |
| `daylogs` | 1,195 | 5 |
| `dictionarywords` | 2,050 | 7 |
| `englishwords` | 27 | 7 |
| `exercises` | 69 | 10 |
| `frenchsentences` | 19 | 4 |
| `goals` | 219 | 3 |
| `igbo_shadow_history` | 0 | 7 |
| `igbo_shadow_sentences` | 78 | 8 |
| `igbo_studio_vocab` | 329 | 7 |
| `igboconversations` | 1 | 4 |
| `igboitems` | 96 | 6 |
| `igboprogresses` | 2 | 7 |
| `instructormessages` | 60 | 4 |
| `meta_ads_jobs` | 0 | 3 |
| `meta_ads_leads` | 0 | 4 |
| `meta_ads_price_menu` | 3 | 2 |
| `meta_ads_templates` | 21 | 4 |
| `missedwords` | 52 | 6 |
| `module_migrations` | 10 | 2 |
| `module_preferences` | 56 | 2 |
| `motivation_deliveries` | 82 | 6 |
| `motivation_log` | 14 | 12 |
| `motivation_messages` | 4,240 | 9 |
| `motivation_settings` | 100 | 2 |
| `motivation_vault` | 2 | 2 |
| `personallifeentries` | 2 | 6 |
| `personalrecords` | 42 | 5 |
| `progresses` | 153 | 6 |
| `progressevents` | 370 | 9 |
| `progressionevents` | 21 | 5 |
| `progressionstates` | 407 | 2 |
| `reading_books` | 4 | 5 |
| `reading_chapter_studies` | 0 | 4 |
| `reading_settings` | 16 | 2 |
| `scent_catalog` | 52 | 10 |
| `telegrambotstates` | 1 | 2 |
| `telegramdeliveries` | 502 | 4 |
| `telegramencouragementlogs` | 0 | 4 |
| `telegramringalerts` | 5 | 5 |
| `test_mig010_1796242974732_*` (4 collections) | 18 total | 9 |
| `test_mig010_1796243160334_*` (4 collections) | 18 total | 9 |
| `track_calendar_events` | 102 | 4 |
| `track_checkpoints` | 33 | 5 |
| `track_steps` | 153 | 6 |
| `tracks` | 9 | 4 |
| `trackstates` | 3,446 | 3 |
| `transactions` | 20 | 8 |
| `treasury_chat_state` | 57 | 2 |
| `treasury_income_queue` | 0 | 4 |
| `treasury_parser_rules` | 6 | 3 |
| `treasury_pending_entries` | 0 | 3 |
| `treasury_telegram_reveals` | 13 | 6 |
| `user_scent_combos` | 0 | 3 |
| `user_scent_preferences` | 0 | 2 |
| `user_scent_shelf` | 0 | 5 |
| `userfeaturepreferences` | 21 | 2 |
| `users` | 715 | 2 |
| `venture_chapters` | 0 | 3 |
| `wellbeinglogs` | 20 | 4 |
| `why_anchors` | 594 | 4 |
| `wisdom_entries` | 36 | 4 |
| `words` | 90 | 7 |
| `workoutsessions` | 30 | 6 |
| `writingprompts` | 21 | 5 |

</details>

---

## 2. Repository & Runtime Map

- **Workspace Layout:** Monorepo (`package.json` with `"type": "module"`) containing `client/` (web SPA) and `server/` (Node API). New `shared/` and `mobile/` directories will sit beside `client/` and `server/`.
- **Runtime & Tooling:** Node.js `v24.15.0`, npm `11.17.0`.
- **Frontend (`client/`):** React `18.3.1`, Vite `5.4.14`, React Router `6.29.0`, Axios `1.7.9`, Tailwind CSS `3.4.17`, Leaflet `1.9.4` + MapLibre GL `6.18.0`, `chess.js` + `react-chessboard` + `stockfish.js`, `epubjs` + `pdfjs-dist`. Theme tokens defined in `client/src/index.css` (`Warm Stone` light theme and `Warm Graphite` dark theme).
- **Backend (`server/`):** Express `4.21.2`, Mongoose `8.10.1`, Zod `3.24.2`, Helmet `8.0.0`, CORS `2.8.5`, Compression `1.8.2`, Cookie Parser `1.4.7`, `express-mongo-sanitize`, `express-rate-limit`, `jsonwebtoken` `9.0.2`, `bcryptjs`, `multer` `2.5.0`, `sharp` `0.35.6`, `nodemailer` `10.6.0`, `web-push` `4.0.0`, `groq-sdk` `1.6.0`, `chess.js`.
- **Database Connection:** MongoDB Atlas (`MONGODB_URI`, connected via `server/src/config/db.js`).
- **Env Files:** `client/.env.example` and `server/.env.example` define required env keys; `.env` files are git-ignored. `server/src/config/env.js` validates env via Zod and exits on boot if required secrets (`MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, `GROQ_API_KEY`, `GROQ_MODEL`) are missing.
- **API Versioning & Routing (`server/src/routes/index.js`):** Mounted at `/api/v1/*` (plus `/api/progress` alias and `/api/v1/health`). 30+ domain route modules covering `auth`, `curriculum`, `day`, `state`, `drills`, `instructors`, `writing`, `stats`, `account`, `languages`, `bodyweight`, `chess`, `cardio`, `progress`, `cs-mentor`, `telegram`, `settings`, `calendar`, `tts`, `modules`, `motivation`, `conquest`, `treasury`, `calendar-search`, `cardio-live`, `igbo-studio`, `reading`, `scent-guide`.
- **Auth Method:**
  - Web uses `httpOnly` cookie `token` (`withCredentials: true`, HS256 JWT valid for 7 days).
  - `server/src/middleware/auth.middleware.js` already accepts `Authorization: Bearer <token>` as fallback, and `/auth/login` and `/auth/register` already return `{ user, token }`.
  - **Gap for Mobile (to add in Phase 1):** Short-lived access tokens + rotating refresh tokens stored cleanly per device with revocation, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout-all`, and client OS Secure Store (`expo-secure-store`) plus biometric lock (on by default for Treasury).
- **CORS & Proxy:** `server/src/app.js` allows `CLIENT_URL` plus Vercel preview regex; `client/vercel.json` proxies `/api/*` and `/uploads/*` to `https://room-zero-fx3a.onrender.com`. Native mobile HTTP requests omit browser `Origin` headers (allowed cleanly by `!origin` in CORS).
- **Streaming & Realtime:** SSE streaming is used ONLY on `POST /api/v1/cs-mentor/chat/stream` (`csMentor.controller.js`). No WebSockets or Socket.IO are used anywhere.
- **File Uploads (`multer`):**
  - CS build reviews (`server/src/middleware/csBuildUpload.middleware.js`, disk storage)
  - Body Forge progress photos (`server/src/middleware/privatePhotoUpload.middleware.js`, memory storage + EXIF stripping)
  - Reading library EPUB/PDF uploads (`server/src/modules/reading/`)
  - Igbo native audio uploads (`server/src/modules/igbo-studio/`)
- **Live Hosting Verification (Phase 0 Probe):**
  - Probed `https://room-zero-fx3a.onrender.com/api/v1/health` during recon: returned `200 OK`, `status: "operational"`, `database: "connected"`, `timezone: "Africa/Porto-Novo"`, proving the backend is already reachable online over HTTPS via Render + MongoDB Atlas and frontend on `https://room-zero-five.vercel.app`.
  - **Important Caveat:** On Render's free web service tier, instances sleep after 15 minutes of inactivity, which pauses the Node process's `setInterval` reminder and Telegram polling schedulers. Phase 1 documents always-on hosting options and requirements so M6/M7 remain reliable 24/7.

---

## 3. Web Pages, Features & API Readiness Matrix

| Feature / Page | API Ready | Key Endpoints | Browser-Only Code Found | Mobile Priority |
| --- | --- | --- | --- | --- |
| **Auth (Login / Register / Logout)** | Partial (needs refresh tokens) | `/auth/login`, `/auth/register`, `/auth/me`, `/auth/logout` | Cookie reliance (`withCredentials`), `localStorage` clear on logout | **P1** |
| **Dashboard, Today's Why, Crucible Index, Treasury Tile** | Yes | `/state`, `/state/crucible-index`, `/progress/summary`, `/day/checklist`, `/day/close`, `/instructors/latest`, `/motivation/*`, `/treasury/overview` | Minimal (`ToastContext`, theme class) | **P1** |
| **Body Forge (Workouts, Program, Progression, Wellbeing, Nutrition)** | Yes | `/bodyweight/*` (`program/current`, `session/submit`, `exercises`, `wellbeing/today`, `profile`) | `localStorage` (`bf_rpe_mode`, `bf_voice_enabled`), browser `speechSynthesis`/Audio + Wake Lock | **P1** |
| **Cardio Live Map & GPS Tracker** | Yes | `/cardio-live/*`, `/cardio/*` | Leaflet DOM map (`LiveRouteModePanel.jsx`), `navigator.geolocation`, Web Wake Lock (`browserAdapters.js`) | **P1** |
| **Notifications & Telegram Settings** | Partial (needs mobile push & device registry) | `/settings`, `/notifications/*`, `/telegram/*`, `/modules/flags`, `/features/*` | `localStorage` preference caches, Browser Web Push VAPID SW registration (`SettingsPage.jsx`), WebAudio ring/beep | **P1** |
| **Treasury (Quick Log, Ledger, Budgets, Goals, Insight, Investments)** | Yes (AES-256-GCM at rest on server) | `/treasury/*` (`overview`, `parse`, `transactions`, `budgets`, `goals`, `review-entries`, `taxonomy`, `telegram/chat`) | CSV/JSON Blob download (`TelegramPrivacyTab.jsx`), URLSearchParams filter sync (`LedgerCaptureTab.jsx`) | **P2** |
| **CS Track (Stages, Lessons, Mentor SSE, Build Gate, Timer)** | Yes | `/curriculum/current`, `/cs-mentor/*`, `/progress` | `localStorage` timer (`r0_cs_active_timer_v1`), WebAudio chime (`csTimerAlarm.js`), Browser `Notification` / Worker (`useCsFocusTimer.js`), SSE reader, JS sandbox (`csSandboxRunner.js`) | **P3** |
| **Languages (French, English) & Igbo Studio** | Yes | `/languages/*`, `/igbo-studio/*`, `/writing/*`, `/tts/*` | `speechSynthesis`, MediaRecorder / WebAudio (`voiceAudioService.js`, `igboSpeechService.js`), `localStorage` caches | **P3** |
| **Chess Lab (Play, Puzzles, Learn, 7d/5d Habit)** | Yes (client engine runs local WASM/JS) | `/chess/profile`, `/chess/games`, `/chess/game`, `/chess/leaks`, `/chess/settings`, `/chess/*` | `stockfish.js` Web Worker + DOM drag board (`react-chessboard`), `localStorage` board themes | **P3** |
| **Calendar (Events, Birthdays, Prayer & Rosary, Observances, Smart Search)** | Yes | `/calendar/*`, `/calendar-search/*`, `/progress/summary`, `/cs-mentor/ledger/summaries` | `localFirstCache` (IndexedDB), modal DOM controls | **P3** |
| **Reading Library (Shelf, EPUB/PDF Reader, Study AI)** | Yes | `/reading/*` | `epubjs` & `pdfjs-dist` DOM renderers | **P4** |
| **Cognitive Drills & Mental Maths** | Yes | `/drills/*`, `/state` | Minor `localStorage` prefs | **P4** |
| **Ventures (Conquest)** | Yes | `/conquest/*` | CSV Blob export | **P4** |
| **Scent Guide** | Yes | `/scent-guide/*` | Pure API + modal UI | **P4** |
| **Dev Tools (`PoseEditorPage`, `AnimationQAPage`, `DesignShowcase`)** | Web-only | Dev-only / static | Web canvas/Three.js — intentionally excluded from mobile | **Skip** |

---

## 4. Existing Notification, Telegram & Server Scheduler Audit

All core reminders, Telegram delivery, quiet hours, dedupe, and done-state detection **already live on the Node server** and start on boot in `server/src/server.js` (lines 148 to 161, guarded by `env.NODE_ENV !== 'test'`):

1. `startTelegramCoachingScheduler()` (`server/src/services/telegramCoachingScheduler.service.js`, every 60s): Morning battle plan, night reflection, daily training, language check, prayer and Rosary reminders, CS revision, North Star benchmark, streak-at-risk alerts, quiet hours enforcement, done-state suppression, and delivery deduplication via `TelegramDelivery`.
2. `startCalendarReminderScheduler()` (`server/src/services/calendar.service.js`, every 60s): Upcoming calendar events, birthdays, and multi-lead reminders.
3. `startMotivationScheduler()` (`server/src/modules/motivation/motivationScheduler.service.js`): Scheduled Today's Why / motivation dispatches with hourly caps.
4. `startTreasuryScheduler()` (`server/src/modules/treasury/treasuryScheduler.service.js`): Nightly Treasury summary, missed-expense check-in, and startup `runStartupTreasuryRevealSweep()`.
5. `startTelegramRingScheduler()` (`server/src/services/telegramRing.service.js`): Interactive snooze/repeat ring alert escalation.
6. `startTelegramBotPoller()` (`server/src/services/telegramBot.service.js`): Polls Telegram Bot API (when `TELEGRAM_MODE=polling`; webhook mode via `/api/v1/telegram/webhook` when `TELEGRAM_MODE=webhook`) and routes `/finance`, `/done`, `/cal`, `/pause`, `/resume`, etc.
7. `startProactiveNudgeScheduler()` (`server/src/services/csProactiveNudges.service.js`): Proactive CS Track nudges.

**Browser-only timer/alert code found:**
- `client/src/utils/csTimerAlarm.js` + `client/src/hooks/useCsFocusTimer.js` run a local WebAudio chime + browser `Notification` API / Web Worker tick while a CS Focus Timer tab is open, plus `r0_cs_active_timer_v1` in `localStorage`. On mobile, this must be paired with server-side timer completion/push and local backup notifications (`expo-notifications`).
- `client/src/pages/SettingsPage.jsx` handles Web Push (`VAPID`) browser subscriptions; Phase 1 adds an Expo/FCM `DeviceRegistration` (`POST /api/v1/devices`) alongside existing Telegram and Web Push channels without altering Telegram message text or cadence.

---

## 5. Reusable Logic Audit (`shared/` Candidates)

Moving these pure, framework-free modules into `shared/` (imported by both `client/` and `server/`, and later `mobile/`) removes existing duplication while keeping tests identical:

| Module / Logic | Current Location(s) | Target in `shared/` | Notes |
| --- | --- | --- | --- |
| Treasury NL & Bank Alert Parser | Duplicated in `server/src/modules/treasury/treasuryParser.js` and `client/src/modules/treasury/treasuryParser.js` | `shared/treasury/parser.js` | Zero Node/browser deps; already kept byte-identical |
| Treasury Taxonomy Constants | `server/src/modules/treasury/treasuryTaxonomy.js` | `shared/treasury/taxonomy.js` | `TREASURY_TYPES`, `FOR_WHOM_VALUES`, `DEFAULT_TAXONOMY_CATEGORIES`, helpers |
| Treasury Money Formatter | `server/src/modules/treasury/treasuryMoneyFormatter.js` & `client/src/modules/treasury/treasuryUi.js` | `shared/treasury/money.js` | `minorToMajor`, `majorToMinor`, `formatCurrencyAmount`, masking helpers |
| Typography / Copy Sanitizer | Duplicated in `server/src/services/telegramComposer.service.js` and `client/src/modules/motivation/typographySanitizer.js` | `shared/text/typographySanitizer.js` | Enforces no em/en dashes or `" - "` rule across web, mobile, Telegram, and push |
| Cardio Live GPS Core Engine | `client/src/modules/cardio-live/liveRouteCore.js` | `shared/cardio/liveRouteCore.js` | Zero DOM deps (`haversineMeters`, noise/speed filter, smoothing, tracker) |
| Clock & Date Key Math | `server/src/services/csClock.service.js` (`Africa/Porto-Novo`, `addDaysToDateKey`, `formatLocalDateKey`) | `shared/time/clock.js` | Pure `Intl.DateTimeFormat` date-key utilities |
| Design Tokens (Light/Dark) | `client/src/index.css` | `shared/theme/tokens.js` | Exact Warm Stone & Warm Graphite hex palette + spacing/radius scale |
