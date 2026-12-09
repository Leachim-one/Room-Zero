# Phase R10 Report: Capacitor 9 Android Shell & Native Capabilities (`feat/mobile-parity`)

## Scope Implemented
- **Capacitor 9 Android Project (`client/capacitor.config.json`, `client/android/`)**:
  - Installed `@capacitor/core@9.1.1`, `@capacitor/cli@9.1.1`, `@capacitor/android@9.1.1` and 13 open-source native plugins (`app`, `haptics`, `keyboard`, `network`, `preferences`, `status-bar`, `local-notifications`, `push-notifications`, `geolocation`, `@capacitor-community/background-geolocation@2.0.0`, `@capacitor-community/keep-awake@8.0.1`, `@capacitor-community/privacy-screen@8.0.0`, `@capawesome/capacitor-file-picker@8.1.1`, `@capgo/capacitor-native-biometric@9.0.0`).
  - Generated `client/android/` via `npx cap add android` (`14` Android plugins detected and synced).
  - Hardened `client/android/app/src/main/AndroidManifest.xml`: `android:usesCleartextTraffic="false"`, `android:allowBackup="false"`, `roomzero://` deep link intent-filter, and required Android permissions (`ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `USE_BIOMETRIC`, `WAKE_LOCK`, `CAMERA`).
- **Platform Bridge & Native Lifecycle (`client/src/platform/`, `client/src/components/mobile/AppUnlockGate.jsx`)**:
  - Added `client/src/platform/capacitorInit.js` dynamically loading native plugins only inside `isNative()`, registering Android notification channels (`training`, `calendar`, `prayer`, `reminders`, `motivation`), and synchronizing `StatusBar` light/dark appearance.
  - Updated `client/src/platform/geolocation.js` to invoke `BackgroundGeolocation.addWatcher` (with ongoing foreground service notification `"Room Zero is tracking your run"`) when `background: true` is passed on native.
  - Created `AppUnlockGate` and mounted it inside `client/src/App.jsx` so enabled users get biometric/PIN locking on native app launch and resume from background.
- **Additive Server FCM HTTP v1 Push (`server/src/services/pushNotification.service.js`, `server/test/r10FcmPush.test.js`)**:
  - Added `isExpoPushToken`, `partitionPushDevices`, `buildFcmV1Payload`, `parseFirebaseServiceAccount`, and `getFcmAccessToken` (RS256 OAuth2 assertion using Node built-in `crypto` and `FIREBASE_SERVICE_ACCOUNT_JSON` env only).
  - Enforces Treasury Mask Mode redaction, Android channel mapping, deep-link routing payload, `PUSH_DRY_RUN=true` mock guard, and automatic `UNREGISTERED` / `INVALID_ARGUMENT` token invalidation.
  - Updated `.gitignore` to exclude `client/android/app/google-services.json`, Gradle build outputs, and keystore files, and documented `FIREBASE_SERVICE_ACCOUNT_JSON` in `server/.env.example`.

## Verification Evidence
1. **Production Build & Capacitor Sync**:
   - `npm run build:client`: Passed (`2350` modules transformed cleanly).
   - `npx cap add android` & `npx cap sync android`: Exited `0`, synced `14` Android plugins into `client/android/`.
2. **Client Unit Tests (`node --test client/test/platformAdapters.test.js client/test/liveClock.test.js client/test/p6CardioLiveRoute.test.js`)**: Passed (`11/11`).
3. **Server R10 FCM Push & R1 Parity Tests (`node --test server/test/r1DataParity.test.js server/test/r10FcmPush.test.js`)**: Passed (`4/4` FCM HTTP v1 tests + `2/2` multi-step R1 parity tests).
4. **Security Scan (`npm run security:scan`)**: Passed (`0 secrets found`).

## Physical Hardware Items (`NOT VERIFIED ON DEVICE`)
Because this Windows environment has no JDK (`java`) or `ANDROID_HOME` SDK/emulator installed, Gradle APK compilation and physical hardware behaviors remain **`NOT VERIFIED ON DEVICE`** until tested on a phone or built via the CI workflow:
- Hardware biometric prompt (`AppUnlockGate` and `TreasuryPage` lock gate).
- Android `FLAG_SECURE` screenshot/recents masking (`PrivacyScreen`).
- 30-minute locked-screen outdoor GPS walk with Foreground Service notification (`BackgroundGeolocation`).
- Background FCM push wakeup with app swiped closed, exact alarm timing, OEM battery restrictions, and WebView Stockfish/TTS latency.
