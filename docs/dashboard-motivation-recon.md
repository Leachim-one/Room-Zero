# Phase 0 Recon: Room Zero Dashboard, Today's Why & Telegram-Only Motivation

**Date**: 2026-12-01  
**Branch**: `auto/growth-suite`  
**Owner**: Michael (single-user personal deployment)

---

## 1. Stack, Runtime & Telegram Secrets Architecture
- **Frontend (`client/`)**: React 18, Vite 5, Tailwind CSS v3, React Router v6 (`HashRouter`/`BrowserRouter`), Axios client (`client/src/api/axios.js`), Warm Studio Utility CSS variables (`--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--bg-inset`, `--border-subtle`, `--accent`, etc.).
- **Backend (`server/`)**: Express 4, Mongoose 8 on MongoDB Atlas, Zod env validation (`server/src/config/env.js`), Groq via `aiGateway.service.js` with fallback providers.
- **Telegram Secrets Posture**: `TELEGRAM_BOT_TOKEN` is stored strictly in `server/.env` (`.env` is git-ignored) and NEVER bundled into `client/dist`. Automated tests run with `TELEGRAM_DRY_RUN=true`.

## 2. Existing Telegram & Coaching Infrastructure (To REUSE)
- **`server/src/services/telegram.service.js`**: Complete `sendMessage()` with 429 `retry_after` handling, exponential backoff on 5xx/timeouts, non-retry classification for 400/401/403, HTML escaping (`escapeTelegramHtml`), 4096-character splitting (`buildTelegramChunks`), `getBotInfo()` (`getMe`), and `TelegramDelivery` idempotent tracking.
- **`server/src/services/telegramComposer.service.js`**: Central `sendModuleTelegramNotification()` enforcing source tags (`[Motivation]`, `[Body Forge]`, `[CS Track]`, etc.), quiet hours, mute window, and daily caps (`DailyDelivery`).
- **`server/src/config/telegramCoaching.config.js`**: `TIMEZONE = 'Africa/Porto-Novo'` (UTC+1, no DST), `QUIET_HOURS = 23:00–06:00`, `NORTH_STAR` (10 rounds × 100 push-ups in 60s, 60s rest), `WEEKLY_TRAINING_TEMPLATE` (Mon–Sat training, **Sunday rest**), and `CHESS_RULE` (rolling 7 days, >= 5 distinct active days).
- **`server/src/services/telegramCoachingScheduler.service.js`**: `getDoneStateForDate()` and `markItemDoneForDate()` + `TelegramBotState` distributed scheduler lock.
- **`server/src/services/telegramBot.service.js`**: Interactive bot command handler (`/today`, `/workout`, `/status`, `/encourage`, `/done`, `/finance`, `/motivate`, etc.).

## 3. Audit of Dashboard (`client/src/pages/DashboardPage.jsx`)
Current stacked widgets from top to bottom:
1. Hero Briefing (`dashboard-hero-card`) — contains em dashes (`—`) on lines 177–178.
2. `TodaysWhyWidget` — top card, currently mixes `Today's why`, `"Lock-screen safe"` short pill (`py-1`) beside three `min-h-[44px]` buttons (`Motivate me`, Refresh, `Manage`), plus in-app feedback buttons and composed motivation text.
3. Three stacked full-width expansion cards (`ConquestNextStepCard`, `TreasuryQuickAddCard`, `CurrentBookCard`) creating excessive vertical scroll and uneven widths/spacing before reaching core execution grids.
4. Primary Command Grid (12-col: `CrucibleIndexCard` left 7 + `TimePressureChip`, Today's Assembled Plan, Upcoming Calendar 72h right 5).
5. Crucible Mini-App Launcher grid.
6. CS Track Snapshot + Habit Disciplines + Crucible Day Close (3-column grid).
7. Overseers Feed (`InstructorCard` Mentor + Drill Instructor), Live Activity Ledger, Crucible Track Unlock Timeline.

**Redundant-looking observations to flag for Michael (without removing features):**
- `Close Day` button appears twice (once inside Hero Briefing header, once in `Crucible Day Close` card).
- `Crucible Track Unlock Timeline` at the bottom shows all tracks unlocked with a `"Test mode: everything unlocked"` notice while `UNLOCK_ALL=true`.

## 4. Today's Why, "Lock Screen Safe" & Motivation Contradiction Resolution
- **What "Lock Screen Safe" actually does**:
  - In `TodaysWhyWidget.jsx` (lines 144–152), it is a **purely visual read-only badge** (`<span>Lock-screen safe</span>`, `py-1`) when `data.settings?.lockscreen_safe` is true. Because it sits beside three `min-h-[44px]` buttons, it looks disproportionately short.
  - The actual `lockscreen_safe` toggle lives in `MotivationSettingsCard.jsx` (`Settings` page) and masks external Web Push/notification previews (`NEUTRAL_LOCKSCREEN_BODY = 'Your why is waiting.'`).
  - **Resolution**: Remove the `"Lock-screen safe"` pill completely from `TodaysWhyWidget.jsx` (D3), while keeping the underlying setting toggle safely in `MotivationSettingsCard.jsx`.
- **Resolving D7–D9 with `TodaysWhyWidget`**:
  - Recon confirms `TodaysWhyWidget` previously fetched generated `MotivationMessage` rows (`/motivation/today`) and displayed `POST /motivation/compose` output in-app.
  - Under the new requirements (D7–D9): `TodaysWhyWidget` displays **Michael's saved personal "why"** (from `WhyAnchor` / `MotivationVault`, cleaned of dashes, controlled by `TODAYS_WHY_SHOW_TEXT_IN_APP`, default `true`), NEVER generated motivate-me messages. Clicking **`Motivate me`** sends an original unique message to **Telegram only** and renders only a confirmation (`"Sent to Telegram ✓"`) or specific error in the app.

## 5. Activity "Done Today" Detection & Gaps
| Activity | Existing Detection Source | Gap Found | Fix Planned |
|---|---|---|---|
| **EXERCISE** | `WEEKLY_TRAINING_TEMPLATE` (Sunday Rest) + `WorkoutSession` (`completed`) + `ProgressEvent` (`bodyweight`/`cardio`) + `doneFlags.workout` | None | Reuse `getBodyForgePlanForCoachingDay` + `getDoneStateForDate` |
| **CS_TRACK** | `ProgressEvent` (`cs`) + `DayLog` (`csMinutes > 0` / `csSessionsCompleted > 0`) + `doneFlags.cs` | None | Reuse `getDoneStateForDate` |
| **LANGUAGES** | `ProgressEvent` (`languages`/`igbo`/`writing`/`drills`) + `IgboShadowHistory` (`streakDateKey`) + `doneFlags.lang` | Add `IgboShadowHistory` check | Include `IgboShadowHistory` today check alongside existing checks |
| **CHESS** | `loadUserChessHabitState()` rolling 7-day 5-distinct-days rule (`AT_RISK` / `BEHIND` / `COMPLIANT`) | None | Include ONLY when status is `AT_RISK` or `BEHIND` (or today undone & behind) |
| **AI_META** | Not yet in `CsNotificationSetting.coaching.doneFlags` | **Missing flag & `/done ai_meta`** | Check `ConquestDailyLog` (today, active AI Meta track), `TrackStep.done_at` (today), `ProgressEvent` (`meta_ads`/`ventures`), AND add `doneFlags.ai_meta` + `/done ai_meta` (`/done meta`) |

## 6. Motivation Page Removal Inventory (Phase 4)
Files/routes/references to remove while **preserving all DB data & tables**:
- **Delete client page/bell/panel**:
  - `client/src/modules/motivation/MotivationAdminPage.jsx`
  - `client/src/modules/motivation/MotivationVaultWisdomPanel.jsx`
  - `client/src/modules/motivation/MotivationNotificationBell.jsx`
- **Edit client links/routes**:
  - `client/src/App.jsx` (redirect `/motivation` -> `/`)
  - `client/src/components/AppHeader.jsx` (remove `MotivationNotificationBell`)
  - `client/src/modules/motivation/TodaysWhyWidget.jsx` (remove `/motivation` Manage link, remove in-app feedback buttons)
  - `client/src/modules/motivation/MotivationSettingsCard.jsx` (remove `/motivation` link; Telegram-only settings)
- **Server endpoints (`server/src/modules/motivation/motivation.routes.js`)**:
  - Remove `/inbox*`, `/anchors*`, `/messages*`, `/preview`, `/vault*`, `/wisdom*`, `/compose`, `/trigger`.
  - Keep/add: `GET /motivation/why` (saved personal whys + `showTextInApp` flag), `POST /motivation/send` (Telegram-only click trigger), `GET/PUT /motivation/settings`.
  - Migrate/preserve existing saved `WhyAnchor`, `MotivationVault`, `MotivationMessage`, and `MotivationWisdom` rows inside MongoDB as deprecated read-only source pools for the new Telegram generator (zero table drops, zero data loss!).
