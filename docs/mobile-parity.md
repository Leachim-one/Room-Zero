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
| **Languages & Igbo Studio (P3)** | Igbo speaking stats, ladder, phrase bank + quick add, French & English vocab filters, SM-2 SRS due review queue | Implemented (`LanguagesScreen.tsx` + offline queue fallback) | Automated (`p3Trackers.test.tsx`) |
| **CS Track & Focus Timer (P3)** | Server Focus Timer (start/pause/stop + Keep Screen Awake), curriculum topics progress toggle, mentor thread sync | Implemented (`CsTrackScreen.tsx` + offline queue fallback) | Automated (`p3Trackers.test.tsx`) |
| **Chess Lab (P3)** | Rolling 7-day / 5-distinct-days habit (`evaluateRollingChessHabit`), profile & rating, next tactical puzzle, games & leaks summary | Implemented (`ChessScreen.tsx`) | Automated (`p3Trackers.test.tsx`, `shared.test.js`) |
| **Calendar, Birthdays & Rosary (P3)** | Prayer & Rosary of the day (`getRosaryForDate`), upcoming 30-day schedule & birthdays, event create/delete, Catholic & public holiday observance toggles | Implemented (`CalendarScreen.tsx` + offline queue fallback) | Automated (`p3Trackers.test.tsx`, `shared.test.js`) |
| **Reading Library (P4)** | Books overview, chapter reader text, keep-screen-awake toggle, chapter completion | Implemented (`ReadingScreen.tsx`) | Automated (`p4Modules.test.tsx`) |
| **Cognitive Drills (P4)** | Maths, Working Memory, Logic & Processing Speed drills with keep-awake & score submit | Implemented (`DrillsScreen.tsx`) | Automated (`p4Modules.test.tsx`) |
| **Conquest Ventures (P4)** | Active venture track steps toggle & daily effort/outreach log | Implemented (`ConquestScreen.tsx`) | Automated (`p4Modules.test.tsx`) |
| **Scent Guide (P4)** | Searchable perfume catalog, Treasury budget check & wishlist shelf toggle | Implemented (`ScentGuideScreen.tsx`) | Automated (`p4Modules.test.tsx`) |
