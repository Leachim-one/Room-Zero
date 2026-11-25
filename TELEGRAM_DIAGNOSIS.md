# Room Zero — Telegram Delivery Diagnostic Ladder (`TELEGRAM_DIAGNOSIS.md`)

**Account Audited:** `ojio.michael0304@gmail.com` (`userId: 6ae529f5add8afdddfa85a94`)  
**Bot Identity (Safe Metadata Only):** `id: 9276198151`, `@Onwubiko_bot` (`first_name: RoomZero_bot`)  
**Secret Hygiene:** Raw `TELEGRAM_BOT_TOKEN` is **never** printed or stored outside `server/.env` (redacted below to presence, length, and trailing 4 characters).

---

## Summary Verdict

Telegram reachability itself **works** (`getMe` HTTP `200`, `sendMessage` to Chat ID `7097312951` HTTP `200`, `message_id: 4`). Messages never arrived from Room Zero because of **four stacking server defects**:
1. **Fatal Runtime Crash in Proactive Nudges:** `deliverDueScheduledNudgesForUser` and `runProactiveNudgeSweep` (`server/src/services/csProactiveNudges.service.js`) default `transports = null` and forward it into `dispatchThroughProviders()`, overriding the `{}` default and throwing `TypeError: Cannot read properties of null (reading 'sendEmail')` — silently caught before reaching Telegram.
2. **Stale Daemon Process / Missing Zod Schema Keys:** `server/src/config/env.js` omitted `TELEGRAM_BOT_TOKEN` and `APP_BASE_URL`, while `nodemon` had originally booted prior to adding `TELEGRAM_BOT_TOKEN` to `server/.env` (causing legacy `CsNotificationLog` entries on `2026-11-19` & `2026-11-20` to fail as `unconfigured`).
3. **Competing Legacy Scheduler + Stuck `"2"` Badge:** `server/src/server.js` started both `startNotificationScheduler()` (creating orphaned unread `CsNotificationLog` rows with no active UI mark-read path -> permanent red `"2"` badge on CS Track) and `startProactiveNudgeScheduler()`, where `runProactiveNudgeSweep` capped lookup at `.limit(50)` out of `123` `CsNotificationSetting` docs.
4. **Hardening & UI Gaps:** No retry/backoff or `429 retry_after` handling, no `4096`-char splitting or escaping, no per-nudge idempotency, discarded Telegram error JSON bodies, no `/api/v1/telegram/status`, and no test/discover UI inside `CsPreferencesSheet.jsx`.

---

## Diagnostic Ladder (Rungs 1–5)

### Rung 1 — Configuration & Environment Loading
- **`server/.env` check:** `TELEGRAM_BOT_TOKEN=` line present, raw length **`46`**, redacted suffix **`***fAAg`**, no surrounding quotes, no leading/trailing spaces or CRLF issues.
- **Runtime `dotenv` check:** Loaded from `server/` (`runtimeDefined: true`, `runtimeLength: 46`, `runtimeLast4: "***fAAg"`).
- **Zod schema check (`server/src/config/env.js`):** **DEFECT** — `inZodEnvObject: false` for `TELEGRAM_BOT_TOKEN`, and `appBaseUrlInZodEnv: false` for `APP_BASE_URL`. `server/.env.example` only had `# TELEGRAM_BOT_TOKEN=` commented and omitted `APP_BASE_URL`.
- **Server process lifetime note:** Legacy `CsNotificationLog` entries from `2026-11-19` and `2026-11-20` recorded `{ channel: "telegram", status: "unconfigured", detail: "Set TELEGRAM_BOT_TOKEN in server/.env..." }` because `nodemon` does not restart automatically on `.env` edits.

### Rung 2 — Bot Token Validity (`getMe` & `getWebhookInfo`)
- **`getMe` result:** HTTP **`200`**, `ok: true`, `botId: 9276198151`, `username: "Onwubiko_bot"`, `firstName: "RoomZero_bot"`. Token is valid and active.
- **`getWebhookInfo` result:** HTTP **`200`**, `ok: true`, `hasWebhookUrl: false`, `pendingUpdateCount: 1`. Because no webhook is configured, `getUpdates` ("Find my Chat ID") can safely operate without conflict.

### Rung 3 — Chat ID Storage & Validation
- **Where stored:** Server-side in MongoDB collection `CsNotificationSetting` (`server/src/models/CsNotificationSetting.js:39-41`). Not browser-only storage.
- **UI -> API -> Service field alignment:**
  - `CsPreferencesSheet.jsx:215` sends `PATCH /api/v1/cs-mentor/preferences` with `channels.telegram: { enabled, chatId }`.
  - `csMentorChat.service.js:360-366` -> `updateNotificationSettings` (`csNotifications.service.js:559-566`) persists `channels.telegram.enabled` & `channels.telegram.chatId`.
  - `dispatchThroughProviders` reads `setting.channels.telegram.chatId` — field names match across client, DB, and dispatcher.
- **Database inspection (`ojio.michael0304@gmail.com`):**
  - `telegramEnabled: true`
  - `chatId: "7097312951"` (`chatIdValidPrivateInt: true`, valid plain integer private chat ID)
  - `timezone: "Africa/Lagos"`, `schedule`: `quietHoursStart: "23:00"`, `quietHoursEnd: "06:30"`, `dailyReminderTimes: ["08:30", "19:00"]`, `dailyCap: 3`, `mutedUntil: null`, all 5 `perTypeToggles: true`.
  - `unreadLogsCount: 2` (`2026-11-19`, `2026-11-20` legacy `daily_lockin` docs with `readAt: null`), `recentNudgesCount: 1` (`6b00cc0d96228e5b746f47cd`, `status: "dismissed"`, `readAt: "2026-11-20T22:39:27.114Z"`).

### Rung 4 — Live Reachability Probe (`sendMessage`)
- **Direct server-side `sendMessage` to Chat ID `7097312951`:**
  - **HTTP Status:** `200`
  - **`ok`:** `true`
  - **`message_id`:** `4`
  - **`chat.type`:** `"private"`
  - **`errorCode` / `description`:** `null` / `null`
- **Interpretation:** User has already opened `@Onwubiko_bot` and initiated chat; Telegram Bot API accepts and delivers messages cleanly.

### Rung 5 — Code Path, Scheduler, Error Handling & Gating Audit
1. **`transports = null` TypeError bug (`csProactiveNudges.service.js`):**
   - `deliverDueScheduledNudgesForUser` (`L550`) & `runProactiveNudgeSweep` (`L591`) initialize `transports = null` and pass it into `deliverProactiveNudge` -> `dispatchThroughProviders({ ..., transports })` (`csNotifications.service.js:229`).
   - Passing `null` defeats ES6 default `transports = {}`, causing `transports.sendEmail` (Email runs before Telegram in channel order!) to throw `TypeError: Cannot read properties of null (reading 'sendEmail')`.
   - Observed verbatim in DB `CsNudge` (`6b00cc0d96228e5b746f47cd`): `{ channel: "external_dispatch", status: "failed", detail: "Cannot read properties of null (reading 'sendEmail')" }`, caught at `csProactiveNudges.service.js:525-531` before Telegram executed.
2. **Scheduler & Unread Badge (`server/src/server.js:123-126` & `csProactiveNudges.service.js:595`):**
   - Both legacy `startNotificationScheduler()` and `startProactiveNudgeScheduler()` start on server boot.
   - `runProactiveNudgeSweep()` applies `.limit(50)` against `123` DB setting docs, risking silent omission of users past index 50.
   - Legacy `CsNotificationLog` rows (`unreadLogsCount: 2`) inflate `Math.max(unreadNudgeCount, notifState?.unreadCount || 0)` (`csMentorChat.service.js:307`) with no UI button to clear them.
3. **Resilience & Rate-Limit Gaps (`csNotifications.service.js:372-409`):**
   - No HTML/Markdown escaping, `4096`-char message chunking, retry/exponential backoff on network/5xx errors, `429 retry_after` handling, per-chat/global rate pacing (Telegram Bots FAQ: <= 1 msg/sec private chat, <= 20 msg/min group, < 30 msg/sec global), per-nudge idempotency, deep link inclusion (`APP_BASE_URL`), error description extraction, or feature-toggle awareness.
4. **UI Gaps (`client/src/components/cs/CsPreferencesSheet.jsx:528-547`):**
   - Only renders enable checkbox + text input; lacks `GET /api/v1/telegram/status`, `@Onwubiko_bot` link, `"Find my Chat ID"` button, `"Send test message"` button with plain-English result banner, and last success/error timestamps.

---

## Post-Fix Verification & Live Proofs

- **Reversible Legacy Log Migration (`server/src/scripts/migrateLegacyUnreadNotificationLogs.js`):**
  - `--dry-run` identified `35` unread legacy `CsNotificationLog` documents (`readAt: null`), including user `6ae529f5add8afdddfa85a94`'s `2` stale badge entries.
  - `--apply` exported backup `server/backups/legacy_unread_notification_logs_2026-11-21T10-46-53-301Z.json` and marked all `35` docs read cleanly (`readAt` stamped).
- **Live Proof (a) — Preferences Status & Test Message (`http://localhost:5000`):**
  - `GET /api/v1/telegram/status` returned HTTP `200`: `configured: true`, `tokenValid: true`, `botUsername: "Onwubiko_bot"`, `botName: "RoomZero_bot"`, `webhookActive: false`, `telegramEnabled: true`, `chatId: "7097312951"`, `chatIdValid: true`, `chatType: "private"`, `chatLinked: true`.
  - `POST /api/v1/telegram/test` returned HTTP `200`: `ok: true`, `code: "sent"`, `message: "Sent to Telegram (message #6)"`, `chunksSent: 1`, `attempts: 1`, updating server telemetry (`lastSuccessAt`, `lastMessageId: "6"`).
- **Live Proof (b) — Dev Proactive Nudge Trigger (`http://localhost:5000`):**
  - `POST /api/v1/telegram/dev/trigger-nudge` (`{ bypassSleepingHours: true }`) returned HTTP `200`, `delivered: true`, delivering `CsNudge` `6b019724296c018a5b4d838e` (`daily_plan`, `localDate: "2026-11-21"`) across both `in_app` (`delivered`) and `telegram` (`sent`, `"Sent to Telegram (message #7)"`).
  - `POST /api/v1/cs-mentor/nudges/read-all` (`updatedCount: 1`) followed by `GET /api/v1/cs-mentor/nudges` confirmed `unreadNudgeCount: 0`.
- **Proof (c) — Fake-Clock Scheduled Sweep & Unit/Integration Suite (`server/test/telegramService.test.js`):**
  - Automated suite (`P2-01`..`P2-05`, `5/5` pass) verified quiet-hours suppression & awake-hour `runProactiveNudgeSweep` delivery under fake clock, feature-toggle skip (`skipped_disabled`), `4096`-char HTML-safe splitting with `APP_BASE_URL` deep link, `401`/`400`/`403`/`429 retry_after` error taxonomy, `TelegramDelivery` per-nudge idempotency, Reset Registry deletion, and zero raw token leakage in any API response or error field.
