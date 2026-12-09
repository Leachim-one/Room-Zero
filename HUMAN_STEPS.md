# Steps Requiring Human Action (`HUMAN_STEPS.md`)

Actions below require your accounts, credentials, local SDK tools, or physical Android phone. Everything else is automated and tested with mocks where needed.

---

## 1. Backend Production Readiness Audit (State as of Phase R0)

**Already Done in Repo & Live Infrastructure:**
- Public HTTPS API live on Render: `https://room-zero-fx3a.onrender.com` (`/health` and `/api/v1/health` return `200 OK` with `database: "connected"` and `timezone: "Africa/Porto-Novo"`).
- Hosted MongoDB Atlas database (`MONGODB_URI` on Render) with Migration 012 (`012_mobile_sync_and_push`) applied.
- Mobile Bearer auth + rotating refresh token endpoints (`/api/v1/auth/mobile/{login,refresh,logout}` and `/api/v1/auth/logout-all`) live on Render.
- Device registration (`/api/v1/devices`) and Telegram webhook endpoint (`POST /api/v1/telegram/webhook`) implemented.

**Missing / Recommended Production Hardening:**
1. **Always-On Render Plan:** Render Free instances sleep after 15 minutes of inactivity, delaying scheduled Telegram reminders and morning wake checks. Upgrading the backend Web Service to **Render Starter (~7 USD/month)** keeps all server jobs running 24/7.
2. **Telegram Webhook Mode (`TELEGRAM_MODE=webhook`):** Currently defaults to `polling`. Setting `TELEGRAM_MODE=webhook`, `APP_BASE_URL=https://room-zero-fx3a.onrender.com`, and a strong `TELEGRAM_WEBHOOK_SECRET` on Render prevents 409 polling conflicts during deploys.
3. **Render Env Var for Native FCM Push (`FIREBASE_SERVICE_ACCOUNT_JSON`):** Required before R10 push delivery can target Capacitor FCM tokens in production (currently `mobile/firebase-service-account.json` exists locally and should also be rotated in Firebase Console after testing).
4. **Render `TELEGRAM_SCHEDULER_ENABLED=true` & `MOTIVATION_SCHEDULE_ENABLED=true`:** Verify both env vars are enabled in Render Dashboard so scheduled motivation & coaching messages send automatically 24/7.

---

## 2. Local Android Build Environment (Checked in Phase R0)

Currently **not installed** on this Windows workstation:
- `java` (JDK 17+ is required by Gradle / Capacitor Android CLI to compile APKs locally) -> *Not installed*
- `ANDROID_HOME` (Android SDK + Platform Tools / Emulator) -> *Unset*

**Two ways to build APKs cleanly starting at Phase R10/R12:**
1. **Recommended (Zero local SDK required): GitHub Actions CI Workflow (added in R12):** Automatically installs JDK 17 + Android SDK in Ubuntu runners and attaches the signed debug/release `.apk` artifact for download directly to your phone.
2. **Local Windows Builds (if you want local emulator / ADB debugging):**
   - Install **Android Studio** (includes JDK 17+ and Android SDK Platform 35) and set `ANDROID_HOME`.

---

## 3. Physical Android Phone Verification Checklist (For Phase R10/R12)

*(Items marked `NOT VERIFIED ON DEVICE` in reports until you test them on your physical Android phone)*
- [ ] Cold start & biometric App Unlock Gate on hardware fingerprint/PIN.
- [ ] Treasury Biometric Lock + `FLAG_SECURE` screenshot/recents masking.
- [ ] Outdoor Cardio 30-minute locked-screen GPS test with Foreground Service notification + crash recovery check.
- [ ] Push notification delivery after swiping app closed from Recents (FCM v1) + deep-link tap routing + local alarm accuracy for focus/rest timers.
- [ ] Battery optimization & Autostart steps on your phone brand (Tecno/Infinix/Itel/Samsung/Xiaomi) + 1-hour idle test.
- [ ] Offline logging in Airplane Mode (Workout sets, Drill submit, Treasury entry, Calendar edit) -> reconnect sync verification.
- [ ] WebView Stockfish WASM speed check (Chess Play / Review / Learn) and Android TTS voices check (French dictation & Igbo playback).

---

## 4. Firebase `google-services.json` & GitHub Actions Secrets (Added in Phase R10)

To compile release/debug APKs with live FCM push notifications enabled via GitHub Actions (without committing any secrets into Git):
1. Copy your `google-services.json` locally into `client/android/app/google-services.json` (this path is explicitly git-ignored in `.gitignore`) OR base64-encode it into a GitHub Repository Secret named `GOOGLE_SERVICES_JSON`.
2. In your Render backend environment, set `FIREBASE_SERVICE_ACCOUNT_JSON` to the contents of your Firebase Admin SDK service-account JSON file so `server/src/services/pushNotification.service.js` dispatches live FCM HTTP v1 notifications to Android devices.
3. Optional release signing secrets for GitHub Actions: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Without those, the CI workflow still builds an installable signed debug APK.
