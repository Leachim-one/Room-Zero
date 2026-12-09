# Room Zero Mobile Parity Rebuild: Morning Report (`MORNING_REPORT.md`)

**Branch:** `feat/mobile-parity`  
**Architecture:** **One App, Two Shells** (`client/` React UI + Capacitor 9 Android shell `client/android/` sharing the exact same Node API and MongoDB Atlas database)  
**Legacy Expo UI (`mobile/`):** Retired cleanly in commit `708ac25` after verifying 100% parity matrix completion.

---

## 1. What Was Built (Phases R0 through R12)

1. **Same App, Same Database, Same Numbers (R0–R1):**
   - Diagnosed and fixed all derived-value divergences between old Expo and web (Chess Glicko rating `143` vs `400`, Body Forge XP/sessions/PRs, Dashboard operational day/events/Crucible Index, Treasury totals) by retiring duplicate mobile API wrappers and routing mobile through `client/` + `/api/v1` Bearer auth alongside cookie auth.
   - Added unified **Home Location & Timezone** (`GET/PUT /api/v1/account/home-location`) without mutating stored defaults.
2. **Global Mobile Shell & Primitives (R1–R2):**
   - Built `client/src/platform/*` adapters, `client/src/components/mobile/*` primitives, collapsing 56px phone header with safe Sign-Out `BottomSheet`, exact 6-item bottom navigation (`Today`, `CS`, `Lang`, `Body`, `More`, `Calendar`) driven by the web feature registry, unified scrollable `Tabs` + `...` overflow sheet across all multi-tab modules, Android back-button routing, and deep-link navigation listeners.
3. **Full Screen-by-Screen Mobile Parity (R3–R9):**
   - **Today (Dashboard):** Config-driven `DASHBOARD_SECTIONS`, phone sticky streak/date line, collapsible module Breakdown, 56px plan rows, non-truncating calendar titles; left `TodaysWhyWidget` untouched as requested.
   - **CS Track (Mentor, Roadmap, Opportunities):** `KeyboardAvoidingContainer` chat composer + Bearer SSE streaming, cross-route focus timer pill + local notifications, full-width 48px Roadmap CTAs, Opportunities with persistent labels and bottom-sheet pickers preserving `"Heuristic, Not Proof"`.
   - **Body Forge & Cardio:** Zero truncation across all 7 ladders & PR names, `InSessionLayout` + `KeepAwake` around Hands-Free/Manual sessions and active Cardio (zero extra buttons added on Hands-Free), 56px reps stepper, `visibilitychange` offscreen/background animation pause, `privacyScreen` on Private Photos, web MapLibre + OpenFreeMap + OSRM/Valhalla stack with native GPS/background service bridge & confirm-before-discard recovery.
   - **Chess Lab (All Tabs):** Touch play board (`touch-action: none`), single-threaded Stockfish WASM worker verified (`e2-e4`), non-shifting puzzle error banner, 15 Masters with `ExpandableText`, 43-lesson `BottomSheet` selector, My Style Recalibrate sheet, mobile stacked History cards, Game Review, Leaks.
   - **Languages:** Unified `Tabs` for Igbo Studio & French, single-row `Play / Slow / Stop` audio bar, sticky accent insertion bar above keyboard, dictation `autoCorrect/autoCapitalize/spellCheck` disabled, Android TTS install guidance, AI Igbo labeled `Unverified`.
   - **Calendar:** Single horizontal scrollable filter strip, compact 2x2 KPIs, Day Detail `BottomSheet`, bottom-sheet Event & Observances modals, delete confirmation `BottomSheet`, left/right swipe month navigation, unified Home Location timezone.
   - **Drills, Treasury, Ventures, Reading, Scent Guide, Settings:** Drills `InSessionLayout` + adaptive `AnswerPad` (`Y/N`, `L/R`, numeric, text fallback) fitting `360x640`; Treasury `privacyScreen` + biometric lock + one-tap `Hide` / `Lock` + `inputMode="decimal"`; Ventures & Scent unified `Tabs`; Reading `BookReader` Keep Screen Awake toggle + native `filePicker`; Settings 6-group phone drill-in menu (keeping desktop unchanged) with App Unlock Gate, Treasury Biometric Lock, Notification Channels + Test Alert, OEM Battery & Reliability Guide, 3-way Theme selector, `Active API Host`, `Sign Out This Device`, and `Log Out All Devices`.
4. **Native Capacitor 9 Android Layer & CI Build Pipeline (R10–R12):**
   - Installed `@capacitor/core@9.1.1`, `@capacitor/android@9.1.1`, and 14 Android plugins (`app`, `haptics`, `keyboard`, `network`, `preferences`, `status-bar`, `local-notifications`, `push-notifications`, `geolocation`, `background-geolocation@2.0.0`, `keep-awake@8.0.1`, `privacy-screen@8.0.0`, `file-picker@8.1.1`, `native-biometric@9.0.0`) cleanly synced into `client/android/`.
   - Added additive **FCM HTTP v1** push delivery in `server/src/services/pushNotification.service.js` (`FIREBASE_SERVICE_ACCOUNT_JSON` env only) with Treasury amount masking, channel IDs, deep links, and stale token cleanup.
   - Created [`.github/workflows/android-build.yml`](.github/workflows/android-build.yml) and [`docs/MOBILE.md`](docs/MOBILE.md) so you can build installable `.apk` files directly in GitHub Actions without needing Android Studio on Windows.

---

## 2. Verified Evidence (Observed Command & Test Results)

| Check | Result | Scope & Notes |
| --- | --- | --- |
| `npm run build:client` | **PASS** | Built production bundle cleanly (`2350` modules with Capacitor 9 runtime) |
| `npx cap sync android` | **PASS** | Exited `0`; synced web bundle + `14` Android plugins into `client/android/` |
| Shared Package Tests (`npm run test:shared`) | **7/7 PASS** | `shared/test/core.test.js` |
| Mobile & Parity Unit Suites | **40/40 PASS** | `platformAdapters`, `liveClock`, `p6CardioLiveRoute`, `moduleRegistry` (512 combos), `chessQ3ThemesAndMasters`, `frenchMatching`, `timePressure`, `durationEstimator`, `cardioKmMarkers`, `r1DataParity`, `r10FcmPush` |
| Phase E2E Playwright Suites (`R2`–`R9`) | **ALL PASS** | Verified Dashboard, CS Track, Body Forge, Chess/Stockfish, Languages, Calendar, Drills (`360x640`), Treasury, Ventures, Reading, Scent Guide, Settings (`TELEGRAM_DRY_RUN=true`, `PUSH_DRY_RUN=true`) |
| Phase R11 Multi-Viewport QA (`scripts/verify-r11-qa.mjs`) | **24/24 PASS** | `maxOverflowPx: 0`, `totalTruncatedHeadings: 0` across `320x640`, `360x800`, `390x844` (Light), `412x915` (130% font scale), `1280x800`, and `1440x900` |
| Built Bundle Secret Scan (`client/dist`) | **PASS** | `bundleClean: true` (zero API keys, Mongo URIs, bot tokens, or private key blocks) |
| Repo Security Scan (`npm run security:scan`) | **PASS** | `1369`+ tracked files checked, `0` secrets found |

**Honest Pre-Existing Caveats (Outside Mobile Parity Edits):**
- `client/test/` contains 4 older unmodified web guardrail tests that fail on pre-existing web refactors (`eradicateStickFigures.test.js`, `exerciseRegistry.test.js`, `featureRegistry.test.js`, `noRenderDateGuardrail.test.js`).
- `npm run lint:typography` flags 2 pre-existing untouched lines in `server/src/modules/treasury/` (`treasurySeed.data.js:21`, `treasuryAdvice.service.js:261`).

---

## 3. `NOT VERIFIED ON DEVICE` (Requires Your Physical Android Phone)

Because this Windows machine does not have JDK 17 (`java`) or Android SDK (`ANDROID_HOME`) installed, the APK was configured and synced via Capacitor CLI, while native Gradle compilation and physical hardware checks remain **`NOT VERIFIED ON DEVICE`**:
- [ ] GitHub Actions APK download & installation on your Android phone
- [ ] Biometric fingerprint/PIN prompt on App Unlock Gate and Treasury Biometric Lock
- [ ] `PrivacyScreen` (`FLAG_SECURE`) blacking out Treasury & Private Photos in Recents/screenshots
- [ ] 10–30 minute outdoor Cardio walk with screen locked + Foreground Service notification (`BackgroundGeolocation`)
- [ ] FCM push notification delivery when app is closed, tapping notification to deep-link, and exact timer alarms
- [ ] OEM battery/Autostart reliability check after 1 hour idle screen-off
- [ ] Airplane-mode offline queue + reconnect sync verification
- [ ] Physical Android WebView Stockfish WASM speed & `fr-FR` / Igbo TTS voices

---

## 4. Next Steps For You

1. **Set Secrets (Optional but Recommended for Live FCM Push & Release Builds):**
   - In **GitHub Repo -> Settings -> Secrets and variables -> Actions**, add `GOOGLE_SERVICES_JSON` (base64 of your Firebase `google-services.json`).
   - In **Render Dashboard -> Backend Env Vars**, set `FIREBASE_SERVICE_ACCOUNT_JSON` (your Firebase Admin SDK JSON string) and ensure `TELEGRAM_MODE=webhook` + `TELEGRAM_SCHEDULER_ENABLED=true`.
2. **Push & Build the APK:**
   - Push `feat/mobile-parity` (or merge to `main`) and open **Actions -> Build Room Zero Android APK -> Run workflow (`debug`)**.
   - Download `room-zero-android-debug-apk` to your Android phone, install `app-debug.apk`, sign in, and follow `HUMAN_STEPS.md` + `docs/MOBILE.md`.
