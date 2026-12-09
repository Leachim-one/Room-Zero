# Open Questions & Approved Defaults (`OPEN_QUESTIONS.md`)

Every ambiguity, discrepancy, or legacy-mobile divergence discovered during Phase R0 onward is logged here with the safest default chosen so work never stalls.

---

## 1. Old-Mobile-Only Features (Not Present on Web)

Per Part 0 and Part 10, none of these are carried over silently. Decide whether any should be added to **both** web and mobile in the future:

| Old Mobile Feature | Where Found | What It Did | Default Chosen Now |
| --- | --- | --- | --- |
| Manual `"Languages Practice"` (`biology`) habit checkbox | `mobile/src/screens/DashboardScreen.tsx:40-44` | Let user manually check/uncheck Languages today instead of auto-verifying from logged events | **Do not carry over** (keep web's auto-verification behavior) |
| `"Rolling 7-Day Discipline (Goal: 5 Distinct Days)"` & `"Mark Chess Done Today"` | `mobile/src/screens/ChessScreen.tsx:64-79, 105-148` | Showed 7 day pills and toggled `dayLog.checklist.chess` manually | **Do not carry over** |
| Tactical Puzzle `"Candidate Move"` text box + `"Submit Solved"` / `"Mark Missed"` | `mobile/src/screens/ChessScreen.tsx:159-187` | Algebraic text box instead of interactive chessboard move verification | **Do not carry over** (real board handles moves) |
| Manual Body Forge `"Rest 60s"` / `"Rest 90s"` / `"Reset"` buttons & explicit `"Awake Guard"` header toggle | `mobile/src/screens/BodyForgeScreen.tsx:307-367` | Standalone rest countdown triggers outside set completion | **Do not carry over** (web auto-starts rest on set log; Hands-Free allows only `+rest` and `skip rest`) |
| Calendar `"Rosary of the Day"` card | `mobile/src/screens/CalendarScreen.tsx:128-139` | Displayed deterministic mystery-of-the-day schedule via `shared/src/prayer/rosary.js` | **Do not carry over silently** (worth considering for web Calendar later if approved) |
| 3-Way Theme Selector (`dark` / `light` / `system`) | `mobile/src/screens/MoreScreen.tsx:22, 100` | Added OS `system` follow mode on top of `dark` and `light` | **Optional enhancement in Settings > Device & Security** (keep web TopBar `ThemeToggle` two-state `dark`/`light` unchanged) |

*(Note: Treasury `Hide` & `Lock` buttons and Notification Channels / Battery Reliability Guide / App Unlock Gate / Biometric Lock ARE explicitly requested in Parts 0, 5.8, 5.9, and R10, so those are kept inside Settings > Device & Security and Treasury.)*

---

## 2. Navigation Bar Count (6 Items vs 5-Item Mobile Guideline)

- **Observation:** Standard mobile UI guidelines prefer <=5 bottom navigation tabs, whereas the approved web mobile bar has **6** (`Today`, `CS`, `Lang`, `Body`, `More`, `Calendar`).
- **Default chosen:** Keep all **6** approved items in the exact order (`Today` first, `Calendar` last, `More` before `Calendar`), fitting comfortably at `360px` (`~60px` per slot, `11px` labels, `48px+` touch height).

---

## 3. Sign-Out Placement in Top Bar

- **Observation:** Putting an unguarded Sign-Out icon in the mobile top bar next to Theme and Settings risks accidental logouts with thumb taps, yet desktop baselines expect the top-bar icon unchanged.
- **Default chosen:** On **desktop/tablet (`>=768px`)**, keep the top bar sign-out button identical for pixel regression parity. On **phone (`<768px` / `is-native`)**, tapping Sign Out opens a **Confirm Sign Out bottom sheet / modal** (and Account settings in `Settings > Account` offers both `Sign Out This Device` and `Log Out All Devices`).

---

## 4. Drills Pressure Number (`97.7%` vs `101%` vs `100%`)

- **Observation (Part 5.10 + R0 Data Parity):** `DrillPage.jsx` / `adaptiveEngine.js:77` displays inverted pressure (`100 / timeScale`, so `1.0235 -> 97.7%`), while Dashboard `crucibleIndex.service.js:250` displays un-inverted `Math.round(avgDrillScale * 100)` (`101%`), and Dashboard `TimePressureChip` reads non-existent `state?.tracks` (`DashboardPage.jsx:260`).
- **Default chosen:** Per Part 5.10 & Part 10 ("do NOT change calculation"), keep server math untouched and verify unified mobile displays exact web values. Awaiting your approval if you later want `crucibleIndex.service.js` and `DashboardPage.jsx` aligned to `100 / timeScale`.

---

## 5. Home Location & Timezone (`Africa/Porto-Novo` vs `Africa/Lagos`)

- **Observation:** Server defaults (`env.js`, `User.js`, `shared/`) use `Africa/Porto-Novo`, while `client/src/utils/liveClock.js`, `CardioShell.jsx`, and `csConfig.js` default to `Africa/Lagos` (`6.435, 3.448`, `"Road awareness in Lagos"`). Old mobile Cardio opened on Porto-Novo (`6.4969, 2.6289`). Both timezones are fixed `UTC+1` without DST.
- **Default chosen:** Do NOT mutate stored user data. Add a single optional `homeLocation` setting (`GET/PUT /api/v1/account/home-location`) resolving to user custom setting if set, otherwise `{ city: 'Lagos', lat: 6.435, lng: 3.448, timezone: user?.timezone || 'Africa/Porto-Novo' }`, and prefer GPS when location permission is granted on Cardio.

---

## 6. Native Android Push Delivery (`Expo Push` vs Direct `FCM v1`)

- **Observation:** `server/src/services/pushNotification.service.js:234` currently posts only to `https://exp.host/--/api/v2/push/send` (`provider: 'expo'`), whereas Capacitor `@capacitor/push-notifications` returns native **FCM** device tokens (`provider: 'fcm'`).
- **Default chosen:** Keep Expo Push working intact for legacy APK compatibility AND add an additive FCM HTTP v1 branch in `pushNotification.service.js` (mocked in tests via `PUSH_DRY_RUN=true`) when `device.provider === 'fcm'`, reading Firebase service-account credentials strictly from Render server env (`FIREBASE_SERVICE_ACCOUNT_JSON`).

---

## 7. Offline Cardio Tile Caching & OpenFreeMap Usage Policy

- **Observation:** Part 5.5 asks to check whether OpenFreeMap / OSM tiles allow offline caching for the last viewed area.
- **Default chosen:** OpenFreeMap / OSM community vector tile servers discourage bulk tile scraping/pre-downloading. Rely on standard HTTP/MapLibre short-lived LRU tile cache (`~50MB`) during active session use rather than bulk pre-fetching region tiles.
