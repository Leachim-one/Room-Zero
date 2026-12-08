# Room Zero Mobile Parity Checklist

Tracks web-to-Android parity across P1 to P4 priorities (`M10`).

| Screen | Web Features | Mobile Status | Verified |
| --- | --- | --- | --- |
| **Login & App Lock** | Email/password sign-in, session persistence, logout, logout-all | Implemented (Bearer JWT + rotating refresh + Secure Store + optional biometric app lock) | Automated (`smokeRender.test.tsx`, `apiClient.test.ts`) |
| **Dashboard** | Today's Why (cycle + Send to Telegram debounce), Crucible Pressure Index + guide, Habit checklist (`bodyweight`, `chess`, `biology`), Close Day, Treasury Quick Log & monthly snapshot | Implemented (`DashboardScreen.tsx` + offline queue fallback) | Automated (`p1Screens.test.tsx`, `smokeRender.test.tsx`) |
| **Notification Settings** | Channel toggles (`Telegram`, `Push`, `Both`), quiet hours, Telegram status + test, registered Android devices + test push | Implemented (`NotificationsSettingsScreen.tsx`) | Automated (`p1Screens.test.tsx`) |
| **Body Forge** | Daily muscle focus & schedule, adaptive workout generator, easier/harder exercise swap, per-set rep/hold logging, rest timer, keep-screen-awake, RPE & progress stats | Implemented (`BodyForgeScreen.tsx`) | Automated (`p1Screens.test.tsx`) |
| **Cardio GPS Map** | Keyless OpenFreeMap vector map + OSM attribution, live GPS route tracking, distance/duration/pace HUD, keep-screen-awake, save run & history/bests | Implemented (P1 live foreground map + tracker; background foreground service hardening in Phase 4) | Automated (`p1Screens.test.tsx`) |
| **Treasury (Full P2)** | Biometric lock by default, Earned/Spent/Saved/Unallocated KPIs, Smart Quick Log w/ conflict override & learning toggle, Spending Log search & filters, Budgets & Family Goals + contributions, Grounded Advice & Reviews, Mask Mode & currency policy | Implemented (`TreasuryScreen.tsx` + offline queue fallback) | Automated (`p2Treasury.test.tsx`) |
| **Languages, CS Track, Chess, Calendar (P3)** | Languages & Igbo Studio, CS curriculum + mentor, Chess 7d/5d habit & puzzles, Calendar + Prayer/Rosary + Birthdays | Planned (Phase 3C) | Planned |
| **Reading, Drills, Ventures, Scent Guide (P4)** | Reader library, cognitive drills, Conquest ventures, Scent Lab | Planned (Phase 3D) | Planned |
