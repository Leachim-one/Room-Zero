# Room Zero — Notifications, Telegram & Scheduling Recon (Phases 0 & 1)

## 1. Phase 0: Codebase & Runtime Inventory

### Stack & Runtime
- **Stack:** MERN (React + Vite on `:5174`, Express + Mongoose on `:5000`, MongoDB Atlas).
- **Runtime Host:** Local Windows workstation (`nodemon src/server.js`), NOT an always-on cloud worker or serverless host. When the machine sleeps or Node restarts, in-memory `setInterval` timers stop — so the scheduler must be restart-safe with a bounded catch-up window and single-instance lease lock, plus OS/process supervision (Phase 5).
- **Secrets & Gitignore:** Root `.gitignore` ignores `.env` (`server/.env` confirmed ignored). Tokens MUST live only in `server/.env` and never be printed or committed.

### Existing Notification, Telegram & Scheduler Paths
- **Server Boot (`server/src/server.js`):** Launches five independent `setInterval` loops when `NODE_ENV !== 'test'`:
  1. `startProactiveNudgeScheduler()` (`csProactiveNudges.service.js`) — CS Track nudges (10-min slot window, daily cap).
  2. `startTelegramRingScheduler()` (`telegramRing.service.js`) — escalating ring alerts.
  3. `startTelegramBotPoller()` (`telegramBot.service.js`) — long polling (`TELEGRAM_MODE=polling`, offset tracked in `TelegramBotState`).
  4. `startCalendarReminderScheduler()` (`calendar.service.js`) — custom calendar event & observance reminders.
  5. `startBodyForgeTelegramScheduler()` (`bodyForgeTelegram.service.js`) — morning brief & evening missed-workout/missed-exercise check.
- **Telegram Layer:** `telegram.service.js` (HTTP Bot API wrapper with HTML chunking `<=4096` chars, `getMe`, `getWebhookInfo`, `detectRecentChatId`), `telegramComposer.service.js` (`sendModuleTelegramNotification` enforcing quiet hours, daily cap, source toggles), `telegramRoutines.service.js` (`buildMorningRoutineBrief`, `buildGoodNightRecap`), `telegramEncouragement.service.js`, `telegram.controller.js`, `telegram.routes.js`.
- **Database Models:** `CsNotificationSetting`, `TelegramDelivery` (unique index `{ userId, idempotencyKey }`), `TelegramBotState`, `TelegramEncouragementLog`, `TelegramRingAlert`, `CalendarEvent`, `CalendarReminder`, `CalendarSubscription`.

### Env Vars (`server/src/config/env.js`)
- `TELEGRAM_BOT_TOKEN`: Present (`46` chars, `@Onwubiko_bot`).
- `TELEGRAM_MODE`: `polling` (webhook URL empty -> zero polling/webhook conflict).
- `TELEGRAM_DRY_RUN`: `false` by default in `env.js`.
- `DEFAULT_TZ`: Currently `Africa/Lagos` (should be explicit `Africa/Porto-Novo`).
- **Missing:** `TELEGRAM_CHAT_ID`, `TELEGRAM_SCHEDULER_ENABLED`, `USER_NAME`.

### Module Data Sources & "Done Today" Detection Matrix
| Domain | Existing Storage / Models | Current "Done Today" Detection | Gaps Found |
|---|---|---|---|
| **Body Forge** | `BodyweightProgram` (active 7-day plan w/ progressive beginner exercises e.g. `Wall Push-Up`, `Floor Pike Push-Up`), `BodyweightState`, `BodyForgeProfile`, `WorkoutSession`, `CardioRun`, `WellbeingLog` | `WorkoutSession.findOne({ userId, date, status: 'completed' })` | No `NORTH_STAR` (10x100 push-ups) PACE/ENDURANCE metrics, no daily challenge or 14-day benchmark invite, no 3-level escalating nudges, active split had all 6 days + Sun rest without config template mapping. |
| **CS Track** | `CsStageProgress`, `CsStudySession`, `CsDayLedger`, `ProgressEvent` (`module: 'cs'`), `DayLog` | `CsStudySession` / `CsDayLedger` / `ProgressEvent` (`module: 'cs'`) | No unified `12:00` / `18:30` done-checked Telegram nudges. |
| **Languages** | `ProgressEvent` (`module: 'languages'|'igbo'|'writing'`), `Attempt`, `IgboProgress`, `FrenchSentence` | `ProgressEvent` where `module` in `['languages', 'igbo', 'writing']` | Zero Telegram notifications existed for Languages (`13:00` / `18:30`). |
| **Chess** | `ChessGame` (`createdAt`, 5 real games for user), `ChessPuzzleAttempt`, `ChessProfile`, `ProgressEvent` (`module: 'chess'`) | `ChessGame` + `ProgressEvent` (`module: 'chess'`) | No rolling 7-day distinct-local-date rule, no `AT_RISK`/`BEHIND` state evaluation, no `/done chess` or `/chess yesterday` backfill. |
| **Calendar & Birthdays** | `CalendarEvent` (`category: 'birthday'`, `category: 'custom'`, timed `HH:MM`), `CalendarReminder`, `CalendarSubscription`, `calendarObservances.service.js` | `CalendarEvent` (`recurrence: 'yearly'` supported) + Gregorian Easter computus | Missing Annunciation (`03-25`), All Souls (`11-02`), Christ the King, Advent Sundays, `"check locally"` wording on Holy Days of Obligation, auto `-1h`/`-15m` timed event reminders, Feb 29 -> Feb 28 handling, `/birthday add` command. |
| **Prayer / Rosary** | None | None | Completely missing daily prayer + 4 Rosary mystery sets + 20 mysteries. |

---

## 2. Phase 1: Root Causes of Why Nothing Scheduled Arrived

Live DB & Bot API inspection (`task-27091`, `task-27098`) identified **7 concrete root causes**:

1. **`TELEGRAM_DRY_RUN=true` poisoned idempotency & daily caps (`telegram.service.js`):** Previous dev/E2E runs with `TELEGRAM_DRY_RUN=true` still wrote synthetic `"sent"` records (8-digit fake `message_id`s like `88246621`, `91843355`, `57961810`) into `TelegramDelivery` for real user `6ae529f5add8afdddfa85a94`, blocking real sends under the same idempotency key and burning the daily cap.
2. **Morning & Goodnight routines were orphaned (`server.js` + `telegramRoutines.service.js`):** `dispatchMorningRoutine()` and `dispatchGoodNightRoutine()` were only callable manually — NEVER registered in any boot scheduler (`routine.lastMorningSentDate: ""` and `lastNightSentDate: ""` in DB).
3. **Entire missing message classes:** No scheduler existed for Prayer/Rosary (`22:20`), Bedtime (`21:45`), Languages (`13:00`, `18:30`), Chess rolling 7-day rule (`16:00`, `19:30`, `21:00`), Daily Challenge (`15:00`), or Weekly Summary (Sunday).
4. **`dailyCap: 3` silently starved later alerts (`CsNotificationSetting.js` + `telegramComposer.service.js`):** Every message after the first 3 sent in a day was suppressed with `daily_cap_reached`.
5. **Quiet-hours boundary collisions (`22:00`–`06:30`):** Quiet hours started at `22:00` (blocking `22:15` Goodnight and `22:20` Prayer) and ended at `06:30` (colliding right at `06:30` Morning Greeting). Spec requires `23:00`–`06:00`.
6. **Narrow dispatch window & sleep/restart gaps (`csProactiveNudges.service.js`):** Only checked a 10-minute window (`diffMin <= 10`) on a local Windows PC with no restart catch-up grace window (`3h`) and no single-instance lock.
7. **Timezone mismatch:** Config defaulted to `Africa/Lagos` instead of explicit `Africa/Porto-Novo`.

### Live Channel Preflight (`hello` test)
- Bot: `@Onwubiko_bot` (ID `9276198151`, `getMe` ok, `getWebhookInfo` url empty -> clean polling mode)
- Saved user Chat ID (`6ae529f5add8afdddfa85a94`): `7097312951`
- Live `"hello"` test result: **Succeeded (`ok: true`, real Telegram `message_id: 20`, `errorCode: null`)**.

