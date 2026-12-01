# Room Zero — Growth Suite Architecture Audit & Integration Plan (P0)

Date: 2026-12-01  
Branch: `auto/growth-suite`

## 1. Stack & Existing Subsystems
- **Frontend**: React 18 + Vite 5 + Tailwind CSS + Lucide icons (`client/`), Warm Studio Utility v2 design tokens (`--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--bg-inset`, `--accent*`, `--border-*`). Code-splitting via `React.lazy`; `maplibre-gl` + `leaflet` already installed.
- **Backend**: Express 4 + Mongoose 8 on MongoDB Atlas (`server/`), Zod validation, `helmet`, `cors`, `cookie-parser`, `express-rate-limit`, `multer`, `web-push`, `groq-sdk`.
- **AI Gateway**: `server/src/services/aiGateway.service.js` — multi-provider failover (Groq primary + optional OpenRouter/Cerebras), circuit breakers, response dedup/caching, JSON tool-call fallback.
- **Navigation & Feature Registry**:
  - Legacy registry: `client/src/config/featureRegistry.js` + `UserFeaturePreference` model.
  - Modular registry (from prior Phases 1–3): `client/src/modules/navigation/moduleRegistry.js` & `server/src/modules/navigation/moduleRegistry.js` + `ModulePreference` collection.
  - **Discrepancy found**: Mobile bottom bar in `client/src/layouts/RootLayout.jsx` placed `More` at the end and could push `Calendar` into `More`. Must enforce `position: 'first' | 'middle' | 'last'` on BOTH desktop AND mobile (`Dashboard` first, up to 3 middle items, `More` immediately before `Calendar`, `Calendar` last).
  - **Calculator check**: No standalone Calculator page exists (only `MacroCalculatorCard` inside `/bodyweight/fuel`). Per Michael's earlier clarification and new baseline fallback, **Treasury** stays in the middle group immediately before Calendar (`placeBefore: 'calendar'`).
  - **Page naming alignment**: Update expansion labels/routes to **Ventures** (`/ventures`, alias `/conquest`), **Treasury** (`/treasury`), **Reading** (`/reading`, alias `/library`, toggleable), **Scent Guide** (`/scent-guide`, alias `/scent-lab`).
- **Reset Registry**: `server/src/config/modules.js` (`MODULE_REGISTRY`, `resetUserAccountScope`). New modules (`motivation`, `ventures`, `treasury`, `reading`, `scent_guide`) and their models must be registered here so scoped reset & Reset Everything cleanly handle them.
- **Notifications & Telegram**:
  - `server/src/services/telegramComposer.service.js` (`TELEGRAM_SOURCES`), `telegramBot.service.js` (polling + webhook with `timingSafeEqual` secret check), `telegramCoachingScheduler.service.js`, `csNotifications.service.js` (VAPID Web Push).
  - Prior Phase 2 Motivation Engine (`server/src/modules/motivation/*`) already plugs into in-app bell, VAPID push, and Telegram (`motivation` source) without altering existing CS notifications.
- **Calendar**: `client/src/pages/CalendarPage.jsx` + `server/src/services/calendar.service.js` + `calendarObservances.service.js`. Existing search bar currently filters CS ledger dates only; P5 will extend it additively with a 4-tier resolver (internal items, computed movable feasts, NG/BJ holidays, labelled external fallback).
- **Cardio**: `client/src/pages/bodyweight/CardioShell.jsx` + `CardioVectorMap.jsx` + `server/src/services/cardioRoute.service.js` + `cardioRun.service.js`. MapLibre + ORS routing + GPS filtering already exist; P6 adds opt-in Live Tracking, turn-by-turn voice cues, automatic off-route rerouting, distance alarm, and a platform-independent core module.
- **Languages (Igbo)**: `client/src/pages/LanguagesPage.jsx` + `server/src/models/IgboItem.js` + `IgboProgress.js` + `server/src/controllers/languages.controller.js` + `server/src/controllers/tts.controller.js`. P7 extends Igbo additively with Gemini speech provider, 300+ tone-marked vocabulary, deduplicated batch shadowing bank, pronunciation comparison/self-rating fallback, and Unverified badges.
- **Performance & Security Baseline**:
  - Current main client bundle `dist/assets/index-*.js` is ~632 KB gzipped (legacy pages statically imported in `App.jsx`). P10 will route-split lazy pages, add `compression`, SW precache + SWR (excluding auth/finance), offline write queue, Helmet CSP/HSTS, CSRF/cookie review, SSRF/upload/prompt-injection defences, and `SECURITY.md` + `PERFORMANCE.md`.

## 2. Discrepancies Reconciled From Prior Phases 0–3
1. Branch switched to `auto/growth-suite`; autonomous P0→P11 workflow adopted with `DECISIONS.md`, `OPEN_QUESTIONS.md`, `PROGRESS.md`, `reports/P*.md`, `MORNING_REPORT.md`.
2. Nav registry upgraded with explicit `position: 'first' | 'middle' | 'last'` + strict mobile bottom-nav layout (`Dashboard` → up to 3 middle → `More` → `Calendar`) + renamed labels (`Ventures`, `Treasury`, `Reading`, `Scent Guide`) with route redirects preserving old URLs.
3. Shared P1 security utilities (`fieldCrypto`, `safeFetch`, `uploadValidator`, `logRedactor`) + full reset-registry & notification-catalog wiring.
4. P2 Motivation Engine upgraded with encrypted Reasons Vault, Groq+fallback structured composer, banned-pattern tone validator, exhaustion tactical-retreat / 3 non-negotiables guard, chess-metaphor style, Wisdom Library (`@thepawnwise` note import), `/motivate` Telegram command, and deterministic low-mood safety pause.
5. P3 Ventures upgraded with Rebase Plan + catch-up generator, weekly capacity check, 14-chapter PDF structure (Ch 1–3 imported, Ch 4–14 "Not in source PDF" + import/AI draft), pause-and-switch confirmation, and researched Nigeria/Benin Perfume E-commerce plan. (Note: `docs/AI_META_ADS.pdf` file was not found in workspace; logged in `OPEN_QUESTIONS.md`.)

## 3. Risks & Mitigations
- **Pre-existing test failures**: 5 client tests and 13 server tests were already failing before Phase 0 (see `docs/ARCHITECTURE_AUDIT.md`). Never weaken old tests; verify zero new regressions and 100% pass on all new test suites.
- **Live notifications safety**: All runs use `TELEGRAM_DRY_RUN=true` and mocked transports; zero real Telegram or push messages sent.
- **Windows file locking & Mongoose disconnect**: Always apply edits sequentially per file; every new test calls `mongoose.disconnect()` in `after()`.
