# Phase R2 Report: Shell & Navigation

**Date:** 2026-12-09  
**Branch:** `feat/mobile-parity`  
**Status:** Complete & Verified  

## Summary of Changes

1. **Phone-Responsive Collapsing Top Bar (`client/src/components/AppHeader.jsx`):**
   - Added scroll-direction collapse/reveal (`-translate-y-full md:translate-y-0`) exclusively below the `768px` (`md`) breakpoint so desktop/tablet `>=768px` remains pixel-identical.
   - Added phone-only Sign-Out Confirmation `BottomSheet` (`data-testid="mobile-logout-sheet"`) with **Stay Signed In**, **Sign Out This Device**, and **Log Out All Devices** (`logoutAll()`) actions to prevent accidental single-tap sign-outs.
   - Wired `useHomeLocation()` into the account chip timezone indicator.

2. **Unified 6-Item Bottom Navigation & Routing (`client/src/layouts/RootLayout.jsx`):**
   - Preserved the exact 6-item bottom navigation order: `Today`, `CS`, `Lang`, `Body`, `More`, `Calendar` with `min-h-[48px]` touch targets and readable `11px` labels (`text-[11px]`).
   - Added automatic active route tracking (`rz_last_route_v1`) and native resume restore so killed native sessions reopen cleanly on the last screen.
   - Wired `backButton.addBackListener(...)` hierarchy (close More sheet -> close active modal/dialog -> navigate `-1` -> root tab returns to `/` -> double-tap exit toast) plus `appLifecycle.addUrlOpenListener` and `notifications.addActionListener` deep-link routing.
   - Verified Reading Library (`/reading`) and all non-session routes render the bottom nav (`body.rz-in-session` hides bottom nav when active session mode is engaged in R5/R9).
   - Verified `FeatureTogglesContext` synchronization hides disabled modules (e.g. `chess`) from both Desktop TopBar and Mobile `More sections` sheet dynamically, and restores them cleanly when re-enabled.

3. **Shared Tab Strip Standards (`client/src/components/ui/index.jsx`):**
   - Updated `Tabs` with `48px` minimum touch targets (`minHeight: 48`, `minWidth: 48`) and enabled the `"..."` overflow `BottomSheet` selector (`showOverflowTrigger = normalized.length > 3`) so phone viewports (`360px`) never truncate tab labels or trap users in horizontal clipping.

## Verification Evidence

- **`npm run build:client`**: Passed (`2307` modules built cleanly).
- **`node scripts/verify-r2-shell.mjs`**: Passed:
  - Verified exact 6-item bottom nav order at `360x800` (`Today` first, `More` fifth, `Calendar` sixth).
  - Verified zero horizontal overflow at `360px`.
  - Verified Sign-Out confirmation sheet renders cleanly without logging out accidentally (`reports/mobile/r2_shell/r2_logout_sheet_360.png`).
  - Verified Reading Library (`/reading`) renders the bottom nav (`reports/mobile/r2_shell/r2_reading_360.png`).
  - Verified `PUT /api/v1/settings/features` dynamically hides/restores Chess inside the More sheet (`reports/mobile/r2_shell/r2_more_sheet_disabled_360.png`, `r2_more_sheet_360.png`).
  - Verified `AppHeader` collapses on scroll down and reveals on scroll up at `360px`.
  - Verified Desktop `1280x800` shell layout remains intact (`reports/mobile/r2_shell/r2_desktop_1280.png`).
- **`npm run security:scan`**: Clean (`1320` tracked files checked, `0` secrets found).

## Files Modified / Created
- `client/src/components/AppHeader.jsx`
- `client/src/layouts/RootLayout.jsx`
- `client/src/components/ui/index.jsx`
- `client/src/index.css`
- `scripts/verify-r2-shell.mjs`
- `reports/mobile/r2_shell/*.png`
