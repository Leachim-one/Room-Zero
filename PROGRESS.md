# Room Zero Mobile Parity Rebuild: Progress (`PROGRESS.md`)

Branch: `feat/mobile-parity`  
Architecture: **One App, Two Shells** (Web `client/` + Capacitor Android wrapper)

| Phase | Title | Status | Report | Key Notes |
| --- | --- | --- | --- | --- |
| **R0** | Deep Audit & Baselines | `done` | `reports/mobile/R0_REPORT.md` | Inventories, parity matrix, data root causes, 36 Playwright baselines (`165de7e` base) |
| **R1** | Foundation (Adapters, Tokens, Primitives, Data Fix, Home Location) | `done` | `reports/mobile/R1_REPORT.md` | Platform adapters, bearer/cookie parity test (8/8), 13 primitives, `/dev/mobile-primitives`, `homeLocation` |
| **R2** | Shell & Navigation | `done` | `reports/mobile/R2_REPORT.md` | Collapsing phone TopBar, safe Sign-Out sheet, 6-item nav, 48px Tabs/`...` sheet, back button & deep-link wiring |
| **R3** | Today (Dashboard) | `done` | `reports/mobile/R3_REPORT.md` | Config-driven `DASHBOARD_SECTIONS`, phone sticky streak/date bar, PullToRefresh, collapsible Breakdown, non-truncating calendar titles |
| **R4** | CS Track (Mentor, Roadmap, Build, Opportunities) | `done` | `reports/mobile/R4_REPORT.md` | Full-width 360px tabs+sheet, cross-route focus timer pill, KeyboardAvoiding composer + Bearer SSE, Roadmap 48px CTAs, Opportunities labels+cancel+filePicker |
| **R5** | Body Forge (Workouts, Hands-Free, Catalogue, Cardio, Profile) | `done` | `reports/mobile/R5_REPORT.md` | Non-truncating 7 ladders & PRs, InSessionLayout + Awake, 56px stepper, visibility animation pause, privacyScreen, Cardio HomeLocation & confirm discard |
| **R6** | Chess Lab (Play, Masters, Puzzles, Learn 43, Style, History, Leaks, Review) | `done` | `reports/mobile/R6_REPORT.md` | Stockfish WASM `e2-e4` verified, keepAwake+haptics, non-shifting puzzle banner, Masters `ExpandableText`, 43-lesson `BottomSheet`, My Style sheet, mobile History cards |
| **R7** | Languages (Igbo Studio, French Dictation/Write, English, SRS) | `done` | `reports/mobile/R7_REPORT.md` | Unified `Tabs` + `...` overflow sheet, compact 1-row Play/Slow/Stop, sticky KeyboardAvoiding accent bar, dictation autocorrect off, Android TTS hint |
| **R8** | Calendar (Month/Week/Year, Observances, Reminders, Spending) | `done` | `reports/mobile/R8_REPORT.md` | Single horizontal filter strip, mobile Day Detail BottomSheet, delete confirmation sheet, bottom-sheet modals, month swipe, unified Home Location timezone |
| **R9** | Drills, Treasury, Ventures, Reading, Scent Guide, Settings | `done` | `reports/mobile/R9_REPORT.md` | Drills `InSessionLayout` + `AnswerPad` at 360x640, Treasury Hide/Lock + biometric + privacyScreen, Ventures/Scent `Tabs`, Reading Awake & filePicker, Settings 6-group mobile drill-in |
| **R10** | Native Layer (Capacitor Plugins, Foreground GPS, FCM Push, Biometrics, Guide) | `done` | `reports/mobile/R10_REPORT.md` | Capacitor 9.1.1 Android shell (`14` native plugins synced), `AppUnlockGate`, BG GPS FG service bridge, FCM HTTP v1 server push + 4 unit tests (hardware items marked `NOT VERIFIED ON DEVICE`) |
| **R11** | QA, Visual Regression, Touch/Truncation Audits, Performance | `done` | `reports/mobile/R11_REPORT.md` | 24/24 viewport/theme/130%-font checks PASSED (`maxOverflowPx: 0`, `totalTruncatedHeadings: 0`), desktop baselines intact, 40/40 unit tests pass, `client/dist` & repo secret scans clean |
| **R12** | Retire Legacy UI, Release Config, Final Docs & `MORNING_REPORT.md` | `done` | `MORNING_REPORT.md` | Legacy `mobile/` retired cleanly (`708ac25`), `.github/workflows/android-build.yml`, `docs/MOBILE.md`, `HUMAN_STEPS.md` & `MORNING_REPORT.md` complete |
