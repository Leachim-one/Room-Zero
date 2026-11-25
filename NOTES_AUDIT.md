# Room Zero — Phase P0 Audit & Implementation Plan (`NOTES_AUDIT.md`)

**Status:** Phase P0 Complete — **STOPPED awaiting user review, answers to open questions (Section 4), and approval to start Phase P1.**  
**Code Changes Made in P0:** None (audit & documentation only: `NOTES_AUDIT.md`, `DECISIONS.md`).

---

## 1. Executive Summary & Root-Cause Matrix (`N1`–`N7` + Red `"2"` CS Badge)

| Item | Area | Where It Lives (Files & Routes) | Current Behaviour | Verified Root Cause | Planned Phase & Fix Summary |
|---|---|---|---|---|---|
| **Badge Bug** | CS Track red `"2"` badge | `client/src/components/AppHeader.jsx` (`L19-23`, `L88-95`), `client/src/layouts/RootLayout.jsx` (`L26-34`, `L103-110`), `client/src/utils/csAppBadge.js`, `server/src/services/csMentorChat.service.js` (`L226-242`, `L307`), `server/src/services/csNotifications.service.js` (`L535-549`, `L781-792`), `server/src/server.js` (`L123-126`) | Nav badge displays `2` on CS Track (`app-cs-badge` / `mobile-cs-badge`) even after reading/dismissing all active nudges. | 1) `server/src/server.js` starts **two** schedulers (`startNotificationScheduler` and `startProactiveNudgeScheduler`). `startNotificationScheduler` writes legacy `CsNotificationLog` docs with `readAt: null` (verified 2 unread logs from `2026-11-19` & `2026-11-20` in MongoDB for `ojio.michael0304@gmail.com` while `CsNudge` unread count is `0`).<br>2) `csMentorChat.service.js:307` returns `Math.max(unreadNudgeCount, notifState?.unreadCount || 0)`.<br>3) Legacy `CsNotificationsPanel.jsx` was retired from `/cs`, and **zero** active client calls invoke `/api/v1/cs-mentor/nudges/read-all` or `/notifications/:logId/read`. Dismissing a `CsNudge` never clears legacy `CsNotificationLog` rows. | **P2:** Consolidate onto `csProactiveNudges`, retire `startNotificationScheduler()` (after dry-run + backup migration marking stale legacy logs read), add UI mark-read trigger & auto-sync header badge globally & across feature toggles. |
| **N1** | Telegram delivery & CS Mentor nudges | `server/.env`, `server/.env.example`, `server/src/config/env.js` (`L13-29`), `server/src/models/CsNotificationSetting.js` (`L39-41`), `server/src/services/csNotifications.service.js` (`L62-84`, `L219-419`), `server/src/services/csProactiveNudges.service.js` (`L344-648`, `L761-779`), `client/src/components/cs/CsPreferencesSheet.jsx` (`L528-547`) | `TELEGRAM_BOT_TOKEN` is in `server/.env` and Chat ID (`7097312951`) is enabled in MongoDB, yet Telegram messages never arrive. | **Four stacking defects verified:**<br>1) `server/src/config/env.js` omits `TELEGRAM_BOT_TOKEN` & `APP_BASE_URL` from its `zod` schema.<br>2) Legacy `CsNotificationLog` rows show `status: "unconfigured"` because `nodemon` does not restart on `.env` edits (running process had stale env).<br>3) **Silent TypeError crash in `csProactiveNudges.service.js`**: `deliverDueScheduledNudgesForUser` / `runProactiveNudgeSweep` (`L591`) default `transports = null` and pass `{ transports }` to `dispatchThroughProviders()`, bypassing its `= {}` parameter default and crashing with `TypeError: Cannot read properties of null (reading 'sendEmail')` (observed verbatim in MongoDB `CsNudge` doc), swallowed by `try/catch` (`L525-531`) before reaching Telegram.<br>4) `csNotifications.service.js:391-407` lacks escaping, `4096`-char chunking, `429 retry_after`, `getMe` / `/telegram/status` health, "Send test message" & "Find my chat ID" UI helpers. | **P2:** Run full diagnostic ladder into `TELEGRAM_DIAGNOSIS.md`; fix `transports` default, zod env keys, `telegramService` (escaping, chunking, backoff, `429`, idempotency, deep links), add `GET /api/v1/telegram/status` + helper UI in `CsPreferencesSheet.jsx`, retire duplicate scheduler. |
| **N2** | Settings Feature Toggles | `client/src/components/AppHeader.jsx` (`L77-118`), `client/src/layouts/RootLayout.jsx` (`L94-138`), `client/src/App.jsx`, `client/src/pages/SettingsPage.jsx`, `client/src/pages/DashboardPage.jsx`, `client/src/pages/ChessPage.jsx` (`L1006-1067`), `client/src/pages/BodyweightPage.jsx`, `client/src/pages/LanguagesPage.jsx`, `client/src/context/PreferencesContext.jsx`, `server/src/middleware/requireUnlocked.middleware.js`, `server/src/config/modules.js` | Navigation links, mobile bar, Dashboard cards/checklist, Stats, Calendar, and sub-tabs (Chess/Body Forge/Languages/CS) are mostly hardcoded; only progression-based `requireUnlocked` and localStorage `PreferencesContext` exist. | No unified user feature-toggle registry, server persistence, `requireFeature(id)` API middleware, or data-driven nav/dashboard derivation exists. | **P3:** Create declarative feature-toggle config tree (Dashboard & Calendar omitted — never toggleable, no switch/lock icon; Settings/Logout always reachable), per-user server storage, `GET/PUT /api/v1/settings/features` + `requireFeature(id)`, reactive derived nav/mobile/dashboard/Stats/Calendar/mentor-tools/nudges, zero data loss on toggle off/on. |
| **N3 & N7** | Frozen CS Track time & header clock | `client/src/pages/CSPage.jsx` (`L77-163`, `L507`), `client/src/components/cs/CsTodayStrip.jsx` (`L85-94`), plus ad-hoc `Date.now()` / `new Date()` in `WritingPage.jsx` (`L78`, `L90-101`, `L197`), `BodyweightPage.jsx` (`L490`), `CalendarPage.jsx` (`L89`, `L138`), `SettingsPage.jsx` (`L170`), `DashboardPage.jsx` (`L111`) | The little clock in `CsTodayStrip` (`localTime12h`) freezes at entry time and only updates on manual page refresh; time displays across CS Track do not advance unless a study timer is running. | `CsTodayStrip.jsx:85-94` renders static `now.localTime12h` string computed once on the server during `/cs-mentor/shell` bootstrap, while `CSPage.jsx:151-158` only runs `setInterval` when `activeTimer?.status === 'running'`, leaving `shell.now` and stage/day displays frozen otherwise. | **P1:** Build centralized `NowProvider` + `useNow(intervalMs)` backed by one boundary-aligned ticker + `GET /api/v1/time` server offset sync + `visibilitychange` resync + `Intl.DateTimeFormat` (`Africa/Lagos` default); replace ad-hoc render `new Date()` calls across CS Track, Writing, Bodyweight, Calendar, Dashboard, and Settings. |
| **N4** | Writing merged into Languages + 3-word narration | `client/src/pages/WritingPage.jsx`, `client/src/pages/LanguagesPage.jsx` (`L1425-1751`), `client/src/App.jsx`, `server/src/routes/writing.routes.js`, `server/src/controllers/writing.controller.js`, `server/src/services/gradingService.js`, `server/src/seeds/seedWords.js`, `server/src/seeds/seedPrompts.js`, `server/src/services/dictionary.service.js`, `server/src/config/modules.js` (`L204-285`) | Writing is a separate top-level `/writing` route & nav tab ("Track 04 // Francophone Writing") with 6 screenshot/grading defects (see Section 2e). | 1) Standalone route & label persisted.<br>2) `seedWords.js:9-24` tags `bonjour` as `noun` / `['bonjour','bonjours']`, emitting plural hint `"bonjours"`.<br>3) `gradingService.js:385-404` ignores prompt theme and `MissedWord` SRS queue when picking 3 words.<br>4) `WritingPage.jsx:387` unconditionally shows `"Inflected and conjugated forms accepted"`.<br>5) Naive `.includes(form)` misses French elisions (`l'`, `j'`, `d'`) & accent errors. | **P4:** Merge Writing into `/languages` (`Spelling`, `Dictation`, `Write` + language selector), keep `/writing` -> `/languages?lang=fr&mode=write` redirect, unify `languages` reset scope & reversible migration, add `"Raconte ta journée"` level-scaled narration prompts, fix POS/plural hints via dictionary validation, upgrade French detection & rubric grading, wire `useNow` Elapsed timer & shared Pressure. |
| **N5** | Chess Lab Learn redesign | `client/src/pages/ChessPage.jsx` (`L995-1067`), `client/src/components/ChessLessonPlayer.jsx` (733L), `server/src/services/chessLearn.service.js` (648L), `server/src/config/chessLessons.js` (42 lessons / 7 modules) | Learn renders static board FEN with single-solution move checks + 1 MCQ quiz; no Watch autoplay replay, no engine-defended Do game, no varied positions or Review comparison. | Current lesson schema/UI lacks animated `demo` playback, engine-backed challenge execution, Stockfish-validated generators, move budgets, hint ladders, and multi-attempt mastery tracking. | **P5:** Rebuild all 42 lessons into 4-step **Watch -> Read -> Do -> Review** flow with autoplay demo controls (`reducedMotion`-aware), Web Worker Stockfish challenge defence, varied position generation, licensed opening trainer (`lichess-org/chess-openings`), single chess stats mastery tracking, and fit-to-page board preserved. |
| **N6** | Body Forge Cardio test & km pointers | `client/src/components/cardio/CardioShell.jsx`, `client/src/components/cardio/CardioVectorMap.jsx` (`L411-465`), `client/src/utils/cardioTrackingUtils.js` (`L281-335`), `server/src/routes/cardio.routes.js`, `server/src/services/cardioRoute.service.js` | Four modes exist (`loop`, `out-and-back`, `free`, `custom`), but km markers have fixed `circle-radius: 11`, `'text-allow-overlap': true`, `'text-ignore-placement': true`, fixed binary km intervals, zero collision avoidance, stacked outbound/return numbers, and missing Free Run live km markers. | `CardioVectorMap.jsx:411-465` forces overlap flags to `true` and lacks zoom-dependent thinning (`1/2/5 km`), `~48px` collision clearance vs start/finish/chevrons/live marker, loop start/finish merge, out-and-back lateral offset/distinct styles, and incremental Free Run markers. | **P6:** Build heavy Playwright suite across all 4 modes x `{1,3,5,10,21} km` x Lagos areas (Omole, Ojodu Berger, Ikeja GRA, Lekki) + failure/50-regen stress tests -> fix all defects -> produce `CARDIO_TEST_REPORT.md` + implement zoom-scaled, collision-free km pointers. |

---

## 2. Detailed Inventories `(a)`–`(h)`

### (a) Navigation Construction & Red `"2"` CS Track Badge
- **Navigation construction (Hardcoded in 2 places):**
  - Desktop nav (`client/src/components/AppHeader.jsx:77-118`): Hardcodes 8 `<NavLink>` entries: Dashboard (`/`), CS Track (`/cs` with `csUnreadCount` badge), Drills (`/drills`), Languages (`/languages`), Body Forge (`/bodyweight`), Chess Lab (`/chess`), Writing (`/writing`), Calendar (`/calendar`), followed by user chip, theme toggle, Settings (`/settings`), and Logout.
  - Mobile bottom bar (`client/src/layouts/RootLayout.jsx:94-138`): Separately hardcodes the same 8 `<NavLink>` items (`Dash`, `CS` with `mobile-cs-badge`, `Drills`, `Lang`, `Forge`, `Chess`, `Write`, `Cal`).
  - Registry file `client/src/config/miniApps.js:5-72` defines `MINI_APPS` (`cs`, `drills`, `languages`, `writing`, `bodyweight`, `chess`) for Dashboard cards and unlock schedules, but nav components do **not** read from it.
- **What the Red `"2"` Badge Counts & Why It Does Not Clear:**
  - `AppHeader.jsx:19-23` and `RootLayout.jsx:26-34` listen to `CS_UNREAD_NUDGES_EVENT` (`client/src/utils/csAppBadge.js`) populated by `CSPage.jsx:147-149` from `shell.unreadNudgeCount`.
  - Backend `server/src/services/csMentorChat.service.js:307` sets `unreadNudgeCount: Math.max(unreadNudgeCount, notifState?.unreadCount || 0)` where `unreadNudgeCount` counts `CsNudge` (`status: 'delivered', readAt: null`) and `notifState.unreadCount` counts all `CsNotificationLog` docs with `readAt: null` (`csNotifications.service.js:540`).
  - Live MongoDB audit for `ojio.michael0304@gmail.com` showed **`unreadNudges = 0`** (`CsNudge` dismissed) and **`unreadLogs = 2`** (legacy `CsNotificationLog` docs on `2026-11-19` & `2026-11-20`, `triggerType: 'daily_lockin'`, `readAt: null`, generated by `startNotificationScheduler()`).
  - Neither `POST /api/v1/cs-mentor/nudges/read-all` nor `POST /api/v1/cs-mentor/notifications/:logId/read` is called anywhere in `client/src/`, and legacy `CsNotificationsPanel.jsx` is no longer mounted in `/cs`. Thus the badge stays stuck at `2`.

### (b) CS Preferences UI & Telegram Chat ID Storage
- **UI Location:** `client/src/components/cs/CsPreferencesSheet.jsx` (`L53-65`, Telegram section `L528-547`), opened from the gear button in `CsTodayStrip.jsx:95-100`.
- **Save Path:** Submitting `handleSave` (`CsPreferencesSheet.jsx:197-227`) calls `PATCH /api/v1/cs-mentor/preferences` with `{ channels: { telegram: { enabled: telegramEnabled, chatId: telegramChatId.trim() }, ... } }`.
- **Server Persistence:** Stored on the **server** in MongoDB collection `CsNotificationSetting` (`server/src/models/CsNotificationSetting.js:39-41`, field path `channels.telegram.enabled` and `channels.telegram.chatId`), updated via `updateNotificationSettings` (`csNotifications.service.js:552-625`).
- **Live DB Verification:** For user `ojio.michael0304@gmail.com` (`123` `CsNotificationSetting` docs total in DB, `1` with Telegram enabled), `channels.telegram` is saved cleanly as `{ enabled: true, chatId: "7097312951" }`.

### (c) Every Code Path Referencing Telegram
- **Environment & Docs:**
  - `server/.env`: `TELEGRAM_BOT_TOKEN` is set (`present=true`, `len=46`, trailing `***fAAg`, unquoted, no leading/trailing whitespace — **never logged raw**).
  - `server/.env.example:56-57`: `# TELEGRAM_BOT_TOKEN=` commented out.
  - `server/src/config/env.js:13-29`: `TELEGRAM_BOT_TOKEN` and `APP_BASE_URL` are **missing** from `envSchema`.
- **Backend Model & Services:**
  - `server/src/models/CsNotificationSetting.js:39-41`: `channels.telegram.{enabled, chatId}`.
  - `server/src/services/csNotifications.service.js`:
    - `L62, L82-84`: `getServerNotificationEnvStatus()` checks `Boolean(process.env.TELEGRAM_BOT_TOKEN)`.
    - `L97-115`: `getWhatsappAndTelegramSetupGuide()` static BotFather instructions.
    - `L372-409`: `dispatchThroughProviders()` checks `!chConfig.enabled`, `!chatId || !process.env.TELEGRAM_BOT_TOKEN`, and calls `https://api.telegram.org/bot${botToken}/sendMessage` (`chat_id`, `text`) using `disable_web_page_preview: true`; on `!resp.ok`, discards response JSON/description and only logs `Telegram HTTP ${resp.status}`.
    - `L559-566`: `updateNotificationSettings()` saves `channels.telegram`.
  - `server/src/services/csProactiveNudges.service.js`:
    - `L491-532`: `deliverProactiveNudge()` forwards enabled channels (including `telegram`) to `dispatchThroughProviders()`, wrapping errors in `catch` -> `status: 'failed'`.
    - `L550-648`: `deliverDueScheduledNudgesForUser()` and `runProactiveNudgeSweep()` pass `transports = null`!
- **Backend Routes & Controllers:**
  - `server/src/routes/csMentor.routes.js:294-300, 334, 343-344`: `/notifications/*`, `PATCH /preferences`, `POST /nudges/trigger`, `POST /nudges/sweep`. No `GET /api/v1/telegram/status` or `getUpdates` helper route exists yet.
- **Frontend:**
  - `client/src/components/cs/CsPreferencesSheet.jsx:77-78, 215, 528-547` (checkbox + input only; no status badge, no "Send test message" button, no bot link, no "Find my chat ID" helper).
  - `client/src/components/cs/CsNotificationsPanel.jsx:35, 43-44` (legacy unmounted panel).

### (d) Nudge / Notification Schedulers (Existence & Execution)
- **Two competing schedulers exist and BOTH start on boot** when `NODE_ENV !== 'test'` (`server/src/server.js:123-126`):
  1. **Legacy scheduler (`csNotifications.service.js:781-792`)**: `startNotificationScheduler()` runs every 60 minutes, creating `CsNotificationLog` rows with `triggerType: 'daily_lockin'` and `readAt: null` (causing the orphaned `"2"` badge and recording `unconfigured` when server started before `.env` edits).
  2. **Proactive nudge scheduler (`csProactiveNudges.service.js:761-779`)**: `startProactiveNudgeScheduler()` runs `runProactiveNudgeSweep()` on `SCHEDULER_INTERVAL_MS`, checking due/snoozed `CsNudge` records and reminder slots (`08:30`, `19:00`). However, **`runProactiveNudgeSweep({ nowDate = null, transports = null, userId = null })`** passes `transports: null` straight into `dispatchThroughProviders()` (`csNotifications.service.js:229`), bypassing `transports = {}` default and crashing on `transports.sendEmail` / `transports.sendTelegram` checks.
- Notice also: `deliverProactiveNudge` (`csProactiveNudges.service.js:513`) passes `bypassQuietHours: true`, bypassing channel quiet-hours checks unless upstream gating catches all channels.

### (e) Writing Page Inventory & All References + Screenshot Defects
- **Frontend:**
  - Route `/writing` -> `client/src/pages/WritingPage.jsx` (`client/src/App.jsx`), linked in `AppHeader.jsx:112-113`, `RootLayout.jsx:130-132`, and `LanguagesPage.jsx:1467-1472`.
  - Registry entry `miniApps.js:40-44` (`key: 'writing'`).
  - `DashboardPage.jsx:129-136, 470-499, 762-776` (progress card & Day 11 unlock checklist item).
  - `CalendarPage.jsx:38-42` (`MODULE_META.writing`).
  - `StatsPage.jsx:96` (`trackLabels.french_writing: 'French Writing'`).
- **Backend:**
  - Routes: `server/src/routes/index.js:9, 99` -> `server/src/routes/writing.routes.js:28-41` (`GET /api/v1/writing/prompt`, `POST /api/v1/writing/submit` gated by `requireUnlocked('french_writing')`, Day 11).
  - Controller & Services: `server/src/controllers/writing.controller.js`, `server/src/services/gradingService.js`, `server/src/prompts/writingGrader.js`, `server/src/services/groqService.js:768-863` (`writingGradeSchema` / `requestWritingGrade`), `server/src/services/stats.service.js:40, 223`, `server/src/services/state.service.js:44`.
  - Models & Seeds: `WritingPrompt.js`, `Attempt.js:36` (`'french_writing'`), `TrackState.js:24` (`'french_writing'`), `ProgressEvent.js:8` (`'writing'`), `InstructorMessage.js:13` (`'writing'`), `server/src/seeds/seedPrompts.js` (`INITIAL_PROMPTS`, `l1_cafe_the`), `server/src/seeds/seedWords.js`.
  - Unlock & Reset Scope: `server/src/config/engine.config.js:76-77, 101` (`french_writing` Day 11); already consolidated into the `languages` reset scope in `server/src/config/modules.js:204-285`! `CS Mentor Tools`: **no** references to `writing` or `french_writing`.
- **Six Verified Defects Visible in Writing Screenshot & Code:**
  1. **Stale Header Label:** `WritingPage.jsx:285` displays `"Track 04 // Francophone Writing"` instead of belonging cleanly inside Languages.
  2. **Wrong Part-of-Speech & Unnatural Plural Hint:** `seedWords.js:9-24` stores `bonjour` as `partOfSpeech: 'noun'`, `acceptedForms: ['bonjour', 'bonjours']`, so `gradingService.js:408-409` prints `"Use in appropriate number (singular or plural: bonjours)"`.
  3. **Prompt/Word Thematic Mismatch:** `Boisson Préférée` (`seedPrompts.js`) asks about a favorite drink while `fetchTargetCatalogueWordsForPrompt` (`gradingService.js:385-404`) ignores prompt category/theme and SRS `MissedWord` priority, returning unrelated top words (`bonjour`, `maison`, `travail`).
  4. **Misleading Blanket Footer Note:** `WritingPage.jsx:387` always renders `"Inflected and conjugated forms accepted"`, even when all 3 target words are nouns/interjections.
  5. **Naive Matching Engine:** `WritingPage.jsx:155-156` and `gradingService.js:106-107` use substring `.includes(form)` matching without word-boundary/elision awareness (`l'`, `j'`, `d'`) or accent-spelling diagnostics.
  6. **Disconnected Elapsed Timer:** `WritingPage.jsx:90-101` runs its own local `setInterval(..., 1000)` instead of shared live clock infrastructure.

### (f) Languages Page & Modes
- **File & Route:** `client/src/pages/LanguagesPage.jsx` at `/languages` (`client/src/routes` in `App.jsx`), backed by `server/src/routes/languages.routes.js` (`/api/v1/languages/*`) + `server/src/services/dictionary.service.js` (`datamuse`, `dictionaryapi`, `wiktionary`, `trouve-mot`, `freedictionaryapi`).
- **Current Sub-Tracks & Modes:**
  - `subTrack`: `'ig'` (Igbo — default), `'fr'` (Français), `'en'` (English).
  - Igbo modes (`igboMode`): `shadowing`, `drills`, `bank`, `srs`.
  - French modes (`frenchMode` at `L1425-1750`): `spelling`, `dictation`, `catalogue` + external `<Link to="/writing">` button (`L1467-1472`) rather than an in-page `write` mode.
  - English modes (`englishMode` at `L1756+`): `spelling`, `catalogue`.

### (g) Chess Lab Learn Page & Lessons
- **Files & Routes:** `client/src/pages/ChessPage.jsx` (`8` views at `L1009-1066`: `game`, `masters`, `puzzles`, `learn`, `style`, `history`, `leaks`, `profile`), `client/src/components/ChessLessonPlayer.jsx` (733L), `server/src/services/chessLearn.service.js` (648L), `server/src/config/chessLessons.js`.
- **Lesson Inventory:** **42 lessons across 7 modules** (`rules_and_notation` [6], `piece_values_and_mates` [6], `opening_principles` [6], `tactics` [8], `positional_play` [6], `middlegame_planning` [5], `endgames` [5]).
- **Current Gaps vs P5:** Only renders static FEN position validation (`chess.js`) + 1 MCQ quiz (`POST /chess/lessons/:id/complete` with `step: 'board'`). No Watch animated demo with captions/autoplay/speed/reduced-motion, no Read concise guide (`<= 120` words), no full-game Stockfish-defended `Do` replication with varied generated positions, move budget, or hint ladder, no post-game `Review` vs ideal line, and no opening dataset with variations/deviations.

### (h) Cardio Modes & Km Pointers
- **Files & Routes:** `BodyweightPage.jsx` (`cardio` tab among 8 `TAB_SECTIONS`: `planner`, `player`, `catalogue`, `cardio`, `stats`, `profile`, `fuel`, `wellbeing`), `client/src/components/cardio/CardioShell.jsx`, `client/src/components/cardio/CardioVectorMap.jsx`, `client/src/utils/cardioTrackingUtils.js`, `server/src/routes/cardio.routes.js` (`POST /routes/generate`, `POST /route`, `POST /snap`, `POST /elevation`, `GET/POST/DELETE /runs`, `GET /bests`), `server/src/services/cardioRoute.service.js`.
- **Four Modes:** `'loop'` (Loop Circuit), `'out-and-back'` (Out & Back), `'free'` (Free Run), `'custom'` (Custom Path).
- **Marker Defects Verified in `CardioVectorMap.jsx:411-465`:** Fixed `circle-radius: 11`, `'text-allow-overlap': true`, `'text-ignore-placement': true`, fixed binary interval step, zero zoom-based thinning (`1/2/5 km`), zero `~48 px` collision avoidance against start/finish/chevrons/live marker, zero loop start+finish merge, zero out-and-back outbound/return offset/style separation, and missing incremental Free Run km markers.

---

## 3. Phased Plan Summary (`P1`–`P7`) & Risks

- **Phase P1 — Live Clock Everywhere (`N3`, `N7`):**
  - Add `GET /api/v1/time` endpoint returning authoritative server epoch & Lagos calendar context; create `NowProvider` + `useNow(intervalMs)` context/hook with a single boundary-aligned ticker, server clock offset, `visibilitychange` + window `focus` resync, and `Intl.DateTimeFormat`.
  - Refactor `CSPage.jsx`, `CsTodayStrip.jsx`, `CsPreferencesSheet.jsx`, `WritingPage.jsx`, `BodyweightPage.jsx`, `CalendarPage.jsx`, `DashboardPage.jsx`, `SettingsPage.jsx`, and `StatsPage.jsx` to consume `useNow()` cleanly.
  - **Tests:** Fake-timer Vitest unit tests (ticks, unmount/remount flow, background pause resync, `Africa/Lagos` midnight rollover) + Playwright live ticking clock assertion.
- **Phase P2 — Telegram Diagnose & Fix (`N1` + Badge `"2"`):**
  - Execute the 5-rung diagnostic ladder -> write `TELEGRAM_DIAGNOSIS.md` (with redacted token summary).
  - Add optional `TELEGRAM_BOT_TOKEN` & `APP_BASE_URL` to `env.js` zod schema & `.env.example`; fix `transports = null` crash; harden `telegramService.sendMessage` (`4096` split, MarkdownV2/HTML/text escaping, retries + `429 retry_after`, idempotency per nudge ID); add `GET /api/v1/telegram/status` & optional `Find my chat ID` (`getUpdates` guarded against active webhook); add plain-English test delivery UI & open-bot link in `CsPreferencesSheet.jsx`; retire duplicate `startNotificationScheduler()` and run dry-run + backup migration clearing stuck unread legacy logs.
  - **Tests:** Mocked Telegram API suite (success, 401, 400, 403, 429, timeout, dedupe, quiet hours, disabled feature) + live e2e proof (test button, dev trigger, fake-clock scheduled sweep).
- **Phase P3 — Feature Toggles in Settings (`N2`):**
  - Build shared declarative feature registry tree (excluding Dashboard & Calendar cleanly — no switch, no lock icon; Settings & Logout always active; pending Question 1 on CS Track/Mentor toggleability).
  - Persist per-user toggles in MongoDB, expose `GET/PUT /api/v1/settings/features` with `zod`, parent/child dependency cascading, and `requireFeature(id)` (`403 feature_disabled`). Derive desktop nav, mobile bar, Dashboard widgets & checklist, Stats cards, Calendar entries, mentor tools, and notifications from the registry. Redirect disabled client routes with toast + deep-link off screen. Keep Progression unlocks (`UNLOCK_ALL`) separate.
  - **Tests:** Toggle off/on state & DB equality proof, dependency cascade tests, `1280`/`1366`/`1536` desktop nav overflow & `390px` mobile check.
- **Phase P4 — Merge Writing into Languages (`N4`):**
  - Reversible migration script (dry-run + JSON backup first) merging standalone `WritingPage` entry into `LanguagesPage` (`Spelling`, `Dictation`, `Write` + language selector), preserving `/writing` -> `/languages?lang=fr&mode=write` redirect, updating Dashboard/Stats/Calendar/toggle registry/`requireUnlocked`/shared `languages` reset scope, removing `"Track 04 // Francophone Writing"`.
  - Implement `"Raconte ta journée"` default narration mode with level-scaled tense & `minWords`, theme-coherent + SRS-first word selection, dictionary-verified POS/number hints (fixing `bonjour`), accent+elision+conjugation French detector, rubric Groq JSON grading, shared `useNow` timer & adaptive Pressure chip.
  - **Tests:** French detection unit tests, POS/hint verification tests, Playwright e2e write/grade/history preservation.
- **Phase P5 — Chess Lab Learn Redesign (`N5`):**
  - Extend lesson schema (`demo`, `text <= 120w`, `challenge`, `mastery`), validate all 42 lessons + opening lines (`lichess-org/chess-openings`, verify CC0 license) & generated endgame positions via `chess.js` + Web Worker Stockfish at seed time; migrate existing `ChessProfile` lesson completion progress with dry-run + backup.
  - Build **Watch -> Read -> Do -> Review** UI preserving Chess Lab fit-to-page board on desktop and mobile.
  - **Tests:** Position solvability, Stockfish defence, completion gating, hint credit penalty, autoplay & mobile layout.
- **Phase P6 — Cardio Heavy Test & Kilometre Pointers (`N6`):**
  - Build heavy Playwright suite across all 4 modes x `{1, 3, 5, 10, 21} km` x Lagos zones (Omole, Ojodu Berger, Ikeja GRA, Lekki) + GPS noise, 50-regen rate limits, offline/denied failure cases -> fix defects -> publish `CARDIO_TEST_REPORT.md`.
  - Upgrade km pointer rendering in `CardioVectorMap.jsx` + `cardioTrackingUtils.js` (exact polyline arc distance, `1/2/5 km` zoom thinning, `>= 48px` screen-space collision culling vs start/finish/chevrons/live marker, zoom-scaled size, loop start+finish merge, out-and-back offset/distinct styling, incremental Free Run km markers).
- **Phase P7 — Final Regression & Report:** Full test suite + dark/light screenshots at `1920px` and `390px` across all key views + `N1`–`N7` verification matrix + `"Noticed but not touched"`.

**Key Cross-Phase Risks:**
1. *Duplicate scheduler / double notification writes during transition:* Must run dry-run backup migration and disable `startNotificationScheduler()` atomically in P2.
2. *Desktop nav overflow & mobile bottom-bar crowding when all features enabled:* P3 explicitly enforces overflow assertions at `1280`, `1366`, `1536`, and `390px`.
3. *Reversible migrations for Writing -> Languages & Chess progress:* P4 & P5 migrations must export JSON backups before mutating DB docs and support rollback.

---

## 4. Open Questions for User Approval (`<= 5`)

1. **CS Track / Mentor Toggleability (N2 / P3):** You confirmed Dashboard and Calendar are permanently fixed (no toggle switch, no lock icon), and Settings/Logout stay accessible. Should **CS Track** (and/or its **Mentor** sub-view) be toggleable like Drills/Languages/Body Forge/Chess Lab, or should CS Track/Mentor also be non-toggleable?
2. **Telegram Bot Command Scope (N1 / P2):** Confirm that P2 covers **outbound delivery only** (diagnostic ladder, `telegramService` hardening, `/api/v1/telegram/status`, "Send test message", "Open my bot", optional "Find my chat ID" helper, nudges, and `APP_BASE_URL` deep links), leaving two-way interactive bot commands (`/status`, `/today`, `/start_timer`, `/stop_timer`) out of scope for now?
3. **Retiring Legacy Notification Scheduler & Clearing Stuck `"2"` Badge (N1 & Badge):** Do you approve retiring the legacy `startNotificationScheduler()` interval in `server/src/server.js` in favor of `startProactiveNudgeScheduler()`, marking the 2 stale unread `CsNotificationLog` rows read via a backed-up reversible migration, and adding an in-UI "Mark all read" action?
4. **Languages Default Tab After Merging Writing (N4 / P4):** When opening **Languages** from the nav bar (after `/writing` merges into `/languages` with `/writing` redirecting to `/languages?lang=fr&mode=write`), should `/languages` still default to **Igbo (`ig`)**, switch default to **French (`fr`)**, or remember your last active language?
5. **Local Opening Dataset for Chess Learn (N5 / P5):** Do you approve vendoring/seeding the CC0-licensed `lichess-org/chess-openings` dataset locally on the server (so Opening Trainer variations & deviations run deterministically without external API dependencies at runtime)?
