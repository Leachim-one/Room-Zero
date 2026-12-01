# Phase 0 Recon: Room Zero Treasury Overhaul

## 1. Stack, DB, Runtime & Security Boundary
- **Client**: React 18 (`client/src/`), React Router 6, Tailwind CSS (`tailwindcss` 3.4.17), `lucide-react` icons, Axios (`VITE_API_URL`), Vite 5. No third-party charting package is installed; lightweight custom SVG/CSS charts match the existing stack with zero heavy dependency additions.
- **Server**: Node.js + Express (`server/src/`), MongoDB via Mongoose (`server/src/config/db.js`), `express-rate-limit` on Treasury writes, Zod request validation, JWT httpOnly cookies.
- **Telegram Runtime**: Integrated inside Express boot (`startTelegramBotPoller` in `server/src/server.js`, webhook route `POST /api/v1/telegram/webhook` in `server/src/routes/telegram.routes.js` verifying `X-Telegram-Bot-Api-Secret-Token` via `crypto.timingSafeEqual`).
- **Bot Token Isolation**: `TELEGRAM_BOT_TOKEN` lives strictly in `server/.env` and `server/src/config/env.js`. Never exposed in `client/` or client bundles (verified in `p10SecurityIdor.test.js`).

## 2. File Locations & Current Architecture
- **Dashboard Quick Log**: [client/src/modules/treasury/TreasuryQuickAddCard.jsx](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/modules/treasury/TreasuryQuickAddCard.jsx) mounted inside [client/src/pages/DashboardPage.jsx](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/DashboardPage.jsx#L679) when `module.treasury` is enabled. Currently only shows a manual Naira input + category dropdown + note and hardcodes `direction: category === 'Income' ? 'income' : 'expense'`.
- **Treasury Page**: [client/src/modules/treasury/TreasuryPage.jsx](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/modules/treasury/TreasuryPage.jsx) (951 lines, 4 tabs):
  1. `Ledger & Capture`: Manual form, Paste Bank Alert box, basic period (`week`/`month`/`all`) + category + recipient selects, Recipient breakdown bar, flat transaction list. Missing search box, date presets/range, kind filter, day-by-day grouping, inline edit, bulk recategorise, and separate totals-by-category panel.
  2. `Budgets & Family Goals`: Monthly/weekly budget creator + progress bars, seeded Family goals cards + goal creator (missing remaining/day, 80% near-limit state, needed/month, contribution history, and add-contribution flow).
  3. `Insight & Investments`: Grounded DB advice cards (`buildGroundedAdviceCards`) + Nigerian investment reference cards (missing visual charts, trend series, real invested entries list, savings rate comparison).
  4. `Telegram /finance & Privacy`: Interactive `/finance` simulator, mask & AI privacy toggles, Nigerian bank aggregation notes, CSV/JSON export, and DELETE confirmation.
- **Server Core**:
  - Routes: [server/src/modules/treasury/treasury.routes.js](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/modules/treasury/treasury.routes.js)
  - Services: [treasury.service.js](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/modules/treasury/treasury.service.js), [treasuryAdvice.service.js](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/modules/treasury/treasuryAdvice.service.js), [treasuryParser.js](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/modules/treasury/treasuryParser.js), [treasuryTelegram.service.js](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/modules/treasury/treasuryTelegram.service.js), [treasuryScheduler.service.js](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/modules/treasury/treasuryScheduler.service.js)
  - Models: `TreasuryTransaction` (`transactions`), `TreasuryCategory` (`categories`), `TreasuryBudget` (`budgets`), `TreasuryGoal` (`goals`), `TreasuryAccount` (`accounts`), `TreasuryAdviceLog` (`treasury_advice_logs`), `TreasuryChatState` (`treasury_chat_state`).

## 3. Money Storage, Currency, Timezone & Bugs Found
- **Storage & Encryption**: `treasuryCrypto.js` delegates to `fieldCrypto.js` (`majorToMinorUnits` converts amounts to integer minor units — kobo — and encrypts as AES-256-GCM strings `enc:v1:...` in `amountEnc`, `limitEnc`, `targetEnc`, `currentEnc`). Aggregation in `treasuryAdvice.service.js` currently converts back to floats via `Number(tx.amount)`; upgrading aggregation to accumulate integer minor units prevents float drift.
- **Currencies**: `NGN` (`₦`) and `XOF` (`CFA`), formatted via `Intl` (`en-NG` / `en-US` with `tabular-nums`).
- **Timezone**: `DEFAULT_TZ` is `Africa/Porto-Novo` (UTC+1). `getUserTodayKey` uses `csClock.service.js` `getAuthoritativeNow(tz)` cleanly, EXCEPT `syncQueuedConquestIncome` uses `.toISOString().slice(0, 10)` (UTC date!). Will normalize to user local timezone.
- **Totals Bug Found**: Existing `computeTreasuryMetrics` counts `'Savings'` and `'Investment'` transactions stored with `direction: 'expense'` inside `totalExpense` ("Spent"). Separately introducing `kind` (`expense | income | investment | savings`) fixes Spent so Income, Investments, and Savings (unless `SAVINGS_COUNTS_AS_SPENDING=true`) stay excluded from Spent while feeding Goals & Investments cleanly.
- **Seed Category Gap**: Existing seeds have `'Food and transport'` and `'Investment'` (singular) alongside `'Savings'`, `'Income'`, `'Myself'`, `'Girlfriend'`, `'Good deeds'`, `'Data and airtime'`, `'Responsibilities'`, `'Others and gifts'`, `'Learning'`. Migration `010` merges Michael's requested split (`'Food and drink'`, `'Transport'`, `'Investments'`) cleanly without deleting or losing existing categories or transactions.

## 4. Plain-Language Audit: How Mask Mode & `/finance` Currently Work
- **What Mask Mode Currently Hides**: When `maskedTelegramAmounts` is `true` in `TreasuryChatState`, `/finance` replaces Naira amounts with `'₦•••'` (or `'XOF •••'`), replaces `/finance advice` bodies with a notice to open the web app, and replaces nightly/weekly scheduled summary bodies with a one-line pointer. Category names, counts, and savings percentages stay visible.
- **What `/finance` Currently Shows**:
  - When mask is OFF: exact Naira totals for today, month, week, category breakdown, and transaction confirmations (`-₦2,500 · Food and transport`).
  - When mask is ON: `'Today spent: ₦•••'`, `'This month: Spent ₦••• · Income ₦••• · Saved/Invested ₦•••'`, and `'You spent ₦••• on Girlfriend (month)'`.
- **Two Existing Bugs Found in Telegram Privacy**:
  1. `TreasuryChatState.maskedTelegramAmounts` defaults to `false` for new users (should default `true` per `TELEGRAM_MASK_DEFAULT=true`).
  2. `getTreasuryOverview()` builds `savingsPolicy` at `treasury.service.js:491` without including `maskedTelegramAmounts` or `neverSendToAi`, so the Web UI toggle button (`Telegram Mask Mode: ...`) always displayed `OFF` even when `maskedTelegramAmounts` was `true` in MongoDB!
  3. Unauthorized chats in `telegramBot.service.js:1579` currently receive a verbose reply (`'This Telegram chat is not linked to an active Room Zero account...'`) instead of being silently ignored, and `TelegramDelivery.payloadPreview` can store raw text if unmasked.

## 5. Design Tokens Reused
From `client/src/index.css` & `docs/dashboard-motivation-plan.md`:
- Spacing scale: `--sp-1..12` (`4px` / `8px` multiples, `p-5` cards, `gap-4`/`gap-5` grids).
- Card surface: `rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)]`, nested panels `rounded-[12px] bg-[var(--bg-inset)]`.
- Type scale: `--font-display`, `--font-sans`, `--font-mono` (`font-mono tabular-nums` for all money figures).
- Colors: `--accent` (`#C2410C` / dark `#E06D2B`), `--success`, `--warning`, `--danger`.

## 6. Phase 0 Backup & Baseline Metrics
- Exported live backup to `server/backups/treasury-baseline-2026-12-01.json` (gitignored) for user `6ae529f5add8afdddfa85a94` (`Oji Michael`):
  - `transactions`: **5** (`4` expense direction, `1` income direction)
  - `categories`: **11**
  - `budgets`: **0**
  - `goals`: **6**
  - `accounts`: **3**
  - `adviceLogs`: **0**
  - Minor-unit (kobo) sums by category: `Myself`: `60900000`, `Food and transport`: `25000000`, `Girlfriend`: `1000000`, `Savings`: `50000000`.
