# Room Zero Android App Guide (`docs/MOBILE.md`)

## 1. Architecture: One App, Two Shells
Room Zero uses **one React UI codebase (`client/`)** rendered identically on the web browser and inside the **Capacitor 9 Android shell (`client/android/`)**, connected to the same Node/Express API (`server/`) and MongoDB Atlas database.

- **Web shell (`client/dist/` in browsers):** Uses `httpOnly` session cookies, browser notifications, and browser geolocation/wakeLock APIs.
- **Android shell (`com.roomzero.app` in `client/android/`):** Loads the same production bundle (`client/dist/`) with HTTPS scheme (`androidScheme: 'https'`), authenticates via short-lived Bearer JWT + 30-day rotating refresh tokens stored cleanly on device (`Preferences` + native bridge), and routes hardware calls through `client/src/platform/*`:
  - Biometric App Unlock Gate & Treasury Biometric Lock (`@capgo/capacitor-native-biometric`)
  - Screen Awake guard (`@capacitor-community/keep-awake`)
  - Screenshot/App-Switcher redaction on Treasury & Private Photos (`@capacitor-community/privacy-screen`)
  - Background Outdoor GPS Foreground Service (`@capacitor-community/background-geolocation`)
  - Local Alarms & Notification Channels (`@capacitor/local-notifications`) + Direct FCM Push (`@capacitor/push-notifications`)
  - Native File Picker (`@capawesome/capacitor-file-picker`)

## 2. Building the Installable APK (Zero Local Android SDK Needed)
This repo includes [`.github/workflows/android-build.yml`](../.github/workflows/android-build.yml):
1. Push your branch to GitHub (`git push origin feat/mobile-parity` or merge to `main`).
2. Open **GitHub -> Actions -> Build Room Zero Android APK -> Run workflow** (choose `debug` for personal sideloading, or `release` once keystore secrets are added).
3. Download the `room-zero-android-debug-apk` zip artifact and copy/download the `.apk` onto your Android phone.

### Optional Live Push Setup (FCM HTTP v1)
- Add your Firebase `google-services.json` locally into `client/android/app/google-services.json` (git-ignored) OR base64-encode it into GitHub Repository Secret `GOOGLE_SERVICES_JSON`:
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("google-services.json"))
  ```
- In Render Environment Variables for `server/`, set `FIREBASE_SERVICE_ACCOUNT_JSON` to your Firebase Admin SDK service-account JSON string so `server/src/services/pushNotification.service.js` sends background FCM alerts directly to Android.

### Building Locally (If Android Studio + JDK 17 Are Installed)
```powershell
npm run build:client
Push-Location client; npx cap sync android; Pop-Location
Push-Location client/android; .\gradlew.bat assembleDebug; Pop-Location
```
The built APK appears at `client/android/app/build/outputs/apk/debug/app-debug.apk`.

## 3. Installing & Updating on Your Android Phone
1. Transfer/download `app-debug.apk` to your phone and open it from your Downloads app.
2. When Android asks, allow installs from that source (browser or Files app), and tap **Install** on the normal outside-Play-Store prompt.
3. Open **Room Zero**, sign in with your normal email and password, and grant prompts when asked:
   - **Notifications:** Required for local focus timers, rest alarms, and FCM alerts.
   - **Location ("While using the app" first, then "Allow all the time"):** Required for locked-screen Cardio route tracking.
4. Open **Settings > Device, Privacy & Battery** inside the app and follow the **Make Reminders Reliable** steps for your phone brand (set Battery to *Unrestricted* and enable *Auto-start* on Tecno/Infinix/Xiaomi).

## 4. Shipping Updates
- **UI, copy, workout, Chess, Drills, Treasury, or bugfix updates (no new Capacitor plugin):** Rebuild `npm run build:client` + `npx cap sync android` + rebuild APK via GitHub Actions, then install the new APK over the existing app (keeps login & cached data intact).
- **Server-side scheduling, AI prompts, or Telegram messages:** Deploying `server/` on Render updates the phone immediately without rebuilding the APK.

## 5. Security Rules
- Never commit `.env`, `client/android/app/google-services.json`, Firebase Admin SDK JSON keys, or `.keystore`/`.jks` files.
- `client/android/app/src/main/AndroidManifest.xml` enforces `android:usesCleartextTraffic="false"` and `android:allowBackup="false"`.
- API keys (`GROQ_API_KEY`, `TELEGRAM_BOT_TOKEN`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `TREASURY_ENCRYPTION_KEY`) live exclusively on the Node server and never enter `client/dist/`.
