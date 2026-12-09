# Architecture & Implementation Decisions (`DECISIONS.md`)

Log of every non-obvious technical decision made across Phases R0 to R12.

---

## R0-01: Single Codebase (`client/` + Capacitor Shell) vs Legacy `mobile/` (Expo RN)
- **Decision:** Keep `client/` as the **single source of truth** for every screen, component, rule, route, and API call. Wrap the built `client/dist/` inside Capacitor Android inside `client/` (creating `client/android/` in R10). Freeze `mobile/` behind `LEGACY_MOBILE_UI=false` until 100% parity is verified, then remove `mobile/` in R12.
- **Reason:** Maintaining a parallel Expo React Native UI caused immediate drift in navigation, derived data formulas (Chess rating, Body Forge stats, Dashboard day/crucible), missing screens (Chess board + Stockfish, 2D Body Forge animations, Reading upload/reader, Drills pad), and broken UI parity. One shared client eliminates all screen/data divergence.
- **Alternative Considered:** Rewriting all 50+ React components and WASM Workers natively in React Native. Rejected because Stockfish WASM, `pdfjs-dist`, `epubjs`, MapLibre/Leaflet, and SVG 2D kinematics already work in modern Chromium Android WebViews and are impractical to duplicate reliably.

## R0-02: Tab-Strip Pattern (`SegmentedTabs` + `...` Overflow Sheet)
- **Decision:** Standardize every module tab strip (Body Forge, Chess Lab, Languages, Drills, Treasury, Ventures, Scent Guide) onto one scrollable `SegmentedTabs` primitive: active tab auto-scrolls into view with zero truncation (`whitespace-nowrap`, `min-h-[48px]`), edge fade indicators, `...` overflow button opening a `BottomSheet` listing all tabs, and `localStorage` persistence of last tab per module.
- **Reason:** Prevents clipped labels like `"Pr"`, `"PRs &"`, `"Your L"`, `"Learn"` at `360px` phone width.

## R0-03: Sign-Out Placement in Top Bar
- **Decision:** Keep the Sign-Out icon visible in the desktop/tablet header (`>=768px`) so desktop baseline screenshots remain pixel-identical. On phone widths (`<768px` or `html.is-native`), tapping the Top Bar Sign-Out icon opens a **Confirm Sign Out** bottom sheet/modal instead of immediately logging out, AND add explicit `Sign Out This Device` + `Log Out All Devices` controls inside `Settings > Account`.
- **Reason:** Eliminates accidental one-tap sign-outs from the compact 56px mobile header while preserving desktop layout unchanged.

## R0-04: Six-Item Bottom Navigation Order
- **Decision:** Preserve the 6 approved web mobile bottom-bar items (`Today`, top 3 enabled middle modules, `More`, `Calendar`) at `64px + safe-area-bottom`.
- **Reason:** Per Part 1.5 and Part 2 nav invariants (`Today` always first, `Calendar` always last, `More` before `Calendar`). Documented as a deliberate exception to the 5-item rule in `OPEN_QUESTIONS.md`.

## R0-05: Native Auth Storage & Strategy
- **Decision:** Keep `httpOnly` cookie auth untouched on web (`withCredentials: true`). When `isNative()` is true inside Capacitor, authenticate via existing `POST /api/v1/auth/mobile/login`, attach `Authorization: Bearer <accessToken>` in `client/src/api/axios.js`, rotate 30-day refresh tokens via `POST /api/v1/auth/mobile/refresh`, and store tokens in native Keystore-backed secure storage (`platform/secureStorage.js`, never plain `localStorage`).
- **Reason:** Cross-site cookies (`https://localhost` or `capacitor://localhost` -> `https://room-zero-fx3a.onrender.com`) are blocked or flushed unreliably by Android WebView SQLite/SameSite rules, whereas Bearer tokens + single-flight refresh work identically everywhere.

## R0-06: Legacy `mobile/` Freeze Policy (`LEGACY_MOBILE_UI=false`)
- **Decision:** Document freeze in `mobile/LEGACY_FREEZE.md`, allow no new feature commits inside `mobile/`, and delete `mobile/` only in Phase R12 once `PARITY_MATRIX.md` shows 100% parity.

## R0-07: Verified Capacitor Package Shortlist (Queried from npm 2026-12-09)
- Core / CLI / Android: `@capacitor/core@9.1.1`, `@capacitor/cli@9.1.1`, `@capacitor/android@9.1.1`
- Official plugins: `@capacitor/app@9.0.2`, `@capacitor/haptics@9.0.0`, `@capacitor/keyboard@9.0.0`, `@capacitor/status-bar@9.0.2`, `@capacitor/splash-screen@9.0.2`, `@capacitor/geolocation@9.0.0`, `@capacitor/local-notifications@9.0.0`, `@capacitor/push-notifications@9.0.2`, `@capacitor/network@9.0.2`, `@capacitor/preferences@9.0.2`, `@capacitor/share@9.0.2`, `@capacitor/camera@9.0.0`, `@capacitor/filesystem@9.0.0`
- Community / Native capability plugins: `@capacitor-community/keep-awake@8.0.1`, `@capacitor-community/background-geolocation@2.0.0`, `@capawesome-team/capacitor-android-foreground-service@8.1.0`, `@capacitor-community/privacy-screen@8.0.0`, `@capgo/capacitor-native-biometric@9.0.0`, `@capawesome/capacitor-file-picker@8.1.1` (note: check peer dependency compatibility between Capacitor 8 community plugins and Capacitor 9 core during R10 install; pin Capacitor 8 or 9 consistently if needed).
- **Reason:** Open-source Capacitor official + active community plugins avoid paid Ionic Enterprise SDKs.


## 4. Dashboard Card Order Configuration (`DASHBOARD_SECTIONS`)
- **Decision:** Keep the current default section sequence (`['hero', 'focus', 'training', 'tracks', 'telemetry']`) exported as `DASHBOARD_SECTIONS` inside `DashboardPage.jsx` without changing card order in R3, while rendering via keyed lookup (`sectionNodes[key]`) so any future pending Dashboard reorder or `TodaysWhyWidget` removal drops cleanly without grid gaps.
- **Reason:** Part 5.2 specifies keeping desktop/web elements and order unless logged behind a flag.

## R10-01: Installed Capacitor 9 Packages & Peer Compatibility
- **Decision:** Installed `@capacitor/core@9.1.1`, `@capacitor/cli@9.1.1`, `@capacitor/android@9.1.1` with `@capacitor/app@9.0.2`, `@capacitor/haptics@9.0.0`, `@capacitor/keyboard@9.0.0`, `@capacitor/network@9.0.2`, `@capacitor/preferences@9.0.2`, `@capacitor/status-bar@9.0.2`, `@capacitor/local-notifications@9.0.0`, `@capacitor/push-notifications@9.0.2`, `@capacitor/geolocation@9.0.0`, `@capacitor-community/background-geolocation@2.0.0`, `@capacitor-community/keep-awake@8.0.1`, `@capacitor-community/privacy-screen@8.0.0`, `@capawesome/capacitor-file-picker@8.1.1`, and `@capgo/capacitor-native-biometric@9.0.0`.
- **Reason:** All selected plugins declare `peerDependencies.@capacitor/core` compatible with `9.1.1` (`>=8.0.0`, `>=9.0.0`, or `^9.x`), giving full Android native APIs with zero peer conflicts or paid SDKs.
- **Alternative Considered:** `@capawesome-team/capacitor-android-foreground-service@8.1.0`; avoided separate dependency because `@capacitor-community/background-geolocation@2.0.0` natively manages the Android foreground location service notification directly (`backgroundTitle` / `backgroundMessage`) and officially declares `>=9.0.0`.
