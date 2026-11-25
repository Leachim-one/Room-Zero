# Room Zero — Overnight Run Technical Audit (`Phase A0`)

> **Branch:** `auto/overnight-run` (baseline commit `aab5d0e`)
> **Date:** 2026-11-25 (`Africa/Lagos`)

---

## 1. Module Inventory

| Area | Backend Files | Frontend Files |
|---|---|---|
| **AI Resilience & Client** | `server/src/services/groqService.js`, `server/src/config/env.js` | No AI secrets in client |
| **CS Mentor Chat, Intent, Tools & Memory** | `server/src/services/csMentorChat.service.js`, `csMentorTools.service.js`, `csMentorContext.service.js`, `csMentorProfile.service.js`, `csStageCatalog.service.js`, `csTimeCoach.service.js`, `csProjectGate.service.js`, `csCareerCounsellor.service.js`, `server/src/config/csMentorPrompt.js`, `server/src/models/CsActiveTimer.js`, `CsMentorProfile.js`, `CsMentorThread.js`, `CsMentorMessage.js` | `client/src/pages/CSPage.jsx`, `client/src/components/cs/CsTodayStrip.jsx`, `CsMentorChatHome.jsx`, `CsBuildView.jsx`, `CsPreferencesSheet.jsx` |
| **Telegram Bot, Nudges & Routines** | `server/src/services/telegram.service.js`, `telegramBot.service.js`, `telegramComposer.service.js`, `telegramEncouragement.service.js`, `telegramRing.service.js`, `csProactiveNudges.service.js` | `client/src/components/settings/TelegramHubCard.jsx` |
| **Dashboard & Crucible Pressure** | `server/src/services/state.service.js`, `server/src/controllers/state.controller.js` | `client/src/pages/DashboardPage.jsx`, `client/src/components/PressureGauge.jsx` |
| **Cardio Location & Maps** | `server/src/services/cardioRoute.service.js`, `cardioRun.service.js` | `client/src/components/cardio/CardioShell.jsx`, `CardioLiveScreen.jsx`, `CardioVectorMap.jsx`, `client/src/utils/cardioTrackingUtils.js` |
| **Design Tokens & Global UI** | — | `client/src/index.css`, `client/tailwind.config.js`, `client/index.html`, `client/src/components/Skeleton.jsx`, `EmptyState.jsx`, `Navbar.jsx`, `AppHeader.jsx` |

---

## 2. Verified Root Causes (`M1`, `M2`, `M3`, `M4`, `M14`, `M16`)

### `M1` — Mentor Ignores Questions / Defaults to Roadmap or Agenda
1. **Project Gate False-Positive Hijack** (`server/src/services/csProjectGate.service.js:398-406`, `server/src/services/csMentorChat.service.js:550-555`, `581-587`):
   - `looksLikeProjectBuildIntent()` checks regex `(build|create|...|write|start).*(calculator|tip|grade|...)`. Asking *"give me tiny variable exercises for stage 1 instead of jumping into the Grade 8 Tip Calculator"* matches `"write"/"tip calculator"`, causing `checkProjectRequestGate` to match `l0:p:0` (`allowed: false`) and inject a refusal block instructing the LLM to deflect to generic Stage 1 lesson text rather than generating the requested exercises.
2. **Pre-Intent & Tool System-Prompt Injection Overriding Question-Answering** (`server/src/services/csMentorChat.service.js:667-720`, `737-755`, `905-910`):
   - `streamMentorReply()` has no answer-first intent classifier. When queries fail or use fast deterministic fallback (`csMentorChat.service.js:906-910`), it forces a boilerplate *"You're on JavaScript Basics I... Focus on const vs let with a 25-minute timer"* reply instead of answering the literal 5-year career question or producing small `var`/`let`/`const` exercises.

### `M2` — How Mentor Memory Works Today (Plain Explanation)
Today memory works across three loosely coupled pieces:
1. **Recent conversation window**: `csMentorChat.service.js:502-505` and `589-592` load only the last `CS_CONFIG.RECENT_MESSAGES_WINDOW` messages from the **currently open thread** — switching threads or messaging via Telegram loses conversation continuity.
2. **Per-thread rolling summary**: `csMentorContext.service.js:220-286` (`maybeUpdateRollingSummary`) compresses older turns into `thread.rollingSummary`, scoped solely to that web thread and never injected into Telegram interactions.
3. **Unstructured `memoryFacts` array**: `CsMentorProfile.memoryFacts` (capped at 80) is populated *only* if the LLM spontaneously outputs `<!--MEMORY_FACT:{...}-->` (`csMentorChat.service.js:67-87, 942-961`) or calls `save_note` (`csMentorTools.service.js:1115-1143`). There is **no** deterministic post-turn fact extractor, **no** relevance ranking/retrieval (everything dumps in or truncates), **no** UI panel to view/edit facts (only `deleteMemoryFact` at `csMentorChat.service.js:144`), and **no** shared durable store synced bidirectionally with Telegram.

### `M3` — Raw 429 Provider Error Leak & Single-Model Bottleneck
1. **Raw Technical Error Leak** (`server/src/services/csMentorChat.service.js:908`):
   - Catch block interpolates raw upstream error text directly into user-visible chat: `` `The live AI model hit a temporary limit right now (${err?.message || 'upstream pause'})...` ``.
2. **Single-Model Key Pool Only** (`server/src/services/groqService.js:56-127, 281-470, 506-550`):
   - Live query against `groq.models.list()` confirms multiple active text/tool models on the account (`openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`, `allam-2-7b`), where rate limits (RPM/TPM/TPD) are tracked **per model**. `groqService.js` only rotates keys on the exact same `featureConfig.model` instead of failing over across models/providers with circuit breakers and JSON Action Protocol fallback when a smaller fallback model lacks native tool calls.

### `M4` — Timer Reliability (All 4 Reported Incidents Verified)
1. **Strict Verb Whitelist Rejects Typos** (`server/src/services/csMentorTools.service.js:1198`):
   - `/\b(start|begin|run)\b.*\btimer\b/i` rejects `"Stat an hour timer"` on the first attempt because `"stat"` is missing from regex and has no Levenshtein typo tolerance.
2. **Word Numbers & Seconds Ignored -> Silent 25m Default** (`csMentorTools.service.js:1199-1206`, `340-347`, `442`):
   - `parse` regex only matches `(min|minute|minutes|hour|hours|hr|hrs)` with `\d+`, ignoring `"an hour"` or `"3 second"`, silently falling back to `mins = 25` (`durationMin.default(25)`).
3. **Sub-Minute Timers Rejected/Clamped at 60s Floor** (`server/src/models/CsActiveTimer.js:29`, `server/src/services/csStageCatalog.service.js:326`):
   - Both `CsActiveTimer.targetDurationSec` schema (`min: 60`) and `computeActiveTimerSnapshot` (`Math.max(60, ...)`) force sub-minute timers up to 60 seconds or fail validation!
4. **Unchecked LLM Timer Confirmation Text** (`server/src/services/csMentorChat.service.js:692-719`):
   - LLM generates free-form text confirming timer starts without rendering from the authoritative tool result or post-validating mismatched durations (`"Timer started for 3 seconds"` when a 1-minute timer was created).

### `M14` — Crucible Pressure Index Shallow Heuristic
- `client/src/pages/DashboardPage.jsx:128-140` calculates `pressureIndex = mathLevel + spellingLevel + writingLevel + csLevelNum + csQuota` on the frontend out of a hardcoded `25`, ignoring CS pace/overdue stages/tests/timers, Drills & Languages accuracy & pressure ratios, Body Forge load/recovery/consistency, Chess activity, Calendar deadlines, and Wellbeing sleep/mood recovery overrides.

### `M16` — Cardio Wrong Location (5,000m Off) & Restart Required
1. **First-Fix Blind Acceptance & Coarse Cache/IP Fix** (`client/src/components/cardio/CardioShell.jsx:251-299`):
   - Uses one-shot `navigator.geolocation.getCurrentPosition` accepting any fix regardless of `coords.accuracy` (e.g., 5,000m IP-derived fix) and with no best-fix `watchPosition` selection window.
2. **No Accuracy Threshold Gate or Re-Acquisition Controls**:
   - No `50 m` accuracy gate before starting a run, no implausible jump distance warning against last known location / route start, no persistent **`Retry location`** button (forcing page reload), no `"Set my start point on the map"`, and no in-run **`Recalibrate`** control.

---

## 3. Execution Plan (`A1`–`A10`)
- **A1**: Unified server-side `aiGateway` with multi-model failover (`openai/gpt-oss-120b` -> `qwen/qwen3.8-27b` -> `openai/gpt-oss-20b` -> `allam-2-7b` + optional env providers), circuit breaker, JSON Action Protocol fallback, `/api/v1/ai/health`, zero raw errors.
- **A2**: Answer-first intent classifier + 50-message eval suite, exact typo-tolerant timer parser (`>= 1s`, zero silent 25m default, post-validated confirmations), adaptive level/history-based sessions & rest proposals, BSc + CV builder + by-hand-vs-AI guidance, mid-learning Telegram check-ins & real verified certificates, layered unified Memory (`CsMentorMemory`) shared between web & Telegram + CRUD UI.
- **A3**: Career Navigator (Focus/Skip/Next + deterministic rubric scoring M8 11 side hustles + 5-yr scenarios + assisted pasted/PDF LinkedIn review).
- **A4**: CS Build Page world-standards upgrade (`BUILD_STANDARDS.md`, config checklists per stage tier, automated GitHub API evidence rubric, Portfolio-Readiness Meter, beginner step-by-step guidance & mentor integration).
- **A5**: Online Opportunities 4th CS page (`cs.opportunities`, OSM Overpass legitimate lead finder in Benin & Nigeria, evidence-based site audits + EN/FR outreach drafts, editable NGN/XOF pricing estimates, M8 side-hustle library, NDPA & Benin compliance docs).
- **A6**: Telegram Morning/Good Night routines, `>= 7h` observed-pattern sleep scheduler, and unified two-way bot routing across all modules with honest capability boundaries.
- **A7**: Real Crucible Pressure Index (`CRUCIBLE_INDEX.md`, registry-aware normalized 0–100 composite + recovery guardrails) and redesigned coherent Dashboard.
- **A8**: Global design-token UI refresh preserving all protected layouts.
- **A9**: Cardio `watchPosition` best-fix acquisition, 50m threshold, implausible jump warnings, `Retry location`, `Set start point on map`, and in-run `Recalibrate` + Playwright geolocation tests.
- **A10**: Full regression test run, multi-viewport/theme screenshots, and `MORNING_REPORT.md`.
