# Phase R1 Report: Foundation, Platform Adapters, Data Parity & Home Location

Date: 2026-12-09  
Branch: `feat/mobile-parity`  
Status: **COMPLETE**

---

## 1. Deliverables Implemented

1. **Legacy `mobile/` UI Frozen (`mobile/LEGACY_FREEZE.md`):**
   - Documented freeze under `LEGACY_MOBILE_UI=false` until Phase R12 retires `mobile/` cleanly.
2. **Backend Capacitor CORS + Home Location API (`server/`):**
   - `server/src/app.js`: Added `https://localhost`, `capacitor://localhost`, and `http://localhost` to CORS allowed origins.
   - `server/src/models/User.js`, `server/src/controllers/account.controller.js`, `server/src/routes/account.routes.js`: Added optional `homeLocation` schema (`city`, `lat`, `lng`, `timezone`) and `GET/PUT /api/v1/account/home-location` (additive, preserves existing user values).
3. **Platform Abstraction Layer (`client/src/platform/*.js`):**
   - Implemented web fallbacks and Capacitor native plugin bridges for `storage`, `secureStorage`, `haptics`, `keepAwake`, `geolocation`, `notifications`, `biometrics`, `filePicker`, `camera`, `share`, `network`, `appLifecycle`, `backButton`, `keyboard`, and `privacyScreen`.
   - Wired `initPlatformShell()` in `client/src/main.jsx` (`is-native`, `is-android`, `is-ios`, `is-web` body/html classes) and skipped `/sw.js` service worker inside Capacitor.
4. **Unified Client API, Native Bearer Auth & Home Location Context (`client/`):**
   - `client/src/api/apiConfig.js` & `client/src/api/axios.js`: Normalizes configured origins missing `/api/v1`, enforces HTTPS public API host on native release builds, attaches `Authorization: Bearer` from `secureStorage` when `isNative()`, and handles single-flight 401 refresh via `/auth/mobile/refresh` (web cookie auth untouched).
   - `client/src/context/AuthContext.jsx`: Supports native `/auth/mobile/login`, `/auth/mobile/logout`, and `logoutAllDevices()` (`/auth/logout-all`).
   - `client/src/context/HomeLocationContext.jsx` & `client/src/pages/SettingsPage.jsx`: Surfaced **Active API Host** (`getActiveApiHost()`) and **Home Location & Timezone** editor in Settings.
5. **Mobile Design Tokens & Shared Primitives (`client/src/index.css`, `client/src/components/mobile/`):**
   - Added safe-area CSS tokens, `100dvh`, `48px` touch targets, `overscroll-behavior-y: contain`, and `.rz-no-truncate` 2-line wrap helper.
   - Created `SegmentedTabs`, `StickyActionBar`, `Stepper`, `PullToRefresh`, `KeyboardAvoidingContainer`, `SafeArea`, `InSessionLayout`, `AnswerPad`, `CardRowTable`, `ExpandableText`, `StatusBadge`, `ProgressBar`, `ErrorState`, and dev gallery `/dev/mobile-primitives`.
   - Added Playwright phone viewports (`phone-320`, `phone-360`, `phone-390`, `phone-412`, `phone-390-font130`) in `playwright.config.js`.

---

## 2. Verification Results (Observed)

- `client/test/{platformAdapters,liveClock,p6CardioLiveRoute}.test.js`: **11/11 tests passed across 3 suites**.
- `server/test/{r1DataParity,mobileBackendPhase1}.test.js`: **8/8 tests passed across 2 suites** — verified exact equality across web cookie auth & native Bearer auth for `/state`, `/progress/summary`, `/state/crucible-index`, `/chess/profile`, `/bodyweight/stats`, `/bodyweight/progression`, `/treasury/overview?period=month`, `/drills/maths/start`, `/account/home-location`, and Capacitor CORS preflight (`https://localhost`, `capacitor://localhost`).
- `npm run build:client`: **Passed** (`vite build`).
- `node scripts/verify-r1-primitives.mjs`: **Passed** (`reports/mobile/r1_primitives/gallery_{360_dark,360_light,412_light}.png`, 0 horizontal overflow, 0 page errors).
- `npm run security:scan`: **Clean** (`1283` tracked files checked, `0` secrets found).
