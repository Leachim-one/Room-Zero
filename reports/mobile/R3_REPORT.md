# Phase R3 Report: Today (Dashboard)

**Date:** 2026-12-09  
**Branch:** `feat/mobile-parity`  
**Status:** Complete & Verified  

## Summary of Changes

1. **Collapsible Crucible Breakdown (`client/src/components/CrucibleIndexCard.jsx`):**
   - Kept the desktop/tablet (`md:` / `>=768px`) layout identical to baseline.
   - Added a `48px` `"Breakdown (N modules)"` disclosure toggle (`data-testid="crucible-breakdown-toggle"`) exclusively on phone (`md:hidden`) persisted in `localStorage` (`rz_crucible_breakdown_open`, collapsed by default on phone so Dashboard stays calm and readable).

2. **Dashboard Phone Enhancements & Config Ordering (`client/src/pages/DashboardPage.jsx`):**
   - Refactored top-level Dashboard blocks into `DASHBOARD_SECTIONS` (`['hero', 'focus', 'training', 'tracks', 'telemetry']`) so reordering or removing any section leaves zero broken grids or gaps (`TodaysWhyWidget` remains untouched inside `focus`).
   - Added `PullToRefresh` wrapper calling `fetchDashboardData`.
   - Added a phone-only (`md:hidden`) sticky status bar showing `Day {dayNumber} · {currentStreak}d streak` and live formatted local time using `useHomeLocation().homeLocation.timezone`.
   - Compacted hero card spacing on phone with side-by-side `48px` (`min-h-[48px]`) **Open CS Mentor** and **Close Day** actions.
   - Raised Today's Assembled Plan rows to `min-h-[56px]` with full-row tap affordance.
   - Fixed Upcoming Calendar (72h) event titles: replaced `truncate` with `break-words leading-snug` so long event titles (e.g. `"Mommy JAMES (Aunty Esther)"`) wrap cleanly instead of ellipsizing.

## Verification Evidence

- **`npm run build:client`**: Passed (`2307` modules).
- **`node scripts/verify-r3-dashboard.mjs`**: Passed:
  - Seeded an upcoming 72h birthday event (`Mommy JAMES (Aunty Esther) Celebration Reminder`).
  - Confirmed sticky bar visible at `360x800`, hidden at `1280x800`.
  - Confirmed Breakdown starts collapsed on `360px`, opens on click, persists across reload, and stays expanded unconditionally on `1280x800`.
  - Confirmed Upcoming Calendar title wraps without `text-overflow: ellipsis` (`reports/mobile/r3_dashboard/r3_dash_360_collapsed.png`, `r3_dash_360_expanded.png`, `r3_dash_390.png`, `r3_dash_desktop_1280.png`).
  - Confirmed `Open CS Mentor` button height `>= 48px` and zero horizontal overflow at `360px`.
- **`npm run security:scan`**: Clean (`1322` tracked files checked, `0` secrets found).

## Files Modified / Created
- `client/src/components/CrucibleIndexCard.jsx`
- `client/src/pages/DashboardPage.jsx`
- `scripts/verify-r3-dashboard.mjs`
- `reports/mobile/R3_REPORT.md`
- `reports/mobile/r3_dashboard/*.png`
