# Phase R0: Legacy `mobile/` (Expo React Native) Inventory

Audit date: 2026-12-09  
Branch: `feat/mobile-parity`  
Conclusion: `mobile/` is a separate Expo React Native TypeScript application (`com.roomzero.app`), **NOT** a Capacitor wrapper around `client/`. Per Prime Directive 1.1 and 1.2, it will be frozen (`LEGACY_MOBILE_UI=false`), its native-only capabilities ported into `client/src/platform/`, and retired in Phase R12 once 100% parity is proven.

---

## 1. Legacy Route & Screen Inventory (`mobile/app/` -> `mobile/src/screens/`)

| Route | Screen Component | Tabs / Structure | Web Equivalent & Divergence Summary |
| --- | --- | --- | --- |
| `/(auth)/login` | `LoginScreen.tsx` | Form + server card | Calls `/auth/mobile/login`; misses `/register` link |
| `/(tabs)` | `DashboardScreen.tsx` | 4-tab bar: `Dashboard`, `Training`, `Treasury`, `More` | Divergent UI: wrong Day/Crucible/Streak/Topics field names, silent `₦0` Treasury fallback, includes old-mobile-only `biology` habit toggle, misses Plan, Upcoming Calendar 72h, CS Quota card, Instructors |
| `/(tabs)/training` | `BodyForgeScreen.tsx` | 3 sub-tabs: `TODAY`, `PROGRESS`, `CARDIO` | Radical stub: plain Chest/Back/Legs/Shoulders + manual Rest 60s/90s/Reset; misses Weekly Split, Guided Hands-Free Chamber, 2D Animations/Catalogue, Skill Tree, Fuel, Wellbeing, Profile/Goals Wizard; wrong stats & progression keys |
| `/(tabs)/treasury` | `TreasuryScreen.tsx` | 4 sub-tabs: `LEDGER`, `BUDGETS`, `INSIGHT`, `PRIVACY` | Separate RN rewrite (`expenseCategories` vs `byCategory`, `goal.pct` vs `progressPct`); has native Hide/Lock biometric UX worth keeping |
| `/(tabs)/more` | `MoreScreen.tsx` | Full-width button list | Replaces web 6-item bottom nav (`Today`, `CS`, `Lang`, `Body`, `More`, `Calendar`) + `More` sheet; buries Calendar inside `More` |
| `/cardio` | `CardioMapScreen.tsx` | MapLibre + HUD + Bests | Different map stack (`@maplibre/maplibre-react-native` + OpenMapTiles on Porto-Novo vs web OpenFreeMap + Lagos/OSRM/Valhalla); lacks route planner, turns, safety shield, Road Awareness card, `Saved Routes`, and printed "Previous unfinished run discarded" |
| `/chess` | `ChessScreen.tsx` | Single vertical scroll | Severe stub: NO chessboard, NO Stockfish WASM, NO Play/Masters/Puzzles/Learn(43)/Style/History/Leaks tabs; has old-mobile-only `Rolling 7-Day Discipline` + `Mark Chess Done Today` + `Candidate Move` text box; wrong flat `/chess/profile` keys (`400`/`800` instead of `143 Elo`) |
| `/calendar` | `CalendarScreen.tsx` | Single scroll | Buried in `More`; lacks Month/Week/Year 52w grid, module filter chips, streaks/KPIs, CS ledger badges, daily spending badges, reminders panel; has old-mobile-only `Rosary of the Day` card |
| `/cs` | `CsTrackScreen.tsx` | Focus Timer + stage summary | Lacks streaming Mentor Chat, Roadmap, Build/Repo Inspector, Stage Tests, JS Sandbox, Opportunities Lead Finder |
| `/languages` | `LanguagesScreen.tsx` | `IGBO`, `FRENCH`, `ENGLISH`, `SRS` | Lacks Igbo Studio pitch contour, audio recording/TTS playback, French Story/Sentence Dictation with accent pad & normal/slow audio, French 3-word Write mode, SRS typing |
| `/reading` | `ReadingScreen.tsx` | Books list + chapter reader + generic `Back` button | Hides bottom nav; empty/broken bookshelf upload & offline EPUB/PDF rendering; lacks quizzes & AI privacy workflow |
| `/drills` | `DrillsScreen.tsx` | 4 track cards | Missing timed runner UI, adaptive pressure meter, and question-specific input pad |
| `/conquest` | `ConquestScreen.tsx` | Venture summary | Missing Meta Ads CRM pipeline, jobs/pricing, templates, playbook |
| `/scent` | `ScentGuideScreen.tsx` | Catalog list | Missing budget range board, layering combinations, gallery, authenticity guide |
| `/settings/notifications` | `NotificationsSettingsScreen.tsx` | Push master, 9-type channel matrix, quiet hours, backup alarm sync | Native-only control panel worth folding into `Settings > Device & Security` |
| `/settings/reliability` | `ReliabilityGuideScreen.tsx` | OEM brand detector + battery exemption checklist | Native-only reliability guide worth keeping & extending for Tecno/Infinix/Itel/Samsung/Xiaomi |

---

## 2. Native-Only Capabilities Worth Keeping (Port to `client/src/platform/` & Settings in R10)

1. **App Unlock Gate** (`securityStore.ts` + `_layout.tsx` `BiometricLockOverlay`): fingerprint/PIN gate on background resume.
2. **Treasury Biometric Lock** (`securityStore.ts` + `biometrics.ts`): fingerprint/PIN gate on financial views (ON by default) + manual Lock button.
3. **Awake Guard (`keepAwake.ts` / `useKeepAwakeGuard.ts`)**: screen-on lock during Workouts, Cardio, CS Focus Timer, Cognitive Drills, and Reading (with user toggle + "Screen Awake Ready" status chip).
4. **Background GPS + Android Foreground Service + Crash Recovery (`backgroundLocation.ts`)**: `ROOMZERO_BG_CARDIO_GPS` notification, `BestForNavigation`, accuracy/drift filtering, persistent raw point buffer, Resume/Discard recovery UI (never silently discard).
5. **Notification Channels, Actions, Deep Links & 48h Local Backup Alarms (`notifications.ts`)**: Android channels (`training`, `calendar`, `prayer`, `reminders`, `motivation`), `Done` & `Snooze 1h` actions, deep-link routing, `/sync/schedule` local alarm mirroring respecting quiet hours, `POST /devices` registry + per-type `TELEGRAM | PUSH | BOTH` channel matrix.
6. **Battery & OEM Alert Reliability Guide (`ReliabilityGuideScreen.tsx`)**: auto-detected Android vendor instructions + deep link to Android App Settings.
7. **Secure Token Storage + Single-Device Logout / Log Out All Devices**: hardware-backed Keystore storage (`POST /auth/mobile/login`, `/refresh`, `/logout`, `/auth/logout-all`).
8. **3-Way Theme Option (`dark` / `light` / `system`)** alongside existing web Light/Dark toggle.
9. **Offline Write Queue with Idempotency Keys (`offlineQueueStore.ts`)**.

---

## 3. Old-Mobile-Only UI Features NOT on Web (Do NOT Carry Over Silently)

Per Part 0 and Part 10, every item below is logged in `OPEN_QUESTIONS.md` and excluded unless explicitly approved for **both** web and mobile later:
1. Dashboard manual `"Languages Practice"` (`biology`) checkbox toggle (web auto-verifies Languages from `progressSummary.todayModules`).
2. Chess `"Rolling 7-Day Discipline (Goal: 5 Distinct Days)"` & `"Mark Chess Done Today"` button.
3. Chess `"Candidate Move"` algebraic text input box + `"Submit Solved"` / `"Mark Missed"` buttons.
4. Body Forge manual `"Rest 60s"` / `"Rest 90s"` / `"Reset"` buttons + explicit `"Awake Guard"` header toggle.
5. Calendar `"Rosary of the Day"` card.
6. Treasury in-app `"Hide"` values button & `"Lock"` button (evaluate in `OPEN_QUESTIONS.md` alongside Part 5.9 mention of Treasury Hide/Lock).
