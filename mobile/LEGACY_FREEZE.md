# Legacy Mobile UI Freeze (`LEGACY_MOBILE_UI=false`)

Per Phase R0 (`DECISIONS.md` R0-01 & R0-06) and Prime Directive 1.2:

- The standalone Expo React Native UI in `mobile/` is **FROZEN** (`LEGACY_MOBILE_UI=false`).
- Do **NOT** add new screens, features, or bug fixes to `mobile/`.
- The unified mobile experience lives inside `client/` (wrapped cleanly by Capacitor Android in R10).
- Native-only capabilities from `mobile/` (App Unlock Gate, Treasury Biometric Lock, Keep-Awake Guard, Background GPS Foreground Service, Push Channels + Actions + 48h Backup Alarms, OEM Battery Guide, Hardware Logout-All) are being ported into `client/src/platform/` and shared components.
- This folder remains intact strictly as reference until `PARITY_MATRIX.md` reaches 100% parity and Phase R12 removes it in a dedicated revertible commit.
