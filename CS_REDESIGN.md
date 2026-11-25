# Room Zero CS Track — Beginner-First Redesign Architecture (Phase C0)

**Date:** 2026-11-19  
**System:** Room Zero (MERN + MVC + MongoDB Atlas + Groq + Sandboxed Browser Execution)  
**Design Principles:** Beginner Lens · Deterministic State vs LLM Reasoning · Chat-First 3-Destination IA · Zero Data Loss · Verified Primary-Source Guarantees  
**Status:** Approved & Locked for Phased Build (Phase C1 Active)

> **Approved User Decisions (Locked 2026-11-19):**
> 1. **Money Log & Private Life Access:** Handle purely via Mentor chat (`log_progress`, `save_note` with `isPrivate: true`); keep `/calendar` syncing quietly without adding clutter drawers/tabs on `/cs`.
> 2. **Starting Stage:** Begin directly at **JavaScript Variables (`s1_js_vars`, 4 days / 6h)** — do NOT insert `s0_web` / `s1_tools` prelude stages ahead of JS Variables.
> 3. **Sleeping Hours & Defaults:** Name quiet hours **"Sleeping Hours"** defaulting to **`22:00–06:30`** (`Africa/Lagos`), Stage Test pass mark **`75%`**, daily nudge cap **`3`**.
> 4. **Portfolio Standard:** Config-driven 2-tier standard: **Core Tangible Portfolio (`4` builds: Clean Personal Site, Interactive Front-End App, Backend/API Project, Full-Stack CRUD + Auth)** + **Capstone Tier (`+1` Real-Problem Solver = `5` total)** with README, live demo, tests, clean commits, and short case study checks.
> 5. **Phone-First & Channels:** Build mobile-first (`390px`), keep optional **Telegram Bot & Email** adapters in the Preferences sheet alongside In-App Chat + App Badge + PWA Web Push, and document web/PWA OS hardware alarm limitations honestly.

---

## (a) Information Architecture (Chat-First, 3 Primary Destinations, Zero Nested Sub-Navs)

To eliminate [`CSPage.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/CSPage.jsx)'s **15 top-level tabs and 25 nested sub-tabs**, the CS Track `/cs` collapses into **exactly 3 primary destinations** (`Mentor`, `Roadmap`, `Build`) with **zero nested sub-navbars**. A single unified `Today` strip sits persistently at the top on desktop and mobile (`>= 390px`), matching Room Zero's existing `font-mono` / `font-sans` slate-and-sky design tokens.

### Destination Evaluation & Design

| Destination | Role | What Lives Here | Beginner Check |
| :--- | :--- | :--- | :--- |
| **`Mentor`** (`/cs`, **Default Home**) | The AI Career Mentor **IS** the workspace | 1. **Slim `Today` Strip:** Active Stage + `Day X of Y` (or amber `Overdue +Nd`), Live Timer pill (`MM:SS`, Pause/Stop), Primary Next Action button, unread nudge badge, & compact gear icon opening a lightweight **Preferences Sheet** (timezone, quiet hours/nudge controls, Mentor vs Drill Instructor voice toggle, optional diagnostic launch).<br>2. **Streaming Chat Stream:** Renders prose markdown + **Inline Interactive Cards** (`PlanCard` [Accept/Adjust + version], `LessonCard`, `StageTestCard`, `TimerCard`, `PortfolioReviewCard`, `PathsAndEarningCard`, `FriendNoteVerdictCard`, `NudgeCard`).<br>3. **Quick-Reply Chips + Conversational Onboarding:** Guided 5-turn onboarding + optional non-forced diagnostic ending with the first `PlanCard`. | **Knows what to do next immediately.** Single chat + clear next button; zero forms dumped on Day 1. |
| **`Roadmap`** (`/cs?view=roadmap`) | Clear beginner-first stage progression & lessons | Single vertical **Stage Spine** grouped by collapsible milestones (*Beginner Foundations -> Core Full-Stack -> Level Up & Specialize -> Career & Capstone*). Each stage shows deterministic state (`Locked`, `Active`, `Ready for Test`, `Testing`, `Revision`, `Passed` + `Overdue`), `Day X/Y`, `Hours logged / Planned hours`, ordered topics (click opens full plain-language **Lesson Reader** with `Explain Simpler`, `Go Deeper`, verified runnable examples, 3 exercises, quiz & glossary), active **Revision Tasks**, and one primary button (`Accept & Start`, `Open Lesson`, `Take Stage Test`, `Retest`). Accepted `CsCurriculumOverride` topics appear inline cleanly. | **Zero nested tabs.** Beginner sees where they are, why locked stages wait, and exactly how many days remain. |
| **`Build`** (`/cs?view=build`) | Stage-gated mini-projects & Portfolio system | Two clean vertically stacked sections (no sub-tabs):<br>1. **Stage Mini-Projects (Prerequisite-Gated):** Unlocked projects vs locked projects showing exact missing concepts + mastery % (`Need Variables >= 70%, Conditionals >= 70%`).<br>2. **Portfolio Guide, Standard & Review:** `"What Is a Portfolio?"` beginner explainer -> config-driven **Portfolio Standard Progress** (5 required project archetypes + 5 engineering quality checks) -> **Evidence-Based Review Form** (GitHub profile OR repo URL + live deployed URL + notes/screenshots -> deterministic checklist score + honest `PortfolioReviewCard`). | **Explains what a portfolio is first**, refuses impossible projects kindly (`No calculator while learning variables`), and gives honest evidence-backed reviews. |

### After Navigation Diagram

```mermaid
flowchart TD
    CS["/cs (CS Track Shell)"] --> STRIP["Slim Today Strip (Stage Day X/Y | Active Timer | Next Action | Badge | Settings Sheet)"]
    STRIP --> MENTOR["1. Mentor (Default Home - Chat-First)"]
    STRIP --> ROADMAP["2. Roadmap (Stage Spine & Lessons)"]
    STRIP --> BUILD["3. Build (Gated Projects & Portfolio)"]

    MENTOR --> CARDS["Inline Cards (PlanCard / LessonCard / TestCard / TimerCard / PortfolioCard / PathsCard / FriendNoteCard / NudgeCard)"]
    MENTOR --> ONBOARD["Conversational Onboarding + Optional Diagnostic -> PlanCard #1"]
    MENTOR --> VOICE["Mentor / Drill Toggle + Safety Guardrail"]

    ROADMAP --> STAGES["43 Stages (Beginner Prelude s0-s9 -> Curriculum Levels s10-s42)"]
    STAGES --> LESSON["Plain-Language Lesson Reader (Grade <= 8, Glossary, Sandboxed Runner)"]
    STAGES --> TEST["Unique Stage Test -> Pass Unlock OR FailedTestLog + RevisionTasks"]

    BUILD --> PROJ["Prerequisite-Gated Stage Mini-Projects"]
    BUILD --> PORT["What Is Portfolio + Config Standard (5 Types) + Evidence Review"]
```

### Mapping Table: `"Old Page or Feature -> New Place or Mentor Tool"`

| Old Tab / Component / Endpoint | New Place / Mentor Tool | User Data / Behavior Guarantee |
| :--- | :--- | :--- |
| `CSPage` Header, `Today's Mission`, `Pace Insights` | **`Today` Strip** + `Mentor` (`get_user_state`) + `Roadmap` | Replaced self-tick checkoffs with stage-gated progress & time counting |
| `CSPage` Curriculum Tabs (`Core`/`Level Up`/`Specialize`/`Career`/`Boss`) | **`Roadmap`** (Stage Spine mapping 100% of `curriculum.json` 380 topics) | Zero topics removed; existing `Progress` migrates to `CsStageProgress` |
| `ProjectBlueprintGallery` + legacy `ProjectReviewModal` | **`Build`** (Stage-Gated Projects + `CsPortfolioReview`) | Consolidated into one Evidence-Based Review flow; existing checkoffs migrated |
| `CsMentorDrawer` + `CsMentorMessageRenderer` | **`Mentor` (Default Home)** + extended card renderers | Multi-thread + primary continuous thread + streaming + tool calling |
| `CsTopicBreakdownDrawer` | **`Mentor` (`open_lesson`) + `Roadmap` Lesson Reader** | Upgraded to 700–1,200w ~Grade 8 + glossary + sandbox-verified code |
| `Direction & Audit` -> Direction (`3 Horizons`) | **`Mentor` (`propose_paths`, `update_plan`)** -> `PathsAndEarningCard` / `PlanCard` | No separate tab needed; existing `CsDirectionPlan` preserved |
| `Direction & Audit` -> Curriculum Audit (`Accept/Reject`) | **`Mentor` (`update_plan`) -> `PlanCard` + `Roadmap`** | Explicit Accept/Reject confirmation preserved; `CsCurriculumOverride` preserved |
| `Gatekeeper` (Friend Idea Form) | **`Mentor` (`add_friend_note`) -> `FriendNoteVerdictCard`** | Paste in natural language inside chat; Red-flag screen + selective plan integration |
| `Focus & Coach` (`Plan Day`, `Timer`, `Early Exit`, `Pattern Coach`) | **`Mentor` (`start_timer`, `pause_timer`, `stop_timer`, `get_timer`, `update_plan`) + `Today` Strip** | Server-persisted `CsActiveTimer` + `CsStudySession` + `/calendar` sync kept intact |
| `Builds & Quests` -> Rich Projects & Build Verifier | **`Build` + `Mentor` (`request_portfolio_review`)** | Accepts GitHub profile OR repo + live URL + uploads; Stage gates enforced |
| `Builds & Quests` -> Starter Career Quests | **Late-Stage Suggestions in `Mentor`/`Build`** | Never forced on Day-1 beginners; existing quests preserved in archive |
| `Lock-In Alerts` (`CsNotificationsPanel`) | **`Mentor` Chat Nudges + App Badge + Preferences Sheet + Web Push** | In-chat delivery, quiet hours `22:00–06:30`, daily cap, snooze, mute, per-type toggles |
| `Command & Mindset`, `Entrepreneur Incubator`, `Investing/Cloud/AI Paths` | **`Mentor` (`propose_paths`, `save_note`, supportive encouragement)** | All guidance delivered naturally in conversation & `PathsAndEarningCard` |
| `Ladder, Books & Models`, `Money Log (₦)`, `Profile & Life`, `Progress Ledger` | **`Mentor` (`log_progress`, `save_note`, `get_user_state`) + `/calendar` (Ledger) + Preferences/Privacy Sheet** | Full Naira/FX, private life (`isPrivate: true`), books, and `/calendar` Day Ledger kept intact |

---

## (b) Unified Data Model & Complete Reset Registry

### 1. Preserved & Extended Existing Collections

- `CurriculumLevel` (global seed catalog — **untouched**, remains source of truth for all 35 levels / 380 topics / 76 projects).
- `CsMentorProfile` — extend with `activeStageId`, `voicePreference` (`'mentor' | 'drill_instructor'`), `diagnosticCompletedAt`, `diagnosticSummary`, `activeThreadId`, `lowMoodSupportFlaggedAt`.
- `CsMentorThread` — add `isPrimary: Boolean`, `rollingSummary: String`, `summarizedUpToMessageId: ObjectId`, `lastSummarizedAt: Date`.
- `CsMentorMessage` — add `cards: [Mixed]` (structured card snapshots persisted with messages), `toolCalls: [{ toolName, callId, status, summary }]`, `nudgeId: ObjectId`, `voiceUsed: String`.
- `CsStudySession` — add `stageId: String`, `timerId: ObjectId`, `source: 'chat_tool' | 'ui_strip' | 'manual'`.
- `CsNotificationSetting` — update default `quietHoursStart: '22:00'`, `quietHoursEnd: '06:30'`; add `dailyCap: Number` (default `3`), `mutedUntil: Date`, `snoozedUntil: Date`, `perTypeToggles: { daily_plan, stage_overdue, revision_due, timer_checkin, streak_support }`.
- `Progress`, `TrackState`, `DayLog`, `ProgressEvent`, `CsDayLedger`, `CsMoneyLogEntry`, `CsExchangeRateCache`, `PersonalLifeEntry`, `CsCurriculumOverride`, `CsDecisionJournal`, `CsOpportunity`, `CsWealthLadder`, `CsBuildReview`, `CsRichProject`, `CsDirectionPlan`, `CsQuest`, `CsFounderBook`, `CsMentalModelEntry`, `CsFocusedTrackProgress` — **all preserved cleanly for migration & `/calendar` compatibility.**

### 2. New Collections

| Model Name | Primary Key / Unique Indexes | Key Schema Fields |
| :--- | :--- | :--- |
| **`CsStageDefinition`** *(Global Catalog)* | `unique: stageId`, `index: order` | `stageId`, `order`, `phase` (`beginner` \| `core` \| `levelup` \| `specialize` \| `career` \| `boss`), `title`, `plainSummary`, `plannedDays`, `plannedHours`, `prerequisiteStageIds[]`, `conceptTags[]`, `curriculumRefs: [{ levelId, topicIds[], projectIds[] }]`, `objectives[]`, `testSpec: { passMarkPct, questionCount, countsByType, timeoutMin }`, `allowedMiniProjectIds[]` |
| **`CsStageProgress`** *(User)* | `unique: { userId, stageId }`, `index: { userId, status }` | `userId`, `stageId`, `status` (`locked` \| `active` \| `ready_for_test` \| `testing` \| `revision` \| `passed`), `plannedDays`, `startedAt` (UTC), `startedLocalDate` (`YYYY-MM-DD`), `passedAt`, `hoursLogged`, `completedTopicIds[]`, `overdueFlag`, `overdueNotifiedAt`, `unlockedByDiagnostic: Boolean`, `planVersionId` |
| **`CsPlanVersion`** *(User)* | `unique: { userId, version }` | `userId`, `version`, `status` (`proposed` \| `accepted` \| `superseded` \| `rejected`), `summary`, `dailyHours`, `scheduleConstraints`, `stagesSnapshot: [{ stageId, title, plannedDays, startLocalDate, targetEndLocalDate }]`, `nextAction`, `sourceThreadId`, `acceptedAt` |
| **`CsActiveTimer`** *(User)* | `unique: { userId }` *(one active timer per user)* | `userId`, `stageId`, `topicId`, `projectId`, `mode` (`learning` \| `building` \| `review`), `label`, `status` (`running` \| `paused`), `startedAt` (UTC Date), `pausedAt`, `pausedAccumMs`, `targetDurationSec`, `maxAutoEndSec`, `autoEnded`, `source` (`chat_tool` \| `today_strip`) |
| **`CsLessonCache`** *(Global Shared Cache)* | `unique: { topicKey, version, depthLevel }` | `topicKey`, `stageId`, `curriculumTopicId`, `title`, `depthLevel` (`standard` \| `simpler` \| `deeper`), `version` (`v1`), `wordCount`, `fleschKincaidGrade`, `sections: { whatItIs, whyItMatters, analogy, walkthroughSteps[], commonMistakes[], exercises[], recapQuiz[], glossary[] }`, `codeExamples: [{ code, expectedOutput, lineByLine[], verified, verifiedAt, sandboxVersion }]`, `generatedBy` (`pre_seeded` \| `groq`) |
| **`CsStageTestAttempt`** *(User)* | `index: { userId, stageId, attemptNumber }` | `userId`, `stageId`, `attemptNumber`, `status` (`in_progress` \| `submitted` \| `graded`), `passMarkPct`, `scorePct`, `passed: Boolean`, `startedAt`, `submittedAt`, `questions: [{ qId, type, conceptId, prompt, starterCode, choices, testCases, rubricCriteria }]`, `answers: [{ qId, response, deterministicPassed, rubricScores[], graderReason }]`, `missedConceptIds[]`, `fingerprintIds[]` |
| **`CsQuestionFingerprint`** *(User)* | `unique: { userId, normalizedHash }`, `index: { userId, conceptId }` | `userId`, `stageId`, `conceptId`, `questionType`, `normalizedHash` (SHA-256), `normalizedPrompt`, `tokenTrigrams[]`, `attemptId`, `createdAt` |
| **`CsFailedTestLog`** *(User)* | `index: { userId, stageId, createdAt }` | `userId`, `stageId`, `attemptId`, `attemptNumber`, `scorePct`, `missedConceptIds[]`, `wrongItems: [{ qId, conceptId, promptSummary, userAnswerSummary, correctionNote }]`, `resolvedByRetestAt` |
| **`CsRevisionTask`** *(User)* | `index: { userId, stageId, status }` | `userId`, `stageId`, `failedTestLogId`, `conceptId`, `title`, `microLesson`, `practicePrompt`, `status` (`pending` \| `completed`), `completedAt` |
| **`CsConceptMastery`** *(User)* | `unique: { userId, conceptId }` | `userId`, `conceptId`, `stageId`, `masteryScore` (`0–100`), `attemptsCount`, `passesCount`, `lastEvaluatedAt`, `sources[]` (`lesson`, `exercise`, `stage_test`, `diagnostic`) |
| **`CsPortfolioReview`** *(User)* | `index: { userId, createdAt }` | `userId`, `targetType` (`profile` \| `repo`), `githubUrl`, `liveUrl`, `submittedNotes`, `evidenceSnapshot` (repos, languages, README, commitStats, testFiles, ciWorkflows, liveHttpStatus, finalUrl, title, screenshots), `checklist` (config criteria pass/fail), `deterministicScore`, `isGoodYet: Boolean`, `whatsGood[]`, `whatsMissing[]`, `nextThreeActions[]`, `rubricNarrative` |
| **`CsFriendNote`** *(User)* | `index: { userId, createdAt }` | `userId`, `rawText`, `extractedPitch`, `relevanceVerdict` (`relevant_now` \| `save_for_later` \| `ignore_red_flag` \| `off_track`), `redFlags[]`, `stageFitReasoning`, `incorporatedIntoPlanVersionId`, `linkedOpportunityId` |
| **`CsNudge`** *(User)* | `index: { status, scheduledFor }`, `index: { userId, localDate }` | `userId`, `nudgeType` (`daily_plan` \| `stage_overdue` \| `revision_due` \| `timer_checkin` \| `streak_support`), `localDate`, `scheduledFor` (UTC), `status` (`pending` \| `locked` \| `delivered` \| `snoozed` \| `dismissed` \| `skipped_cap` \| `skipped_quiet`), `snoozedUntil`, `messageText`, `ctaAction`, `chatMessageId`, `pushDelivered` |
| **`CsToolAuditLog`** *(User)* | `index: { userId, createdAt }` | `userId`, `threadId`, `toolName`, `argsRedacted`, `validationStatus` (`valid` \| `zod_rejected`), `executionStatus` (`ok` \| `error` \| `gated_refusal`), `durationMs`, `resultSummary` |

### 3. Complete Reset Registry Contract (`server/src/config/modules.js`)

In Phase C1–C7, EVERY new model **and** all **27 previously forgotten user-scoped CS Mentor/Life models** will be declared once in a shared array `CS_USER_SCOPED_MODELS` inside [`server/src/config/modules.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/modules.js), iterated identically by **both** `MODULE_REGISTRY.cs.reset(userId)` AND `resetUserAccountScope({ scope: 'everything' })`:
- Delete all documents `{ userId }` across all `27` existing user-scoped CS/Life models + all `12` new user-scoped CS models (`CsStageProgress`, `CsPlanVersion`, `CsActiveTimer`, `CsStageTestAttempt`, `CsQuestionFingerprint`, `CsFailedTestLog`, `CsRevisionTask`, `CsConceptMastery`, `CsPortfolioReview`, `CsFriendNote`, `CsNudge`, `CsToolAuditLog`) + `Progress` + `ProgressEvent (cs)` + reset `TrackState (cs)` to Stage 0 / Day 1 + clear `DayLog` CS arrays + wipe `server/uploads/cs_builds/<userId>/`.
- **Never delete** global shared catalogs/caches (`CurriculumLevel`, `CsStageDefinition`, `CsLessonCache`, `CsExchangeRateCache`).
- Unify `GET /api/v1/account/export` in [`account.controller.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/controllers/account.controller.js) to embed CS Mentor & Stage export data.

---

## (c) Mentor Tool-Calling Design & Authoritative Time Truth

### 1. Primary-Source Groq Capabilities Check (`search_web` on `console.groq.com`)
- **Tool Calling:** Both `openai/gpt-oss-120b` (current `GROQ_MODEL`, 131K context) and `llama-3.3-70b-versatile` natively support OpenAI-compatible `tools` and `tool_choice` via `groq-sdk` v1.6.0.
- **Rate Limits & Quotas:** Free tier limits enforce organization-wide `30 RPM / 1,000 RPD / 8K TPM / 200K TPD` simultaneously (`429` triggers on first breached bound).
- **Web Search Constraint:** Built-in `browser_search` on `openai/gpt-oss-120b` **cannot** be combined with `response_format` JSON Schema mode in the same call. Therefore, keep web research cleanly separated into a server tool / pre-turn helper (`csWebResearch.service.js`, returning dated citations, or optional non-JSON `browser_search` sub-call) so structured tool-calling & JSON grading remain deterministic and reliable.

### 2. Authoritative Time Truth (Eliminating `F3` Permanently)
1. **Clock Service (`server/src/services/csClock.service.js`):** Single clock helper `getAuthoritativeNow(userTimezone = 'Africa/Lagos')` using injectable `nowProvider` (default `() => new Date()`, swappable in unit tests and header/test-clock hooks in Playwright C8). Returns:
   ```json
   {
     "utcIso": "2026-11-19T18:54:12.000Z",
     "epochMs": 1795114452000,
     "timezone": "Africa/Lagos",
     "localDate": "2026-11-19",
     "localTimeHHMM": "19:54",
     "localTime12h": "7:54 PM",
     "weekday": "Thursday"
   }
   ```
2. **Every Mentor Prompt Injection:** Every `POST /cs-mentor/chat/stream` turn injects an explicit `=== AUTHORITATIVE CURRENT TIME ===` header built right at turn start (`19:54 WAT, Thursday 2026-11-19`) AND instructs the model: *"Never guess or compute the time yourself; use AUTHORITATIVE CURRENT TIME or call `get_now`."*
3. **Frontend Date Fixes:** Replace every client `new Date().toISOString().slice(0, 10)` in CS & Calendar with `Intl.DateTimeFormat('en-CA', { timeZone: userTimezone })` + server-returned `todayLocalDate`.

### 3. Two-Stage Orchestration + Resilience Chain

```
User message ─▶ Build Server State Snapshot (~750 tokens) + Inject getAuthoritativeNow()
                     │
                     ▼
             Stage 1: Groq `tools` call (max 3 tool rounds, non-streaming)
               ├─ Validated with Zod per tool; executed server-side ONLY; written to CsToolAuditLog
               ├─ If model rejects native `tools` -> Fallback A: JSON Action Protocol `{ thought, toolCalls[], finalAnswer }`
               └─ If Groq 429/TPD/offline -> Fallback B: Deterministic Intent Router for time/timer/plan/stage status
                     │
                     ▼
             Stage 2: Stream final Mentor prose via `streamChat` (SSE deltas + `card` events)
```

Also fix [`groqService.js:streamChat`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/groqService.js#L505-L573) to match `completeChat`'s fast-fail TPD detection + exponential backoff + key cooldown ordering (preserving request dedupe -> cache -> backoff first, and `GROQ_API_KEYS` rotation purely as an optional env-configured fallback).

### 4. Full 18-Tool Specification (Zod-Validated & Server-Audited)

| # | Tool Name | Zod Arguments Schema (Summary) | Mode | Inline Card Emitted | Side Effect / Guardrail |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | `get_now` | `{}` | Read | — | Returns authoritative `getAuthoritativeNow(userTz)` |
| 2 | `get_user_state` | `{ includeHistory?: boolean }` | Read | — | Returns profile, active stage, day elapsed/overdue, hours, streak, missed concepts, timer, portfolio status |
| 3 | `show_plan` | `{}` | Read | `PlanCard` | Reads latest active `CsPlanVersion` and renders `PlanCard` |
| 4 | `update_plan` | `{ summary, dailyHours?, stagesPatch[], nextAction }` | **Propose** | `PlanCard` *(Accept/Adjust)* | **Never auto-mutates stages** — creates `CsPlanVersion(status: 'proposed')`; user click applies |
| 5 | `start_timer` | `{ mode: 'learning'\|'building', durationMin: 5..240, label?, stageId?, topicId?, projectId? }` | Write | `TimerCard` | Upserts server `CsActiveTimer(startedAt: now)` (rejects cleanly if one already running unless switched) |
| 6 | `stop_timer` | `{ whatLearned?, confidence?: 1..5, abandonReason? }` | Write | `TimerCard` | Finalizes elapsed UTC delta, writes `CsStudySession`, updates `CsStageProgress.hoursLogged` + `/calendar` |
| 7 | `pause_timer` | `{ action: 'pause'\|'resume' }` | Write | `TimerCard` | Updates `CsActiveTimer.status` & `pausedAccumMs` |
| 8 | `get_timer` | `{}` | Read | `TimerCard` | Computes exact elapsed/remaining seconds from `CsActiveTimer` + authoritative clock |
| 9 | `open_lesson` | `{ topicId?, topicQuery?, depth?: 'standard'\|'simpler'\|'deeper' }` | Read/Cache | `LessonCard` | Loads cached or JIT lesson (`CsLessonCache`) and opens preview card + `"Open Full Lesson"` |
| 10 | `start_stage_test` | `{ stageId? }` | Write | `StageTestCard` | Deterministic gate checks stage is `active`/`ready_for_test`/`revision`; generates unique non-repeating questions |
| 11 | `assign_revision` | `{ stageId?, conceptIds? }` | Write | `RevisionCard` | Creates/lists targeted `CsRevisionTask` items from `CsFailedTestLog` |
| 12 | `request_portfolio_review` | `{ targetType?: 'profile'\|'repo', githubUrl, liveUrl?, notes? }` | Read/Write | `PortfolioReviewCard` | Runs GitHub API + SSRF-safe live URL evidence check -> deterministic checklist + rubric review |
| 13 | `schedule_reminder` | `{ message, triggerAtLocal?: 'YYYY-MM-DD HH:mm', nudgeType? }` | Write | `NudgeCard` | Schedules a `CsNudge` respecting quiet hours unless urgent |
| 14 | `send_nudge` | `{ nudgeType, message, ctaLabel? }` | Write | `NudgeCard` | Enforces daily cap & quiet hours before posting nudge + app badge |
| 15 | `log_progress` | `{ kind: 'topic'\|'exercise'\|'study_note'\|'money'\|'book', refId?, note, amountNgn? }` | Write | — | Updates `CsStageProgress`/`CsDayLedger`/`ProgressEvent` or money log deterministically |
| 16 | `add_friend_note` | `{ noteText }` | Write | `FriendNoteVerdictCard` | Screens red flags/scams, evaluates relevance to stage & goals, stores `CsFriendNote`; integrates into plan ONLY if relevant via `PlanCard` |
| 17 | `propose_paths` | `{ focusTopic?: string, includeAlternatives?: boolean, includeEarningWays?: boolean }` | Read | `PathsAndEarningCard` | Compares Full-Stack AI-era durability + adjacent paths (Cloud/DevOps, Security, Data, AI Eng, QA) & legitimate earning routes (no guarantees) |
| 18 | `save_note` | `{ category, fact, isPrivate?: boolean }` | Write | — | Writes durable `memoryFact` (`isPrivate: false` only) OR private `PersonalLifeEntry` (`isPrivate: true`, hidden from future AI calls) |

### 5. Compact State Snapshot, Rolling Memory & Persona Safety
- **Compact Snapshot (~750 tokens):** Current authoritative time/weekday, learner profile summary (goals, daily hours, schedule/internship days, `voicePreference`), active stage (`title`, `status`, `dayElapsed/plannedDays`, `overdue`, `hoursLogged/plannedHours`), running timer, last failed test + missed concepts, pending revisions, streak, and pending nudge count.
- **Rolling Conversation Memory:** When a thread grows past `16` messages, an asynchronous summarizer on `GROQ_FAST_MODEL` (`openai/gpt-oss-20b`) folds older messages into `CsMentorThread.rollingSummary`, keeping recent `10` messages verbatim plus the rolling summary so context stays compact and coherent.
- **Voices & Emotional Safety:** Preserve `MENTOR_SYSTEM_PROMPT` & `DRILL_INSTRUCTOR_SYSTEM_PROMPT` behind `voicePreference` (default `'mentor'`). Add deterministic hopelessness/distress classifier + system rule: **persistent low mood, self-harm ideation, or hopelessness immediately overrides harshness**, responds gently with zero clinical diagnosis, shrinks the cognitive load, and warmly encourages reaching out to a trusted person (girlfriend, family, friend) or qualified professional.

---

## (d) Stage State Machine & Beginner-First Staging of `curriculum.json`

### Stage Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> locked
    locked --> active: "Prerequisite stage passed OR Diagnostic tested-out"
    active --> ready_for_test: "All stage topics & drills completed"
    active --> testing: "Early test requested (optional)"
    ready_for_test --> testing: "start_stage_test called"
    testing --> passed: "Score >= PASS_MARK_PCT (no repeated test)"
    testing --> revision: "Score < PASS_MARK_PCT (FailedTestLog + RevisionTasks)"
    revision --> testing: "All RevisionTasks completed -> Fresh non-repeating retest"
    passed --> [*]: "Unlocks next stage with plannedDays"
```

- **Orthogonal `overdue` Flag:** Evaluated deterministically in user timezone:
  - `daysElapsed = calendarDayDiff(todayLocalDate, stage.startedLocalDate) + 1`.
  - `overdue = status in ['active', 'ready_for_test', 'revision'] && daysElapsed > plannedDays`.
  - Overdue triggers an encouraging Mentor check-in (`"Day 9 of 7 on JS Functions — let's check what slowed you down and adjust"`), **never locks out or punishes** the learner.
- **Fast-Learner Rule:** Finishing topics early unlocks `ready_for_test` and offers an early test immediately; stages **never skip tests**.
- **Optional Non-Forced Diagnostic:** 8–10 quick concept questions during onboarding let experienced learners test out of early beginner stages (`s0`–`s4`), while true beginners start warmly at Stage 0 (`s0_web`).

### Beginner-First Stage Decomposition Over `curriculum.json`
`curriculum.json` stays intact as source of truth; `CsStageDefinition` adds beginner prelude stages (`s0`, `s1`) and splits bloated `l0` (23 topics) into **8 digestibly paced stages (`s2`–`s9`)**, before continuing `s10` (`l8` Git) through `s42` (`boss`):

| Stage ID | Title | Planned Duration | Mapped `curriculum.json` Topics | Unlocked Mini-Projects (Gated!) |
| :--- | :--- | :---: | :--- | :--- |
| **`s0_web`** | How Computers, Browsers & the Web Work | 3 days · 4h | *New beginner prelude* (CPU/RAM, client vs server, URL/HTTP) | None *(concepts only)* |
| **`s1_tools`** | Code Editor, Terminal & Saving Your Work | 3 days · 4h | *New prelude* + `l8:t:0`, `l8:t:3` | None *(save first repo safely)* |
| **`s2_js_vars`** | JS Building Blocks: Variables, Types & Strings | 4 days · 6h | `l0:t:0`, `l0:t:1`, `l0:t:4` | **None** *(explicitly refuses calculator here!)* |
| **`s3_js_ops`** | JS Thinking: Operators & Strict Equality | 3 days · 5h | `l0:t:2`, `l0:t:3` | None *(micro-drills only)* |
| **`s4_js_cond`** | Decisions in Code: `if/else` & `switch` | 4 days · 6h | `l0:t:5` | **Unlocks 1st Mini-Project Cluster** *(e.g. Lagos Bus/Utility Fare Estimator, Grade & Tip Calculator `l0:p:0`)* |
| **`s5_js_loops`** | Repeating Work: Loops | 4 days · 6h | `l0:t:6` | Number & Expense Summary CLI |
| **`s6_js_funcs`** | Reusable Code: Functions, Scope & Closures | 5 days · 8h | `l0:t:7..10` | Quiz & Discount Engine |
| **`s7_js_data`** | Organizing Data: Arrays, Objects & Modules | 6 days · 10h | `l0:t:11..16` | Personal Budget / Student Tracker |
| **`s8_js_async`** | Talking to APIs: Errors, Promises, `async/await`, Fetch | 5 days · 8h | `l0:t:17..20` | FX Rate / API Reader CLI |
| **`s9_js_dom`** | Interactive Pages: DOM & Chrome DevTools | 5 days · 8h | `l0:t:21`, `l0:t:22` | `l0:p:1` (DOM To-Do), `l0:p:2` (Weather Dashboard) |
| **`s10..s42`** | `l8` Git -> `l1` Node -> `l2` TS -> `l3` Express -> `l8b` AI -> `l5` MongoDB -> `l6` React -> `l9` Security -> `l13` Deploy -> Level Up / Specialize / Career / `boss` | Dynamic from `hours` / `dailyAvailableHours` | Remaining **347 topics** & **73 projects** mapped 1-to-1 | Each project unlocked strictly when required stage + concept masteries are satisfied |

---

## (e) Beginner Content, Sandboxed Execution, Non-Repeating Tests & Project Gates

### 1. Plain-Language Lesson Standard (`F1`)
- **Length & Readability:** `700–1,200` words per topic (configurable in `server/src/config/csConfig.js`), deterministic Flesch-Kincaid Grade Level check `<= 8.0` before caching.
- **Required 10-Part Structure:** (1) What It Is, (2) Why It Matters, (3) Everyday Analogy, (4) Step-by-Step Walkthrough, (5) Runnable Line-by-Line Code Examples (`verified: true`), (6) Common Mistakes, (7) Three Exercises (*Easy*, *Medium*, *Stretch*), (8) Mini Recap Quiz (3 quick checks), (9) Glossary defining every technical term used, (10) `Explain Simpler` (~Grade 5–6) & `Go Deeper` (~Grade 10–11) actions.
- **Generation & Rate-Limit Budget Justification:** Under Groq Free Tier (`200K TPD`), generating 380 long lessons on-the-fly would burn TPD fast and slow UX. Therefore:
  1. **Pre-generate & ship** Beginner Stages `s0`–`s5` (`~12` lessons) in static verified JSON seeds (**0 runtime tokens** for weeks 1–3).
  2. **JIT + Async Prefetch + Global Shared Cache:** For `s6+`, generate on demand when opening a lesson + background-prefetch the next **3** upcoming topics (deduped in-flight, cached globally in `CsLessonCache` with `version: 'v1'`).
  3. **Code Output Verification:** Every pre-seeded example runs during build/test in Node/sandbox; JIT examples run client-side inside the sandbox iframe/worker on first render to stamp `verified: true` (rejecting mismatched outputs before marking verified).

### 2. Client-Side Sandboxed Execution (Primary-Source Security Guarantee)
- Verified against Node.js v24 documentation: neither `node:vm` nor `--permission` is a security sandbox for untrusted code (`this.constructor.constructor('return process')()` escapes context).
- Verified against MDN iframe/Worker documentation: learner code and hidden test cases execute **strictly client-side** inside an `<iframe sandbox="allow-scripts">` (**never** include `allow-same-origin` — keeps opaque `null` origin isolated from cookies, `localStorage`, tokens, and parent DOM) with CSP `default-src 'none'; connect-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:`, which spawns a Web Worker with a hard `2000ms` termination watchdog and reports pass/fail test results back via validated `window.postMessage`.

### 3. Non-Repeating Stage Tests, Deterministic Grading & Revision Loop (`F7`)
- **Pass Mark:** Configurable (`CS_STAGE_PASS_MARK_PCT = 75` default in `csConfig.js`).
- **5 Question Types:** Multiple Choice, Predict-the-Output, Fix-the-Bug, Short Explanation (graded by LLM strictly per-criterion against a stored rubric with written reasons saved), and Sandboxed Coding Challenge (verified deterministically against hidden test cases in the browser sandbox).
- **Strict Non-Repetition Pipeline:**
  1. Fetch all `CsQuestionFingerprint` records for `(userId)` + all missed concepts from `CsFailedTestLog`.
  2. Prompt Groq with explicit `"DO NOT repeat or paraphrase"` exclusions for prior normalized prompts.
  3. Server runs deterministic `computeFingerprint(prompt)` (SHA-256 of normalized lowercase stripped text) + token 3-gram Jaccard similarity against prior questions; any exact match OR `similarity >= 0.65` triggers rejection + targeted regeneration (up to 2 attempts, then falls back to curated non-used question templates).
  4. On failure -> persists `CsFailedTestLog`, spawns one `CsRevisionTask` per missed concept (mini-lesson + practice drill), sets stage `status: 'revision'`. Completing revisions unlocks a **fresh** test prioritizing missed concepts + new concepts with zero repeated questions.

### 4. Prerequisite Project Gates (`F2`) & Config-Driven Portfolio System (`F4`, `F5`)
- **Project Gate Engine:** Every project declares `minStageOrder` and `requiredConcepts: [{ conceptId, minMastery: 70 }]`. Attempting/asking to build `"Calculator"` during `s2_js_vars` fails the deterministic server gate and Mentor explains kindly *why* (`"You've learned variables, so you can store numbers, but calculators also need operators and `if/else` conditionals — finish Stage s4 first"`).
- **Config-Driven Portfolio Standard (`server/src/config/csPortfolioStandard.js`):**
  - Plain-English `"What Is a Portfolio & Why Employers/Clients Check It"` primer shown proactively inside `Build` and Onboarding/Stage milestones.
  - Configurable target (default **5 distinct project types** + **5 quality bars**): (1) Clean Personal Site, (2) Interactive Front-End App, (3) Full-Stack CRUD App with Auth, (4) Backend API / Integration Project, (5) Real-Problem Capstone; quality checks: README, Live Demo URL, Automated Tests, Clean Commit History, Short Case Study.
- **Evidence-Based Portfolio & Repo Review (`F5`):**
  - Accepts **either** a GitHub profile (`https://github.com/<user>`) **or** a repository URL + optional live URL.
  - **Hardened SSRF Protection (fixes `S4`):** Disable auto-redirects (`redirect: 'manual'`), inspect up to 3 hops manually re-validating every hop, resolve DNS (`dns/promises` `lookup({ all: true })`) and block IPv4 loopback/private/CGNAT/link-local AND IPv6 `::1` / `fc00::/7` / `fe80::/10` / `::ffff:` mapped addresses before fetching.
  - Collects GitHub API facts (profile repos, stars/pin candidates, languages, commits, README length/sections, test files, CI `.github/workflows/*.yml`), computes a **deterministic readiness score**, and renders an honest **`PortfolioReviewCard`** stating clearly: *Is it good yet? (Yes/No)*, *What is good*, *What is missing*, and *Next 3 concrete actions* (no flattery).

---

## (f) Proactive Messaging & Nudge Engine (`F9`, `F11`)

- **Why MongoDB Scheduler + Cron Sweep (No Redis Needed):** `server.js` runs on single-node Node/Express with MongoDB Atlas (`free/shared` dev footprint). Adding BullMQ/Redis for single-user timed nudges introduces operational complexity with zero gain. Using atomic `CsNudge.findOneAndUpdate({ status: 'pending', scheduledFor: { $lte: now } }, { $set: { status: 'locked' } })` inside a 60s sweep prevents duplicate sends safely.
- **Chat-First Delivery + App Badge:** Every triggered nudge creates an encouraging `CsMentorMessage` (`cards: [{ type: 'nudge', ... }]`) inside the primary chat thread (`"You planned JavaScript variables today. Start your 25-minute timer?"`) and increments the unread badge on the CS nav & `Today` strip.
- **Optional Web Push (`web-push` v4.0.0 + `client/public/sw.js` + `manifest.webmanifest`):**
  - Requires `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` in `server/.env` and **HTTPS** in production (`localhost` works in dev).
  - **Honest iOS Safari & Browser Constraints (Verified from WebKit/MDN docs):** On iOS/iPadOS 16.4+, browser tabs **cannot** request Web Push permission; the user **must** add Room Zero to Home Screen (`Share -> Add to Home Screen`) and launch it in standalone mode (`display: "standalone"`). Furthermore, iOS **forbids silent background pushes** — every `push` event in `sw.js` MUST call `self.registration.showNotification()` immediately or iOS revokes permission. Permission prompts must only fire on an explicit button tap.
- **Learner Controls:** Quiet hours default **`22:00–06:30`** in user timezone, daily frequency cap (default **`3/day`**), per-nudge `Snooze` (`30m` / `1h` / `tomorrow`), global `Mute`, and per-type toggles (`daily_plan`, `stage_overdue`, `revision_due`, `timer_checkin`, `streak_support`). Optional Telegram/Email channels from [`csNotifications.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csNotifications.service.js) remain available in Preferences if env keys exist.

---

## (g) Migration & Phased Rollout Plan (C1–C8)

### Zero-Data-Loss Startup / Lazy Migration (`csMigration.service.js`)
Idempotent per-user migration runs safely without deleting legacy `Progress`, `ProgressEvent`, `DayLog`, or `/calendar` history:
1. Convert existing completed `Progress` items per level into `CsStageProgress` (`completedTopicIds`, marking stages `'passed'` only if all mapped items were already done, or `'active'` with partial progress otherwise).
2. Pin/designate most recent active `CsMentorThread` as `isPrimary: true` so past chats stay visible in the unified Mentor Home.
3. Preserve `CsMentorProfile`, `CsMoneyLogEntry`, `CsDayLedger`, `CsStudySession`, `CsBuildReview` -> viewable in `Build`/`Mentor`/`/calendar` with `stageId` backfilled where matching `levelId` exists.
4. Keep `CsOpportunity` rows accessible via `CsFriendNote` read bridge and clean up forced unstarted Day-1 starter quests only if untouched (`status === 'active'` & 0 interactions), preserving any quest the user actually started/completed.

### Phased Rollout Schedule (Strict 1-Phase-at-a-Time Gates)

| Phase | Deliverables | Required Verification & Gate |
| :---: | :--- | :--- |
| **C1: Foundations** | `csClock.service.js` (authoritative time + frozen test clock), `CsToolAuditLog`, `CsActiveTimer`, `CsPlanVersion`, `CsStageProgress`, 18 Zod tools + `groqService` stream resilience + rolling summary + safety guardrail, Reset Registry fix for ALL 27 legacy + new CS models, **3-destination chat-first shell (`Mentor` / `Roadmap` / `Build`)** + `Today` strip | Unit tests (time injection, frozen clock, tool Zod validation, reset completeness); Playwright mobile (390px) & desktop Beginner Walkthrough + screenshots -> **STOP** |
| **C2: Stages, Durations, Timers & Plan Card** | Full `CsStageDefinition` catalog (`s0`–`s42` over `curriculum.json`), stage state machine + deterministic day/overrun calculation, server-persisted timers (`start/stop/pause` from chat + auto max-end check-in), `PlanCard` (Accept/Adjust + version history), conversational onboarding + optional diagnostic | Unit tests (day counting, overrun flag, fast-learner early test without skipping, timer reload persistence); Playwright onboarding -> PlanCard -> chat timer -> **STOP** |
| **C3: Tests, Revision & Mastery** | End-of-stage test generator & deterministic rubric grader, `QuestionFingerprint` SHA-256 + 3-gram dedupe, `CsFailedTestLog`, targeted `CsRevisionTask` generator, `CsConceptMastery`, sandboxed Web Worker inside opaque `<iframe sandbox="allow-scripts">` with hidden test runner | Unit tests (100+ generated questions uniqueness assertion, fail->revision->retest gate, coding challenge isolation); Playwright pass/fail/retest flow -> **STOP** |
| **C4: Beginner Content & Project Gates** | Rewrite lessons (`700–1,200w`, FK grade `<= 8.0`, glossary, 3 exercises, recap quiz, `Simpler`/`Deeper`), static pre-generated verified `s0`–`s5` + JIT + prefetch 3 + sandbox code verifier, `CsProjectCatalog` with deterministic concept-mastery gates (`no calculator while learning variables`) | Unit tests (readability & word bounds, code verification stamp, prerequisite gate refusal); Playwright Beginner Walkthrough -> **STOP** |
| **C5: Portfolio Guidance & Review** | Config-driven `csPortfolioStandard.js` + beginner `"What Is a Portfolio?"` guide, hardened SSRF fetcher (`redirect: 'manual'` + DNS IPv4/IPv6 check), GitHub Profile + Repo evidence collector, deterministic checklist + `PortfolioReviewCard` | Unit tests (SSRF private IP & redirect blocks, GitHub profile vs repo parsing, score calculation); Playwright portfolio review flow -> **STOP** |
| **C6: Career Counsellor in Chat** | `propose_paths` & honest AI-era engineering response (dated claims, live search when available vs explicit general-knowledge tag, adjacent paths + legitimate earning routes, zero guarantees), `add_friend_note` (`CsFriendNote` + red-flag screen + selective plan merge) | Unit tests (scam/red-flag screening, relevant vs irrelevant friend notes); Playwright AI-future & friend-note flows -> **STOP** |
| **C7: Proactive Nudges** | `CsNudge` queue + atomic 60s scheduler delivering into Mentor chat + badge, VAPID Web Push (`sw.js` compliance check), quiet hours `22:00–06:30`, daily cap `3`, snooze/mute/per-type toggles | Unit tests (quiet hours midnight wrap, daily cap, snooze, no duplicate lock); Playwright nudge -> snooze/start timer -> **STOP** |
| **C8: Full Verification & Docs** | Comprehensive backend unit suite + full Playwright `"Absolute Beginner Journey"` (fake clock: onboarding -> PlanCard -> timer -> 7d elapsed -> fail test -> revision -> non-repeating retest -> pass -> overrun -> nudge -> gate refusal -> portfolio review -> AI future -> friend note) + 390px & axe/a11y checks + `CS_SYSTEM.md` + F1–F13 verification matrix | Zero skipped assertions, screenshots attached, final report -> **Done** |

---

## (h) Risks, Mitigations & Open Questions

### Key Technical & Product Risks

| Risk | Likelihood | Mitigation Strategy |
| :--- | :---: | :--- |
| **Groq Free Tier 200K TPD Exhaustion** during multi-step tool calling + lessons + tests | High | Pre-seed `s0`–`s5` verified lessons (0 tokens); use compact `750`-token state snapshots; route rolling summaries & quick classification to `openai/gpt-oss-20b`; cache lessons globally (`CsLessonCache`); keep deterministic fallbacks for all critical tools & graders |
| **Learner Code Execution Security / Infinite Loops** | Medium | Execute learner code strictly client-side in `<iframe sandbox="allow-scripts">` (no `allow-same-origin`) + strict CSP + Web Worker `2000ms` timeout (`worker.terminate()`); never pass untrusted code to `node:vm` |
| **SSRF Bypass via HTTP Redirects or DNS Rebinding** in Live Portfolio URL checks | Medium | `redirect: 'manual'` with per-hop validation + DNS lookup rejecting loopback/RFC1918/link-local/CGNAT IPv4 and IPv6 ULA/loopback before HTTP request |
| **iOS Web Push Friction & Permission Revocation** | High | Never prompt on load; show clear "Add to Home Screen first on iOS" instructions; ensure `sw.js` always shows notification on `push`; keep In-App chat + badge as guaranteed primary delivery |
| **Legacy Feature Visibility During Simplification** | Low | Preserve Naira/FX, private life notes, and `/calendar` ledgers via Mentor tools + compact preferences drawer so power data stays accessible without cluttering `/cs` |

### Open Questions for Your Approval (Max 5)

1. **Three-Destination Layout & Legacy Utility Drawer:** Confirm merging the 15 CS tabs into **`Mentor`** (default home), **`Roadmap`**, and **`Build`** — would you also like a subtle secondary icon/drawer inside Preferences for viewing/editing raw **Naira Money Logs** and **Private Life Entries**, or handle them strictly through Mentor chat + `/calendar`?
2. **Beginner Prelude Stages (`s0_web`, `s1_tools`):** Should the curriculum insert the two short 3-day prelude stages (*How the Web Works* & *Editor/Terminal/First Git Save*) ahead of splitting JS (`l0`) into small 3–6 day stages (while allowing experienced users to skip via the optional diagnostic), or begin directly at JS Variables?
3. **Stage Pass Mark & Nudge Defaults:** Confirm defaulting Stage Tests to **`75%`** pass mark, quiet hours **`22:00–06:30`**, and **`3 nudges/day`** cap (all tunable via config/settings)?
4. **Portfolio Target Count:** Confirm defaulting the config-driven Portfolio Standard to **5 distinct builds** (Personal Site, Interactive FE App, Full-Stack CRUD + Auth, Backend/API Project, Problem-Solving Capstone), or would you prefer **3 builds** first to target early Horizon 1 freelance work sooner before expanding to 5?
5. **External Notification Channels:** In C7, alongside **In-App Chat Nudges + App Badge + optional Browser/PWA Web Push**, do you want us to keep the existing optional **Telegram Bot & Email** dispatch adapters wired into the Preferences sheet?

---
*Ready for your review. Say `"Approved"` (plus any tweaks to the 5 questions above) to begin **Phase C1: Foundations**.*
