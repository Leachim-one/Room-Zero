# Outdoor GPS & Native Wrapper Boundary Architecture

## 1. What the Web / PWA Layer Guarantees
Even when running purely in a mobile browser (Android Chrome or iOS Safari) or an installed White Room PWA shell, **TG8** guarantees:

1. **Zero Timer Drift Across Screen Lock or App Switching (Wall-Clock Epochs)**
   - Both `Elapsed Time` and `Moving Time` in `CardioLiveScreen` are derived exclusively from `computeWallClockTimers({ startedAtEpochMs, nowEpochMs: Date.now(), accumulatedPausedMs, activePauseStartedAtMs })`.
   - Pausing records an immutable epoch (`pauseStartedAtEpochMsRef`), and resuming folds that window into `accumulatedPausedMsRef`.
   - Returning from background/tab suspension fires `visibilitychange`, immediately snapping UI timers to true wall-clock time instead of losing ticks while `setInterval` was throttled.
2. **Active Screen Wake Lock**
   - `voiceAudioService.acquireWakeLock()` keeps the screen awake while foregrounded and automatically re-acquires `WakeLock` when returning to `document.visibilityState === 'visible'`.
3. **Checkpoint Persistence & Crash Recovery**
   - Active telemetry (`startedAtEpochMs`, paused windows, track points, splits, route geometry, mode, distance) is persisted continuously under `rz_cardio_live_checkpoint_v1` in `localStorage`.
   - If the OS reclaims the browser tab under memory pressure or the page reloads mid-run, `CardioShell` surfaces an **Interrupted Session Recovery** banner to resume with intact wall-clock timers or discard cleanly.
4. **Gap-Safe Geolocation Smoothing (`filterGpsFix`)**
   - On `visibilitychange === 'hidden'`, `lastFixRef.current` is cleared so resuming at a later road position does not register an artificial teleportation spike or falsely trigger speed gating.
   - Stationary drift (<5m jitter), coarse desktop IP fixes (`accuracy > 80m`), and impossible speed bursts (`> 8.5 m/s` running threshold) are filtered cleanly.

---

## 2. Hard OS Sandbox Boundaries (Web Browser Limitation)
Web browsers **cannot override OS background power-management limits** when the device screen is locked or the browser is minimized:

- **iOS Safari / Home-Screen Web Apps:** Suspends JavaScript execution and stops dispatching `navigator.geolocation.watchPosition` callbacks typically within seconds of locking the screen or switching apps.
- **Android Chrome (Doze / App Standby):** Throttles JS timers and halts continuous high-frequency `watchPosition` updates while screen-off to conserve battery.

Because of this OS sandbox restriction, keeping a web browser tab backgrounded during a run preserves exact **wall-clock duration**, but **intermediate GPS breadcrumb vertices while screen-off are NOT recorded** by the browser runtime unless the screen stays awake (via WakeLock).

---

## 3. Thin Native Wrapper Bridge (If Continuous Locked-Screen GPS Is Needed)
When continuous 1Hz GPS recording with the phone pocketed and screen locked is desired, White Room's architecture isolates telemetry ingestion to a single bridge point without touching Express/MongoDB or routing/stats code:

- **Recommended Shell:** Capacitor (`@capacitor-community/background-geolocation`) or a minimal React Native shell wrapping the built `client/dist` PWA.
- **Native Side Responsibility Only:**
  - Request Android `ACCESS_BACKGROUND_LOCATION` + persistent **Foreground Service notification** (or iOS `UIBackgroundModes: location` with Blue Status Bar indicator).
  - Buffer `[lat, lng, accuracy, timestamp]` fixes inside native memory/SQLite and post each fix over the WebView bridge directly into `CardioLiveScreen`'s `handleNewFix(fix)` callback (or batch flush on resume).
- **Backend Compatibility:** `POST /api/v1/cardio/runs` already accepts `startedAt`, `endedAt`, `movingTimeSec`, `elapsedTimeSec`, `distanceMeters`, `splits`, and `track` (`[{ lat, lng, timestamp }]`) — requiring **zero backend schema or controller changes**.
