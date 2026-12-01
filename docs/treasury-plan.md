# Implementation Plan: Treasury Overhaul (T1–T10)

| Req | Requirement Summary | Deliverables | Automated Verification |
|---|---|---|---|
| **T1** | Improve overall Treasury UI across desktop & mobile (`360/768/1280/1920`) | `TreasuryPage.jsx`, 4 modular tab components, shared tokens, `prefers-reduced-motion` | Playwright layout audit (`0` horizontal overflow, `>= 44px` targets), BEFORE/AFTER screenshots, copy dash lint |
| **T2** | Improve Ledger & Capture UI | `LedgerCaptureTab.jsx`, Capture + Summary + Totals + Spending Log hierarchy, inline & bulk edit, Undo | React & API integration tests + AFTER screenshots |
| **T3** | Improve Budgets & Family Goals UI | `BudgetsGoalsTab.jsx`, remaining/day math, 80% near-limit state, goal ring, needed/month, contribution history | Unit & API tests covering thresholds (`<80%`, `>=80%`, `>100%`), `remainingPerDay`, `neededPerMonth` |
| **T4** | Improve Insight & Investments UI | `InsightsInvestmentsTab.jsx`, category bar/donut, daily/weekly/monthly trend charts, 3–5 rule-based insights, investments breakdown | Data invariant & chart-source verification tests (zero fabricated market returns) |
| **T5** | Smart Quick Log detects `expense`, `income`, `investment`, `savings` | `SmartQuickLog.jsx`, `TreasuryQuickAddCard.jsx` (with Earned/Spent/Invested tile), `treasuryParser.js` | 80+ phrase parser test + UI + API tests |
| **T6** | Smart Quick Log detects all 10 seed categories & never guesses blindly | `TreasuryCategory` overhaul, Migration `010`, `TreasuryParserRule`, low-confidence top-3 picker, learned rule CRUD | Low-confidence ambiguity test + learning rule override + idempotency double-submit test |
| **T7** | Spending Log search + filters (date presets/custom, kind, category, min/max, sort, day-by-day vs flat, URL query) | `GET /api/v1/treasury/transactions` filter support + `LedgerCaptureTab.jsx` filter bar & URL sync | Combined filter tests, timezone `23:30 UTC` day test, `10,000`-entry filter performance test |
| **T8** | Totals-by-category panel stays stable while filtering (`TOTALS_FOLLOW_FILTER=false`) | Separate `"Showing N of M entries, total X"` strip + immutable period totals panel + tap-to-filter | Totals invariant test proving category totals stay unchanged under search/date filters |
| **T9** | Clear Telegram `/finance` & privacy (default mask ON, `Reveal` button, auto re-mask timer & startup sweep, `/mask on|off|status`, `/finance show|hide`) | `treasuryMoneyFormatter.js`, `TreasuryTelegramReveal.model.js`, `telegram.service.js` `editMessageText`, `treasuryTelegram.service.js`, `README.md` | Regex amount-leak scan across all masked outputs, Reveal + restart sweep test, silent unauthorized ignore test, bundle secret scan |
| **T10** | Telegram bot logging uses identical shared parser & interactive clarification buttons | Shared `parseEntry()` wired in `treasuryTelegram.service.js` + `fin:pick:` callback learning | Bot logging & low-confidence clarification round-trip tests |

## Phase Execution Order
- **Phase 0**: Baseline JSON export backup, BEFORE screenshots (`360/768/1280/1920`), `docs/treasury-recon.md`, `docs/treasury-plan.md`.
- **Phase 1**: Env config, Models, Migration `010`, Minor-unit exact metrics, Shared `parseEntry` parser, API endpoints.
- **Phase 2**: `SmartQuickLog.jsx` & `TreasuryQuickAddCard.jsx` dashboard tile upgrade.
- **Phase 3**: `LedgerCaptureTab.jsx` (Summary strip, Totals-by-category panel, Spending Log search/filters/day-by-day/bulk edit/URL persistence).
- **Phase 4 & 5**: `BudgetsGoalsTab.jsx`, `InsightsInvestmentsTab.jsx`, `TelegramPrivacyTab.jsx`, and `TreasuryPage.jsx`.
- **Phase 6**: Central money formatter, Mask ON default, `Reveal` + `Hide now` + persisted auto re-mask + startup sweep, shared bot parser + inline clarification, unauthorized chat silent ignore, log sanitization, `README.md`.
- **Phase 7**: Comprehensive tests (`treasuryOverhaulSuite.test.js`), typography lint update, AFTER screenshots, regression suite.
- **Phase 8**: Live verification (`@Onwubiko_bot`) — paused one item at a time for Michael's approval.
