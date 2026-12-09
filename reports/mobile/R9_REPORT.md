# Phase R9 Report: Drills, Treasury, Ventures, Reading, Scent Guide & Settings (`feat/mobile-parity`)

## Scope Implemented
- **Cognitive Drills (`client/src/pages/DrillPage.jsx`)**:
  - Replaced raw track buttons with unified `<Tabs>` (`48px` targets + `...` overflow sheet).
  - Wrapped active drill sessions in `<InSessionLayout active={isDrillActive} keepScreenOn={true}>` so bottom nav hides, screen stays awake, and Android back presses prompt before cancelling.
  - Integrated adaptive `<AnswerPad>` (`yn`, `lr`, `numeric`, plus `text` system keyboard fallback with `autoCorrect="off"`, `autoCapitalize="none"`, `spellCheck={false}`) supporting instant 1-tap `Y`/`N`/`L`/`R` submission via `handleAnswerSubmit(false, directVal)` and hiding desktop `Enter`/`Esc` hints on phone viewports. Preserved all server pressure/scoring logic untouched.
- **Treasury (`client/src/modules/treasury/TreasuryPage.jsx`, `SmartQuickLog.jsx`, `LedgerCaptureTab.jsx`)**:
  - Enabled `privacyScreen.enablePrivacyScreen()` while mounted (`disablePrivacyScreen()` on unmount).
  - Added optional native biometric lock gate (`rz_treasury_bio_lock`, via `biometrics.authenticate`) and one-tap **Hide / Show** and **Lock** header controls (`treasury-hide-toggle`, `treasury-lock-btn`).
  - Wrapped `SmartQuickLog` entry bar in `<KeyboardAvoidingContainer>` with `min-h-[48px]` touch targets and added `inputMode="decimal"` on inline edit amounts.
- **Ventures & Scent Guide (`client/src/modules/conquest/ConquestPage.jsx`, `client/src/modules/scent-lab/ScentLabPage.jsx`)**:
  - Migrated both tab bars onto the unified `<Tabs>` component (`conquest-tabs-more-btn` and `scent-tabs-more-btn`), preserving real stage counts and cards.
- **Reading (`client/src/modules/library/ReadingShelf.jsx`, `BookReader.jsx`)**:
  - Added native `filePicker.pickFile` integration on Android shell uploads while keeping web file pickers unchanged.
  - Added `Keep Screen Awake` toggle inside `BookReader` display settings (`reader-keep-awake-toggle`), acquiring/releasing `keepAwake` automatically.
- **Settings (`client/src/pages/SettingsPage.jsx`, `client/src/components/settings/DeviceSecurityCard.jsx`)**:
  - Kept tablet/desktop (`>=768px`) card layout intact while adding a 6-group phone drill-in menu (`Modules & Features`, `Telegram & Notifications`, `Voice, Units & Location`, `AI & Diagnostics`, `Device, Privacy & Battery`, `Account, Backup & Reset`) with a sticky `"All Settings"` back bar.
  - Folded in App Unlock Gate toggle, Treasury Biometric Lock toggle, 3-way Theme selector (`Dark`, `Light`, `System`), Notification Channels (`telegram`/`push`/`both`) + `"Send test notification"`, OEM Battery & Reliability Guide, `Sign Out This Device`, `Log Out All Devices`, and `Active API Host` (`diagnostics-api-host`).

## Verification Evidence
1. **Production Build (`npm run build:client`)**: Passed (`2309` modules transformed, zero errors).
2. **Playwright E2E (`node scripts/verify-r9-modules.mjs`, API `:5065`, Vite `:5185`)**:
   - `Phase R9 Modules verification PASSED.`
   - Verified active Drill session at `360x640`: bottom nav hidden, `Screen Awake` indicator active, timer + prompt + `AnswerPad` + `Cancel Drill` all visible simultaneously.
   - Verified Treasury Hide/Show masks/unmasks KPI balances cleanly, Ventures/Reading/Scent Guide render on mobile with bottom nav and unified `Tabs` overflow sheets, Settings phone drill-in shows 6 categories + `diagnostics-api-host` + OEM reliability guide, and Settings desktop `1280x800` preserves all full-width sections.
   - Visually inspected `r9_drills_active_360x640.png`, `r9_treasury_360.png`, `r9_ventures_360.png`, `r9_reading_360.png`, `r9_scent_360.png`, `r9_settings_groups_360.png`, `r9_settings_security_360.png`, and `r9_settings_desktop_1280.png`.
   - Cleaned up temporary E2E user and Atlas records on exit.
3. **Security Scan (`npm run security:scan`)**: Passed (`1335 tracked files checked, 0 secrets found`).
