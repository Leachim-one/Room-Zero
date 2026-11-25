# Room Zero CS Track — System Architecture (`CS_SYSTEM.md`)

**System:** Room Zero — Beginner-First Chat-First CS Track & Career Mentor  
**Stack:** MongoDB Atlas / Express / React / Node (MERN, MVC), Groq LLM Tool-Calling + Fallbacks, Browser `<iframe sandbox="allow-scripts">` + Web Worker Isolation, PWA Service Worker (`sw.js`)  
**Status:** Rebuilt & Verified End-to-End Across **Phases C0–C8**

---

## 1. System Overview & Architectural Boundaries

Following the Phase C0 architectural audit (`CS_AUDIT.md`) and redesign blueprint (`CS_REDESIGN.md`), `/cs` was consolidated from a 15-tab, 25-sub-tab surface into a **3-destination, mobile-first (`>= 390px`), chat-first engineering workspace** built on four core engineering guarantees:

1. **Deterministic State vs. LLM Reasoning:** Authoritative time (`csClock.service.js`), stage unlocks & day math (`csStageCatalog.service.js`, `csStageEngine.service.js`), timers (`CsActiveTimer`), readability (`csReadability.service.js`), concept-mastery project gates (`csProjectGate.service.js`), SSRF defense (`csSsrfGuard.service.js`), test fingerprinting (`csTestFingerprint.service.js`), and notification delivery gates (`csProactiveNudges.service.js`) run strictly in deterministic server code—never delegated to ungrounded model guesses.
2. **Chat-First 3-Destination IA:** Zero nested sub-navbars inside `/cs`. The Mentor chat is the primary workspace; `Roadmap` holds the 42-stage spine, 10-part lessons, tests, and revision queue; `Build` holds concept-gated mini-projects and evidence-based Portfolio Reviews.
3. **Complete Scoped Reset & Backup Parity:** All `40` user-scoped CS & Private Life models live in one shared registry array (`CS_USER_SCOPED_MODELS` in `server/src/config/modules.js`), guaranteeing identical cleanup under scoped CS reset and full account reset while preserving the `4` global shared catalogs/caches (`CurriculumLevel`, `CsStageDefinition`, `CsLessonCache`, `CsExchangeRateCache`).
4. **Honest Boundaries:** Platform limits—client sandbox isolation boundaries, Groq free-tier rate fallbacks, unverified external URLs, zero income guarantees on career paths, and Web Push / iOS PWA / native OS alarm limitations—are stated explicitly in API metadata and UI copy.

### Directory Map (Active CS System)

```text
client/
├── public/
│   ├── manifest.webmanifest                        # Standalone PWA manifest (short_name, icons, display: standalone)
│   └── sw.js                                       # Static-shell SW (SW_VERSION = 'white-room-shell-v3'), push + badge + /cs click routing
├── src/
│   ├── pages/
│   │   ├── CSPage.jsx                              # Root /cs shell (3 views: Mentor | Roadmap | Build), Today strip, timer ticker & badge sync
│   │   └── CalendarPage.jsx                        # Canonical activity ledger & periodic summaries (/calendar, tz-safe dates)
│   ├── components/
│   │   ├── AppHeader.jsx                           # Top nav with live CS unread badge (app-cs-badge)
│   │   └── cs/
│   │       ├── CsTodayStrip.jsx                    # Persistent Stage Day X/Y, live timer pill, Next Action CTA, unread badge, Prefs button
│   │       ├── CsMentorChatHome.jsx                # Default CS home: Pinned Plan Bar, SSE chat stream, starter chips, friend-tip chip
│   │       ├── CsInlineCards.jsx                   # Interactive inline cards: plan, lesson, stage_test, timer, portfolio_review, paths_and_earning, friend_note_verdict, nudge
│   │       ├── CsMentorMessageRenderer.jsx         # GFM Markdown + Naira formatter + custom callout/steps/stats/timeline/chart blocks
│   │       ├── CsOnboardingCard.jsx                # 20-second conversational pace & goal intake -> starter PlanCard
│   │       ├── CsDiagnosticModal.jsx               # Optional non-forced 8-question placement check
│   │       ├── CsRoadmapView.jsx                   # 42-stage progressive spine grouped into 4 milestone phases + revisions + failed test logs
│   │       ├── CsTopicBreakdownDrawer.jsx          # 10-part Lesson Reader (Standard / Simpler / Deeper), sandbox example verifier, 3-question recap quiz
│   │       ├── CsStageTestModal.jsx                # Non-repeating 5-type Stage Test runner with live browser sandbox integration
│   │       ├── CsRevisionPanel.jsx                 # Targeted mini-lessons & checks unlocked per missed concept after failed test
│   │       ├── CsBuildView.jsx                     # Stage-gated mini-projects + "What Is a Portfolio?" + Tunable Standard + Evidence Review
│   │       └── CsPreferencesSheet.jsx              # Voice toggle, Sleeping Hours, Daily Cap, Reminder Slots, Mute/Unmute, Type Toggles, Push/Telegram/Email & honest limits note
│   ├── layouts/
│   │   └── RootLayout.jsx                          # Mobile bottom nav with live mobile-cs-badge
│   └── utils/
│       ├── csSandboxRunner.js                      # Opaque <iframe sandbox="allow-scripts"> + Blob Worker (2000ms timeout, null origin)
│       ├── csTimerAlarm.js                         # Foreground WebAudio chimes & Notification dispatch
│       └── csAppBadge.js                           # Badging API (setAppBadge / clearAppBadge), title badge & r0:cs-unread-nudges bus

server/
├── src/
│   ├── config/
│   │   ├── csConfig.js                             # Approved defaults (Africa/Lagos, 75% pass mark, 22:00-06:30 sleep, cap 3, 70% project gate, 8 beginner stages)
│   │   ├── csPortfolioStandard.js                  # Config-driven 4 Core + 1 Capstone standard, Horizon-1 Lean preset, 6 weighted quality bars
│   │   ├── csMentorPrompt.js                       # System prompts, Mentor vs Drill voice + Section 2B/2C rules + authoritative clock header
│   │   └── modules.js                              # CS_USER_SCOPED_MODELS (40 models) + MODULE_REGISTRY.cs + uploads cleanup
│   ├── controllers/
│   │   ├── csMentor.controller.js                  # HTTP handlers for CS routes
│   │   └── account.controller.js                   # Account export (schemaVersion '1.0' incl. csMentor bundle) & scoped reset
│   ├── routes/
│   │   └── csMentor.routes.js                      # 125 HTTP endpoints under /api/v1/cs-mentor
│   ├── seeds/
│   │   ├── curriculum.json                         # Canonical 34 levels + 1 boss (35 units, 380 topics, 76 projects)
│   │   ├── preseededBeginnerLessons.js             # 8 pre-seeded verified beginner lessons across Standard/Simpler/Deeper
│   │   └── seedCsStages.js                         # Global CsStageDefinition seeder
│   └── services/
│       ├── csClock.service.js                      # Authoritative server clock, injectable clock override, tz-safe localDate/dayDiff math
│       ├── csMentorTools.service.js                # 18 Zod-validated tool schemas + server executor + CsToolAuditLog (private redaction)
│       ├── csMentorChat.service.js                 # Bootstrap, SSE orchestration, 2-stage Groq tool calling + fallbacks, rolling summary
│       ├── csMentorContext.service.js              # Compact (~750-token) learner state snapshot & privacy filters
│       ├── csMentorSafety.service.js               # Persistent low-mood / hopelessness classifier overriding Drill Instructor harshness
│       ├── csStageCatalog.service.js               # 42-stage catalog overlay starting at s1_js_vars, stage timing, timer snapshot
│       ├── csStageEngine.service.js                # Deterministic stage state machine, overrun detection, onboarding & optional diagnostic
│       ├── csQuestionBank.service.js               # Beginner + algorithmic non-repeating question templates & generators
│       ├── csTestFingerprint.service.js            # SHA-256 normalized prompt hash + token 3-gram Jaccard (< 0.65) deduper
│       ├── csStageTest.service.js                  # Test generation, rubric & sandbox grading, FailedTestLog, RevisionTasks, ConceptMastery
│       ├── csReadability.service.js                # Flesch-Kincaid grade & word-bound verifier (Standard <= 8.0 / 700-1200w; Simpler <= 6.5)
│       ├── csLesson.service.js                     # Global CsLessonCache, in-flight dedupe, prefetch-3, Simpler/Deeper depth generator
│       ├── csProjectGate.service.js                # Concept mastery prerequisites (>= 70% + minStageOrder) & project idea gate checker
│       ├── csSsrfGuard.service.js                  # Manual redirect validation (<= 3 hops) + DNS IPv4/IPv6 private/loopback/CGNAT/IMDS blocking
│       ├── csPortfolio.service.js                  # GitHub Profile/Repo API collector, live URL probe, secret detection, deterministic checklist score
│       ├── csCareerCounsellor.service.js           # Dated AI-era assessment (5 adjacent paths, provenance, unknowns) & FriendNote evaluator
│       ├── csProactiveNudges.service.js            # Context-aware 6-type nudge engine, 4 delivery gates, 60s sweep, VAPID/alarm report
│       ├── csNotifications.service.js              # External channel dispatcher (Web Push, Telegram, Email, WhatsApp 24h/template)
│       ├── csMentorProfile.service.js              # Learner profile & Day-1 private life helpers
│       ├── csMentorLedger.service.js               # Session wrap-ups, DayLedger & periodic summaries
│       ├── csCurrency.service.js                   # Naira-first (NGN/FX) ledger & cashflow math
│       ├── csWebResearch.service.js                # Live search citation helper with explicit fallback provenance
│       └── groqService.js                          # Groq SDK integration with dedupe, backoff, TPD detection & streamChat resilience
```

---

## 2. Information Architecture & Phone-First Design (`F8`)

`/cs` exposes **strictly 3 primary destinations** and **zero nested sub-navbars**:

1. **`Mentor` (`/cs`, Default Home):** `CsTodayStrip` + `CsMentorChatHome` + `Pinned Plan Bar` (`v1..vN`) + quick starter & friend-tip chips + rich inline action cards (`PlanCard`, `LessonCard`, `StageTestCard`, `TimerCard`, `PortfolioReviewCard`, `PathsAndEarningCard`, `FriendNoteVerdictCard`, `NudgeCard`).
2. **`Roadmap` (`/cs?view=roadmap`):** Collapsible milestone spine covering all `42+` stages (`45` seeded `CsStageDefinition` documents overlayed across all `38` DB `CurriculumLevel` records, `42` from base `curriculum.json`'s `35` units, starting at `s1_js_vars`), deterministic stage badges (`Locked`, `Active Stage`, `Ready for Test`, `Revision Needed`, `Passed`, `Overdue +Nd`), topic checkoffs, inline `Explain Simply` Lesson Reader trigger, active `CsRevisionPanel`, `CsFailedTestLog` history, and non-repeating `Take Stage Test` / `Retest` CTA. Accepted `CsCurriculumOverride` topics appear inline cleanly.
3. **`Build` (`/cs?view=build`):** Stage-gated mini-projects showing exact concept mastery bars (`Need js_variables >= 70%`), interactive `"Check a Project Idea"` gate checker, `"What Is a Developer Portfolio?"` plain-English primer, tunable `4+1` vs `3` build Portfolio Standard config, and Evidence-Based GitHub Profile/Repo + Live URL Review form & history.

**Removed Surfaces & Migration Paths:** Money logs and private notes moved into Mentor chat tools (`log_progress`, `save_note` with `isPrivate: true`), while `/calendar` stays canonical for daily/periodic ledger inspection. Legacy forced Day-1 CV/LinkedIn/Cold Outreach quests are disabled for beginners and gated to advanced stages.

---

## 3. Data Model, Complete Reset Registry & Export Contract (`S1`)

### User-Scoped vs. Global Shared Collections

- **User-Scoped (`CS_USER_SCOPED_MODELS` in `server/src/config/modules.js` — `40` models):**
  - Core & Legacy CS/Life: `Progress`, `CsBuildReview`, `CsCurriculumOverride`, `CsCurriculumAudit`, `CsCurriculumSuggestion`, `CsDailySchedule`, `CsDayLedger`, `CsDecisionJournal`, `CsDirectionPlan`, `CsEntrepreneurIdea`, `CsFocusedTrackProgress`, `CsFounderBook`, `CsLedgerSummary`, `CsMentalModelEntry`, `CsMentorMessage`, `CsMentorProfile`, `CsMentorThread`, `CsMindsetSnapshot`, `CsMoneyLogEntry`, `CsNotificationLog`, `CsNotificationSetting`, `CsOpportunity`, `CsQuest`, `CsRichProject`, `CsStudySession`, `CsTopicBreakdown`, `CsWealthLadder`, `PersonalLifeEntry`.
  - Phase C1–C7 Rebuild: `CsToolAuditLog`, `CsActiveTimer`, `CsPlanVersion`, `CsStageProgress`, `CsFriendNote`, `CsNudge`, `CsStageTestAttempt`, `CsQuestionFingerprint`, `CsFailedTestLog`, `CsRevisionTask`, `CsConceptMastery`, `CsPortfolioReview`.
  - Plus `ProgressEvent ({ userId, module: 'cs' })`, `TrackState ({ userId, track: 'cs' })` reset to Stage 0 / Day 1, and filesystem directory `server/uploads/cs_builds/<userId>`.
- **Global Shared Collections (Explicitly Preserved on User Reset):**
  - `CurriculumLevel` (`35` units / `380` topics / `76` projects from `curriculum.json`), `CsStageDefinition` (`42` stages), `CsLessonCache` (shared v1 lessons), `CsExchangeRateCache` (FX rates).
- **Portable Account Export (`GET /api/v1/account/export`, `schemaVersion: '1.0'`):**
  Exports `data.csMentor` (`profile`, `stageProgress`, `planVersions`, `studySessions`, `moneyLogs`, `failedTests`, `revisionTasks`, `conceptMastery`, `portfolioReviews`, `friendNotes`, `nudges`, omitting encrypted GitHub PAT tokens).

---

## 4. Authoritative Time Truth, 18 Zod Tools & Resilience (`F3`, `F10`, `F11`, `S2`)

### 4.1 Clock Service (`csClock.service.js`)
- `getAuthoritativeNow(tz, explicitDate)` produces `{ utcIso, epochMs, timezone, localDate, localTimeHHMM, localTime12h, weekday, formattedDate, formattedFull }` (default `'Africa/Lagos'`), supporting deterministic `setClockOverride` / `resetClockOverride` in tests.
- Every Mentor chat turn injects an explicit `=== AUTHORITATIVE CURRENT TIME ===` system block and forbids guessing clock values. Frontend CS/Calendar date boundaries use `Intl.DateTimeFormat('en-CA', { timeZone })` instead of host-local/UTC string truncation.

### 4.2 Full 18 Audited Mentor Tools (`csMentorTools.service.js`)
All 18 tools validate arguments with Zod and write an audit row to `CsToolAuditLog` (`valid` | `zod_rejected`, `ok` | `error` | `gated_refusal`). Private notes (`save_note` with `isPrivate: true`) redact the payload to `[PRIVATE_NOTE_REDACTED]` in `CsToolAuditLog` and store strictly in `PersonalLifeEntry` hidden from future AI prompts.

1. `get_now` (Read)
2. `get_user_state` (Read)
3. `show_plan` (Read -> `plan` card)
4. `update_plan` (Propose only -> creates `CsPlanVersion` `status: 'proposed'` requiring explicit user Accept; never mutates live stages unapproved)
5. `start_timer` (Write -> server `CsActiveTimer` persisted across reloads, rejects concurrent running timer cleanly)
6. `stop_timer` (Write -> logs UTC-elapsed duration to `CsStudySession`, `CsStageProgress.hoursLogged`, `CsDayLedger`)
7. `pause_timer` (Write -> `pause` | `resume`)
8. `get_timer` (Read -> live elapsed/remaining snapshot)
9. `open_lesson` (Read/Cache -> `lesson` card)
10. `start_stage_test` (Write -> deterministic gate + non-repeating attempt -> `stage_test` card)
11. `assign_revision` (Write -> creates `CsRevisionTask` records)
12. `request_portfolio_review` (Read/Write -> GitHub/URL evidence check -> `portfolio_review` card)
13. `schedule_reminder` (Write -> schedules `CsNudge` -> `nudge` card)
14. `send_nudge` (Write -> delivers gated `CsNudge`)
15. `log_progress` (Write -> topic, exercise, study_note, money_cost, money_income, book)
16. `add_friend_note` (Write -> evaluates `CsFriendNote` + red flags -> `friend_note_verdict` card)
17. `propose_paths` (Read -> dated AI-era assessment + 5 adjacent paths -> `paths_and_earning` card)
18. `save_note` (Write -> memory fact or redacted `PersonalLifeEntry`)

### 4.3 Two-Stage Orchestration & Safety Guardrail
- **Resilience (`csMentorChat.service.js` + `groqService.js`):** Stage 1 runs tool selection; if native tools fail/429/TPD, falls back cleanly through structured JSON Action Protocol -> deterministic intent router for time, timer, plan, career paths, and friend-note handling. Past 16 messages, `CsMentorThread.rollingSummary` compresses older turns asynchronously on `GROQ_FAST_MODEL`.
- **Emotional Safety (`csMentorSafety.service.js`):** Deterministic distress/hopelessness detection overrides `drill_instructor` voice immediately into supportive calm `mentor` mode with reduced cognitive load and encouragement to connect with trusted people or qualified professionals.

---

## 5. Beginner-First Stages, Non-Repeating Tests, Sandbox & Lessons (`F1`, `F2`, `F4`, `F7`)

- **42+ Stage Progressive Curriculum (`45` Live Seeded Stages):** Starts **directly** at **`s1_js_vars`** (*JavaScript Basics I: Variables, Types & Strings*, `4` days / `6h`, topics `l0:t:0`, `l0:t:1`, `l0:t:4`, **0 premature projects**) followed by `s2_js_ops` (Operators & Strict Equality) and `s3_js_cond` (Conditionals — first unlock cluster for `l0:p:0`), splitting all 23 Level-0 topics across `s1`–`s8` and mapping all remaining `CurriculumLevel` + Boss units (`35` base units / `38` DB records, `>= 380` topics, `>= 76` projects total, zero discarded items).
- **Stage Lifecycle & Day Math:** `locked -> active -> ready_for_test -> testing -> passed` (or `testing -> revision -> testing` on score `< 75%`). Overdue calculation (`daysElapsed > plannedDays` in user timezone) flags encouraging Mentor check-ins without locking or punishing the learner.
- **Non-Repeating Stage Tests (`csTestFingerprint.service.js` + `csStageTest.service.js`):** Computes normalized SHA-256 + token 3-gram Jaccard similarity (`>= 0.65` rejected) across a learner's full prior `CsQuestionFingerprint` history. Server rejects empty starter code, missing/timed-out sandbox reports, gibberish explanations, and duplicate submissions. Failing creates a `CsFailedTestLog` and gates retesting until every spawned `CsRevisionTask` passes its micro-check.
- **Browser Sandbox (`client/src/utils/csSandboxRunner.js`):** Executes untrusted learner JS & hidden test cases strictly inside `<iframe sandbox="allow-scripts">` (opaque `null` origin, **no** `allow-same-origin`, CSP `default-src 'none'; connect-src 'none'`, nested Blob Web Worker with a `2000ms` termination watchdog blocking cookies, `localStorage`, parent DOM, and `fetch`).
- **Plain-Language Lessons (`csReadability.service.js` + `csLesson.service.js`):** Standard depth targets `700–1,200` words at Flesch-Kincaid Grade `<= 8.0`; `Explain Simpler` targets `<= 6.5`; `Go Deeper` expands trade-offs. All `8` starter beginner topics in `preseededBeginnerLessons.js` ship pre-verified with 10 required sections, glossary, 3-question recap quiz (capping concept mastery at `65%` until a formal Stage Test clears it past `70%`), and sandbox-verified code examples.
- **Prerequisite Project Gates (`csProjectGate.service.js`):** Enforces `minStageOrder` + `>= 70%` concept mastery (refusing e.g. *Grade & Tip Calculator* `l0:p:0` during Stage 1/65% mastery with a clear explanation of missing prerequisites and next step).

---

## 6. Portfolio System, Career Counsellor, Friend Notes & Proactive Nudges (`F5`, `F6`, `F9`, `F12`)

- **Config-Driven Portfolio & SSRF-Safe Review (`csPortfolioStandard.js`, `csSsrfGuard.service.js`, `csPortfolio.service.js`):**
  - Default **4 Core Builds** (*Clean Personal Site*, *Interactive Front-End App*, *Backend API / Integration Project*, *Full-Stack CRUD + Auth*) + **1 Real-Problem Capstone** (`5` total, `75%+` readiness bar), switchable to **Horizon-1 Lean (`3` Core Builds)** in Build settings.
  - Hardened SSRF defense validates hostnames, uses `redirect: 'manual'` across up to 3 hops, and runs DNS resolution (`dns/promises` `lookup({ all: true })`) blocking IPv4 loopback (`127.0.0.0/8`), RFC1918 private networks, CGNAT (`100.64.0.0/10`), AWS/cloud IMDS (`169.254.169.254`), IPv6 `::1`, ULA `fc00::/7`, link-local `fe80::/10`, and `::ffff:`-mapped IPv4 internal addresses before any live URL request.
  - Deterministic checklist scores 6 weighted bars (`repo_accessible`, `readme`, `live_demo`, `tests`, `clean_commits`, `case_study_ci`), fails hard on detected `.env` / leaked secrets or unreachable targets, and avoids hollow flattery.
- **Career Counsellor & Friend Notes (`csCareerCounsellor.service.js`):**
  - AI-era guidance dates every assessment (`As of YYYY-MM-DD`), tags provenance (`Live Search` vs `General Knowledge`), explicitly lists uncertainties, compares Full-Stack against `5` adjacent paths (*Cloud & DevOps*, *Cybersecurity & AppSec*, *Data Engineering*, *Applied AI Engineering*, *QA & Test Automation*) with honest earning routes and zero income guarantees.
  - Friend tips are screened directly in chat via `add_friend_note` into `ignore_red_flag` (scams/guaranteed ROI blocked from plan), `save_for_later` (too advanced for current stage), or `relevant_now` (selectively proposed via a `PlanCard`). Proactive career check-ins wait `>= 4` days on stage and honor a 14-day cooldown + user opt-out.
- **Proactive Nudge Scheduler & Controls (`csProactiveNudges.service.js`, `sw.js`, `csAppBadge.js`):**
  - Supports `6` context-aware types (`daily_plan`, `stage_overdue`, `revision_due`, `timer_checkin`, `streak_support`, `custom_reminder`) gated by **Per-Type Toggles** (`skipped_disabled`), **Mute Window** (`skipped_muted`), **Sleeping Hours `22:00–06:30`** in user timezone (`skipped_sleeping`), and **Daily Cap `3`** (`skipped_cap`).
  - Syncs `AppHeader` (`app-cs-badge`), mobile bottom nav (`mobile-cs-badge`), `CsTodayStrip` (`cs-unread-badge`), browser Badging API (`setAppBadge`/`clearAppBadge`), tab title prefix, and `sw.js` `push` / `notificationclick` navigation to `/cs`.
  - **Honest Device/Push Limits:** Server background push requires configured VAPID keys and HTTPS in production; iOS/iPadOS 16.4+ Safari requires **Share → Add to Home Screen** (`display: standalone`) before Web Push works; browsers and PWAs **cannot** set or override native Android/iOS OS Alarm Clocks or Do-Not-Disturb—Room Zero uses foreground chimes plus optional Web Push / Telegram / Email nudges alongside the user's native morning alarm.

---

## 7. `F1`–`F13` & `S1`–`S5` Defect Resolution Matrix

| Defect ID | Original Audit Failure (`CS_AUDIT.md`) | Implemented Resolution | Primary Evidence / Verified Suite |
| :---: | :--- | :--- | :--- |
| **F1** | Shallow, jargony topic breakdowns; unverified examples | 10-part lessons (`700–1200w`, FK `<= 8.0`, Simpler `<= 6.5`), glossary, 3-question quiz, sandbox-verified code examples | `csLesson.service.js`, `csReadability.service.js`, `csPhaseC4.test.js`, `cs_phase_c4.spec.js` |
| **F2** | Prerequisite-blind project assignment (*Calculator* during *Variables*) | Deterministic `csProjectGate.service.js` (`minStageOrder` + `>= 70%` concept mastery); blocks `l0:p:0` in Stage 1 / 65% mastery with safe step guidance | `csProjectGate.service.js`, `csPhaseC4.test.js` (`C4-04`), `cs_phase_c4.spec.js`, `cs_phase_c8_beginner_journey.spec.js` |
| **F3** | Wrong Mentor clock (`2:14 am` at `19:54`), UTC date leaks, blind toolless LLM | Authoritative `csClock.service.js` + prompt clock injection + `get_now` Zod tool + tz-safe `en-CA` frontend dates | `csClock.service.js`, `csPhaseC1.test.js` (`C1-01`), `cs_phase_c1.spec.js`, `cs_phase_c8_beginner_journey.spec.js` |
| **F4** | 23 topics dumped in `l0`, no beginner pacing, forced Day-1 CV/outreach quests | `42`-stage progressive catalog starting at `s1_js_vars` (`4d/6h`), zero premature projects, Day-1 starter quest auto-seeding removed | `csConfig.js`, `csStageCatalog.service.js`, `csPhaseC2.test.js` (`C2-01`) |
| **F5** | No portfolio primer, no tunable standard, repo-only review | Beginner `"What Is a Developer Portfolio?"`, config-driven `4+1` / `3`-build standard, GitHub Profile + Repo + Live URL evidence collector | `csPortfolioStandard.js`, `csPortfolio.service.js`, `csPhaseC5.test.js`, `cs_phase_c5.spec.js` |
| **F6** | AI-era career fears & alternative paths siloed in tabs | `propose_paths` tool + inline `paths_and_earning` card with dated claims, provenance, unknowns, `5` adjacent paths, zero income guarantees | `csCareerCounsellor.service.js`, `csPhaseC6.test.js` (`C6-01`, `C6-04`), `cs_phase_c6.spec.js` |
| **F7** | Missing durations, overrun detection, non-repeating tests, fail logs, revisions | `CsStageProgress` day/overrun state machine, SHA-256 + 3-gram Jaccard test dedupe, `CsFailedTestLog`, gated `CsRevisionTask`, iframe sandbox grading | `csStageEngine.service.js`, `csStageTest.service.js`, `csTestFingerprint.service.js`, `csPhaseC3.test.js`, `cs_phase_c3.spec.js` |
| **F8** | 15 top-level tabs + 25 sub-tabs cognitive overload | Collapsed strictly into `3` primary destinations (`Mentor`, `Roadmap`, `Build`) + slim `Today` strip + `CsPreferencesSheet`, zero sub-navbars | `CSPage.jsx`, `CsTodayStrip.jsx`, verified count `= 3` across `cs_phase_c1`..`c8` specs |
| **F9** | Client-only timer, no proactive chat nudges or cap/mute/snooze controls | Server-persisted `CsActiveTimer`, 6-type proactive scheduler, Sleeping Hours `22:00–06:30`, daily cap, snooze/mute/per-type toggles, nav/app badges | `csMentorTools.service.js`, `csProactiveNudges.service.js`, `csPhaseC7.test.js`, `cs_phase_c7.spec.js` |
| **F10** | No in-chat Versioned Plan Cards with Accept/Adjust approval | `CsPlanVersion` (`v1..vN`) + `PlanCard` inline/pinned bar; `update_plan` proposes only (`proposed`), mutating live stage plan strictly on user Accept | `csMentorTools.service.js`, `CsInlineCards.jsx`, `CsMentorChatHome.jsx`, `csPhaseC2.test.js`, `cs_phase_c2.spec.js` |
| **F11** | Harsh hype / missing persistent low-mood & hopelessness guardrail | Supportive Mentor default voice + `csMentorSafety.service.js` deterministic classifier overriding Drill Instructor tone safely | `csMentorSafety.service.js`, `csMentorPrompt.js`, `csPhaseC1.test.js` (`C1-05`) |
| **F12** | Friend tips required a 6-field form on a separate Gatekeeper tab | Conversational `add_friend_note` tool + `friend_note_verdict` card screening scams/stage-fit in chat & selective Plan Card proposal | `csCareerCounsellor.service.js`, `csPhaseC6.test.js` (`C6-03`), `cs_phase_c6.spec.js`, `cs_phase_c8_beginner_journey.spec.js` |
| **F13** | Layered technical debt without unified module governance | Cohesive `CS_CONFIG`, `CS_PORTFOLIO_STANDARD`, `18`-tool registry, `3`-destination UI, `CS_SYSTEM.md`, full E2E verification across C1–C8 | Entire rebuilt CS subsystem + `cs_phase_c8_beginner_journey.spec.js` |
| **S1** | Reset Registry forgot 27 CS/Life models + export omitted CS Mentor bundle | `CS_USER_SCOPED_MODELS` (`40` models) + `ProgressEvent`/`TrackState`/uploads wiped identically by CS & Everything resets; `GET /account/export` exports full `csMentor` | `modules.js`, `account.controller.js`, `csPhaseC1`..`C7` reset tests, `settingsAndReset.test.js` |
| **S2** | `streamChat` missing tool calling & Groq TPD backoff | Two-stage tool orchestration + `groqService.js` TPD fast-fail/backoff + JSON Action & deterministic intent fallbacks | `groqService.js`, `csMentorChat.service.js`, `csPhaseC1.test.js` (`C1-02`) |
| **S3** | Stale hardcoded `"357 Topics · 71 Projects"` counts | Dynamic catalog totals (`42` stages, `380` topics, `76` projects mapped 1:1 from `curriculum.json`) | `csStageCatalog.service.js`, `csPhaseC2.test.js` (`C2-01`) |
| **S4** | SSRF bypass via redirects, DNS rebinding & IPv6 ULA/loopback | Hardened `csSsrfGuard.service.js` (`redirect: 'manual'`, 3-hop validation, DNS IPv4/IPv6 loopback/private/CGNAT/IMDS/mapped blocks) | `csSsrfGuard.service.js`, `csPhaseC5.test.js` (`C5-01`), `cs_phase_c5.spec.js` |
| **S5** | 1,010-line static onboarding form | 20-second interactive `CsOnboardingCard` -> starter `PlanCard` + `CsPreferencesSheet` + optional non-forced `CsDiagnosticModal` | `CsOnboardingCard.jsx`, `CsPreferencesSheet.jsx`, `cs_phase_c2.spec.js`, `cs_phase_c8_beginner_journey.spec.js` |
