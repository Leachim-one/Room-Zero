# Installing Room Zero on Your Android Phone (No Play Store Account Required)

This guide explains every step in plain language. You do **not** need Android Studio, a Mac, or a Google Play Developer account. Expo Application Services (EAS) compiles your Android `.apk` installer file in the cloud and gives you a QR code to install it straight onto your phone.

---

## 1. What Tools Are Used (Plain-Language Overview)

- **EAS Cloud Build (`eas-cli`):** Builds your React Native code and native Android libraries (MapLibre maps, Foreground Service GPS, Android push notifications, fingerprint lock) into a downloadable `.apk` file on Expo's servers.
- **Firebase Cloud Messaging (FCM v1):** Google's free push delivery relay that lets Expo Push wake up your Android phone with pop-up notifications when Room Zero is closed.
- **`expo-updates` (Over-The-Air Updates):** Lets you ship JavaScript UI fixes or screen updates directly to your installed app without downloading a new APK every time.

---

## 2. One-Time Account & Credential Setup (~15 Minutes)

### Step A: Create a Free Expo Account and Link the Project
1. Sign up for a free account at `https://expo.dev`.
2. Open PowerShell in the `mobile/` folder of this repository and log in:
   ```powershell
   cd "c:\Users\ojiom\Desktop\White Room\mobile"
   npx eas-cli login
   ```
3. Initialize EAS for this repository (creates an EAS Project ID linked to `com.roomzero.app`):
   ```powershell
   npx eas-cli init
   ```
4. Copy the Project ID UUID shown by `eas init` (or run `npx eas-cli project:info`) and set it in your PowerShell session before building, or save it in `mobile/.env`:
   ```env
   EXPO_PUBLIC_EAS_PROJECT_ID=your-eas-project-uuid
   EXPO_PUBLIC_API_URL=https://room-zero-fx3a.onrender.com/api/v1
   ```
   *(Never commit `mobile/.env` to git. It is already listed in `mobile/.gitignore`.)*

### Step B: Set Up Free Firebase Push Credentials (FCM v1)
1. Go to the Firebase Console (`https://console.firebase.google.com`) and create a free project named **Room Zero**.
2. Click **Add app** > choose **Android** > enter package name **`com.roomzero.app`** (exact match required).
3. Download **`google-services.json`** and save it to:
   `c:\Users\ojiom\Desktop\White Room\mobile\google-services.json`
   *(This file is git-ignored automatically. `mobile/app.config.ts` detects it whenever it exists.)*
4. In Firebase Console > **Project Settings** > **Service accounts**, click **Generate new private key** to download the Firebase Admin JSON key. Keep this file private on your computer.
5. Upload that FCM v1 key once to Expo EAS so Expo Push can deliver pop-up alerts to Android:
   ```powershell
   npx eas-cli credentials -p android
   ```
   Choose **preview** (or **production**) > **Google Service Account Key for FCM V1** > select the downloaded JSON key file.

### Step C: Keep the Backend Always Awake
- Production API URL configured in `mobile/eas.json`: `https://room-zero-fx3a.onrender.com/api/v1`
- Check health anytime in your browser: `https://room-zero-fx3a.onrender.com/health`
- Reminder: On Render's Free plan, the server sleeps after 15 minutes of inactivity, which delays scheduled Telegram messages and morning reminders until a request wakes it up. Upgrading the Render web service to **Render Starter** (~7 USD/month) keeps all 7 schedulers awake 24/7. See [hosting-and-security.md](hosting-and-security.md).

---

## 3. Build Your Android APK File

Run this command from the repository root (`c:\Users\ojiom\Desktop\White Room`):

```powershell
npm --prefix mobile run build:preview
```

What happens next:
1. EAS asks whether to generate a new Android Keystore for signing your APK. Choose **Yes** (Expo stores it securely in your EAS account).
2. EAS uploads the project cleanly, builds the native Android APK in the cloud (usually 10 to 15 minutes), and prints a build URL plus a **QR code** in your terminal.

---

## 4. Install the APK on Your Android Phone

1. Open your phone camera (or any QR scanner) and scan the QR code from your terminal, OR open the Expo build link in Chrome on your phone and tap **Download** to download `room-zero.apk`.
2. Open the downloaded `.apk` file from Chrome's Downloads or your Files app.
3. **Allow unknown apps prompt:** Android will say *"For your security, your phone currently isn't allowed to install unknown apps from this source."* Tap **Settings** > turn ON **Allow from this source** for Chrome/Files > go back and tap **Install**.
4. **Google Play Protect prompt:** If Play Protect asks to scan the app or says *"Unrecognized app"*, tap **Install anyway** (or **More details > Install anyway**). This warning appears for any personal APK not published to Google Play.

---

## 5. First-Run Phone Permissions (Exact Order)

Once installed, open **Room Zero** on your phone:
1. **Sign In:** Sign in with the same email and password you use on the web app. Both apps share the exact same MongoDB database through the Node API.
2. **Pop-up Notifications:** Tap **Allow** when Android asks for notification permission.
3. **Outdoor Cardio GPS:** Open **Training > Cardio Map** and tap **Start Outdoor Run**.
   - First allow **"While using the app"** location permission.
   - When the background location prompt opens Android Settings, choose **"Allow all the time"** so your GPS route continues tracking while your phone screen is locked in your pocket.
4. **Phone Battery Reliability:** Open **More > Battery & Reliability Guide** inside the app and follow the 3 steps shown for your phone brand (Samsung, Xiaomi/Redmi, Tecno/Infinix, Oppo/Realme, Vivo, or Standard Android), then tap **Open Android App Settings** and set Battery to **Unrestricted**.
5. **Test Notifications:** Open **More > Notification & Push Settings** and tap **Register This Phone**, **Test Android Push**, **Test Telegram**, and **Sync 48h Backup Alarms**.

---

## 6. Shipping Future Updates Without Rebuilding Everything

### Fast Over-The-Air (OTA) JS Updates
Whenever you only change screens, text, styles, hooks, sync logic, or TypeScript files (without adding new native Expo plugins or changing Android permissions):

```powershell
npm --prefix mobile run update:preview
```

Your phone downloads the update automatically the next time you launch and restart Room Zero. No APK download or reinstall needed.

### When You MUST Build a New APK (`npm --prefix mobile run build:preview`)
Rebuild the APK when any of these change:
- You upgrade the Expo SDK version or React Native version.
- You install a new native package in `mobile/package.json`.
- You modify Android permissions, `app.config.ts` plugins, app icon, splash screen, or `versionCode`.

### Versioning & Rollback
- Before a new APK release, increment `android.versionCode` (e.g. `1` to `2`) and `version` (e.g. `"1.0.0"` to `"1.0.1"`) in [`mobile/app.config.ts`](../mobile/app.config.ts).
- **To roll back an OTA update:** Run `npx eas-cli update:republish` from `mobile/` and pick the previous working update group ID.
- **To roll back a native APK:** Download any older APK build from your Expo dashboard (`https://expo.dev`) and reinstall it on your phone.

---

## 7. Real-Device Verification Checklist (Phase 8)

Run through these 9 checks with your phone in hand once the APK is installed:

1. **Two-way sync (`M1`, `M2`, `M8`, `M10`):** Log an expense or workout on Android and confirm it appears immediately on the web app (`https://room-zero-five.vercel.app`); edit on web and pull down or reopen Android to confirm it updates.
2. **Airplane-mode offline queue (`M1`):** Turn on Airplane Mode, log a quick expense and toggle a habit on Android, verify the **Pending offline sync** banner shows queued items, turn Wi-Fi/mobile data back on, and verify each item syncs once without duplicates (`Idempotency-Key`).
3. **Biometric lock (`M10`):** Open the **Treasury** tab and confirm fingerprint/PIN prompt appears by default.
4. **Keep-Awake (`M3`):** Start a workout timer or cardio run, leave the phone untouched for 2 minutes, and verify the screen stays awake with the **Screen Awake ON** badge.
5. **10-minute locked-screen cardio walk (`M4`, `M5`):** Start an outdoor cardio run, lock the screen, put the phone in your pocket for 10 minutes, unlock it, verify the MapLibre route polyline and distance recorded continuously, and save the run to MongoDB.
6. **Closed-app Telegram & Push notifications (`M6`, `M7`):** Swipe Room Zero closed from Android Recents, lock your screen, and trigger a reminder or scheduled window. Verify both Telegram (for Telegram/Both types) and Room Zero pop-up notification arrive without duplicate Room Zero push buzzes.
7. **Deep-link taps & quick actions (`M7`):** Tap a workout or calendar push notification and confirm Room Zero opens directly on that screen. Test **Snooze 1h** and **Mark Done** from the notification shade.
8. **1-hour idle battery check (`M5`, `M6`):** Leave the app idle for 1 hour (with no active cardio run) and verify Android Battery Usage shows minimal background drain (`< 2%`).
9. **Treasury Mask Mode lock-screen privacy (`M7`):** Enable Treasury Mask Mode in settings, send a Treasury test notification while the screen is locked, and confirm **zero money amounts** appear on the lock screen.
