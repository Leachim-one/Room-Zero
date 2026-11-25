# Room Zero CS Track — Deep Architectural Audit (Phase C0)

**Date:** 2026-11-19  
**System:** Room Zero (`c:\Users\ojiom\Desktop\White Room`) — MERN + MVC + MongoDB Atlas + Groq (`openai/gpt-oss-120b` / `openai/gpt-oss-20b` via `groq-sdk` v1.6.0)  
**Audit Method:** Full read of every CS Track page, sub-navbar, component, hook, utility, route, controller, service, Mongoose model, prompt, config, and seed (`curriculum.json`), evaluated through the **Beginner Lens**.  
**Status:** Phase C0 Complete — **No application code modified yet. Awaiting approval before Phase C1.**

---

## 1. Executive Summary & Headline Telemetry

Over seven previous additive feature phases, the Room Zero CS Track (`/cs`) accumulated a powerful backend engine (`csMentor*`), live web research, Naira-first accounting, build verification, and a 34-level engineering syllabus — **on top of** the original checklist-driven CS Track (`CurriculumLevel` / `Progress` / `TrackState`), without unifying the navigation, beginner pedagogy, time awareness, or reset boundaries.

Directly measured metrics from the current repository:

| Metric | Verified Count / Value | Source |
| :--- | :--- | :--- |
| Top-level CS Track tabs | **15 tabs** (`core` … `ledger`) | [`client/src/pages/CSPage.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/CSPage.jsx#L51-L67) |
| Nested panel sub-tabs & guide tabs | **25 nested switches** + 5 blueprint selectors + 34 level pills + 16 tag pills | [`CSPage.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/CSPage.jsx), `client/src/components/cs/*`, `ProjectBlueprintGallery.jsx` |
| CS frontend codebase size | **11,384 lines** across **19 files** | Measured across `CSPage.jsx`, `cs/*`, `Project*`, `useCsFocusTimer.js`, `csTimerAlarm.js` |
| CS-facing HTTP API endpoints | **91 endpoints** (`83` in `csMentor.routes.js`, `5` in `curriculum.routes.js`, `3` in `progress.routes.js`) + `PATCH /v1/progress/:itemId` alias | [`csMentor.routes.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/routes/csMentor.routes.js), [`curriculum.routes.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/routes/curriculum.routes.js), [`progress.routes.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/routes/progress.routes.js) |
| Backend CS services | **14** `cs*.service.js` + `curriculum.service.js`, `projectReviewService.js`, `groqService.js`, `progressEvents.service.js` | `server/src/services/` |
| Mongoose models touching CS | **33 exported models** across **32 files** (`26` `Cs*` files = `27` models + `PersonalLifeEntry` + `CurriculumLevel` + `Progress` + `TrackState` + `DayLog` + `ProgressEvent`) | `server/src/models/` |
| **Reset Registry leak (`modules.js`)** | **27 user-scoped CS Mentor/Life models** + `server/uploads/cs_builds/<userId>` are **NOT** wiped by `Reset (CS)` or `Reset Everything` | [`server/src/config/modules.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/modules.js#L40-L69) |
| `curriculum.json` actual totals | **35 units** (`34` levels + `1` Boss), **380 topics**, **76 projects**, **301 requirements** (UI hardcodes stale `"357 Topics · 71 Projects"`) | [`seedCurriculum.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/seeds/seedCurriculum.js), [`CSPage.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/CSPage.jsx#L323-L376) |
| Root cause of Mentor wrong clock (`F3`) | `buildCsMentorSystemPrompt` injects only `Timezone: Africa/Lagos` — **zero current UTC time, local time, date, or weekday**, and no `get_now` tool | [`csMentorPrompt.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/csMentorPrompt.js#L113), [`csMentorChat.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csMentorChat.service.js#L218-L226) |

---

## 2. Complete System Inventory

### 2.1 Frontend Pages, Navigation Tabs, Components, Hooks & PWA Assets

| File / Asset | Lines | Role & Tabs / Sub-Navbars Exposed | Key Observations |
| :--- | :---: | :--- | :--- |
| [`client/src/pages/CSPage.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/CSPage.jsx) | 1,255 | CS container; renders header, telemetry, Today's Mission, Pace Insights, alert banner, mini-timer bar, `CsCommandDashboardSection`, **15 top-level `TRACK_TABS`**, tag/search bar, 34 level pills, topic/project checklists, and hosts 2 drawers + `ProjectReviewModal` + `CsTimerModals` | Hardcodes `"357 Topics · 71 Projects"` (L323, L376); initializes `selectedLevelId` without beginner staging; no stage timer/duration/test UI |
| `TRACK_TABS` in `CSPage.jsx:51-67` | — | **Curriculum (5 tabs):** `core` (MERN Core), `levelup` (Level Up), `specialize` (Specialize), `career` (Career), `boss` (Final Boss)<br>**Workspaces (10 tabs):** `blueprints` (Project Blueprints), `mindset_paths` (Command & Mindset), `wealth_library` (Ladder, Books & Models), `builds_quests` (Builds & Quests), `time_coach` (Focus & Coach), `notifications` (Lock-In Alerts), `direction_audit` (Direction & Audit), `gatekeeper` (Gatekeeper), `profile_life` (Profile & Life), `ledger` (Progress Ledger) | 15 horizontal tabs scroll off-screen on laptop & mobile; massive overlap between workspace forms and Mentor chat |
| [`client/src/components/ProjectBlueprintGallery.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ProjectBlueprintGallery.jsx) | 598 | 5 flagship blueprints (`l22:p:1`, `l11:p:2`, `l9:p:3`, `l24:p:1`, `boss:p:0`), each with **3 sub-tabs** (`requirements`, `blueprint`, `hints`) | Assumes senior familiarity (`BullMQ`, `Argon2id`, `Zero-Trust Perimeter`); duplicates `CsBuildsAndQuestsPanel` & triggers legacy `ProjectReviewModal` |
| [`client/src/components/ProjectReviewModal.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ProjectReviewModal.jsx) | 286 | Legacy code-snippet paste modal calling `POST /curriculum/review` | Cannot inspect GitHub or live URLs; duplicates `Build Verifier` in `CsBuildsAndQuestsPanel` |
| [`client/src/components/cs/CsMentorDrawer.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsMentorDrawer.jsx) | 625 | Floating right drawer over `CSPage`; manages multi-thread list, memory facts toggle, web research mode toggle (`auto`/`always`/`off`), quick-action buttons, targeted form replies, SSE streaming | Hidden behind top-right button instead of being CS Track home; cannot invoke tools (timer, plan card, lesson open, test start, portfolio review) |
| [`client/src/components/cs/CsMentorMessageRenderer.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsMentorMessageRenderer.jsx) | 643 | Renders GFM markdown (`react-markdown` + `remark-gfm`) + 6 custom fenced blocks (`callout`, `steps`, `progress`, `stats`, `timeline`, `chart`), Naira formatting, streaming partial-table noise stripping | Good foundation to preserve & extend with interactive Phase C1–C7 cards (`PlanCard`, `LessonCard`, `TestCard`, `TimerCard`, `PortfolioReviewCard`, `NudgeCard`) |
| [`client/src/components/cs/CsTopicBreakdownDrawer.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsTopicBreakdownDrawer.jsx) | 296 | Right drawer explaining 1 topic + `"Generate Detailed Project Around This Topic"` button forwarding directly to `builds_quests` | Un-gated project handoff; shallow/short AI explanations lacking grade-8 readability check, glossary, or verified runnable sandbox |
| [`client/src/components/cs/CsDirectionAndAuditPanel.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsDirectionAndAuditPanel.jsx) | 548 | **2 sub-tabs:** `direction` (3-Horizon comparison table, AI agents verdict, quarterly review), `audit` (non-destructive audit + Accept/Reject suggestion list) | Should live in Mentor conversation + Plan Card + Roadmap suggestions rather than a separate workspace tab |
| [`client/src/components/cs/CsBuildsAndQuestsPanel.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsBuildsAndQuestsPanel.jsx) | 919 | **3 sub-tabs:** `projects` (Rich projects + timeline), `verify` (GitHub PAT connector, live URL, screenshot/video upload verifier), `quests` (Daily/weekly quests + Mentor Help thread) | Immediately seeds `"Build Portfolio"`, `"Impact CV"`, `"Optimize LinkedIn"`, `"3 Cold Outreach Messages"` for Day-1 beginners (`csQuests.service.js:18-109`); duplicates `ProjectReviewModal` |
| [`client/src/components/cs/CsProfileAndLifePanel.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsProfileAndLifePanel.jsx) | 1,010 | **3 sub-tabs:** `vision` (long onboarding/goals/skills form), `checkin` (daily check-in & weekly reflection), `life` (Personal Life log, privacy toggles, `/cs-mentor/export`, `/life-data` wipe) | 1,010-line static form; uses UTC `new Date().toISOString().slice(0, 10)` at L91 & L249; separate export button omits other CS collections |
| [`client/src/components/cs/CsWealthLibraryMungerPanel.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsWealthLibraryMungerPanel.jsx) | 1,140 | **4 sub-tabs:** `ladder` (11 Naira rungs 0–10), `money` (NGN/FX ledger & USD migration), `library` (book shelf + 25% reading cap), `munger` (mental models & decision journal) | Massive standalone surface; uses UTC date default at L55; Day-1 beginners confronted with 11-rung wealth tables instead of gradual mentor coaching |
| [`client/src/components/cs/CsMindsetAndPathsPanel.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsMindsetAndPathsPanel.jsx) | 480 | **3 sub-tabs:** `menace` (`CsCommandDashboardSection` + burnout + Menace sparkline), `entrepreneur` (Idea dump ranker), `learning_paths` -> **3 track switches** (`investing_stocks`, `cloud_zero_to_one`, `ai_zero_to_one`) | Hard-pushes `"Menace Mode"` framing; overlaps `Direction & Audit` (`propose_paths` in chat replaces extra tabs) |
| [`client/src/components/cs/CsNotificationsPanel.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsNotificationsPanel.jsx) | 612 | Test dispatch, In-App inbox, multi-channel settings, **4 guide tabs** (`telegram`, `whatsappMetaCloud`, `whatsappTwilioSandbox`, `webPushAndEmail`) | Standalone tab instead of chat-delivered nudges + lightweight notification preferences sheet; no quiet-hour default `22:00`, no daily cap/snooze/mute UI |
| [`client/src/components/cs/CsOpportunityGatekeeperPanel.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsOpportunityGatekeeperPanel.jsx) | 381 | Multi-field intake form (`title`, `suggestedBy`, `claimedIncome`, `estimatedCost`, `timeNeeded`, `description`), Adopted/Standby/Dropped lists | Directly triggers **F12**: user wants to paste what a friend said in chat, not fill out a 6-field form on a separate tab |
| [`client/src/components/cs/CsTimeCoachPanel.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsTimeCoachPanel.jsx) | 750 | Daily block planner (`1h Learn -> 2h Build`), Learn/Build timer controls, session pattern analytics, early-exit nudge | Duplicated by `Mentor` + `ActiveTimerMiniBar`; timer lives in client `localStorage` instead of server-authoritative state |
| [`client/src/components/cs/CsProgressLedgerPanel.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsProgressLedgerPanel.jsx) | 613 | Per-date CS ledger, manual session wrap-up form, search, periodic summaries | Duplicates `/calendar` (`CalendarPage.jsx:766-800+`); initializes `selectedDate` via UTC `toISOString().slice(0, 10)` (L17) |
| [`client/src/components/cs/CsCommandDashboardSection.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsCommandDashboardSection.jsx) | 227 | Always-on collapsible command telemetry banner above `TRACK_TABS` | Adds visual noise above 15 tabs on `/cs` |
| [`client/src/components/cs/CsTimerModals.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsTimerModals.jsx) | 443 | `ActiveTimerMiniBar` + Wrap-up Modal, Early-Exit Reason Modal, Learn->Build Transition Card, Earned Feedback Toast | Good behavioral mechanics to retain inside compact `Today` strip + Mentor chat cards |
| [`client/src/hooks/useCsFocusTimer.js`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/hooks/useCsFocusTimer.js) | 360 | `CSPage`-level React hook managing timer state via `localStorage`, Web Worker ticks, alarms | Client-only persistence (`r0_cs_active_timer_v1`); mentor backend cannot query, start, pause, or stop timer across devices |
| [`client/src/utils/csTimerAlarm.js`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/utils/csTimerAlarm.js) | 179 | WebAudio chimes, Notification API, SW alarm messaging, background tick Blob Worker, `computeTimerClock` | Clean utility; keeps `computeTimerClock` deterministic |
| Cross-module shell files | — | [`App.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/App.jsx#L72-L79) (`/cs`), [`AppHeader.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/AppHeader.jsx#L72-L75), [`RootLayout.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/layouts/RootLayout.jsx#L87-L90), [`DashboardPage.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/DashboardPage.jsx), [`CalendarPage.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/CalendarPage.jsx), [`miniApps.js`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/config/miniApps.js#L6-L16), [`sw.js`](file:///c:/Users/ojiom/Desktop/White%20Room/client/public/sw.js), [`manifest.webmanifest`](file:///c:/Users/ojiom/Desktop/White%20Room/client/public/manifest.webmanifest) | `sw.js` & `manifest.webmanifest` already support standalone PWA + Web Push event listener (`L82-L110`) |

### 2.2 Backend Routes & Endpoints (All 91 CS Endpoints + Account Controls)

- **Mounted in [`server/src/routes/index.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/routes/index.js#L93-L110) and [`server/src/app.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/app.js#L72-L73):**

| Router & Prefix | Count | Exact Endpoints |
| :--- | :---: | :--- |
| **`curriculum.routes.js`** (`/api/v1/curriculum`) | **5** | `GET /current`, `POST /seed`, `PATCH /progress/:itemId`, `PATCH /projects/:projectId/hint`, `POST /review` (+ alias `PATCH /v1/progress/:itemId` in `index.js:110`) |
| **`progress.routes.js`** (`/api/v1/progress` & `/api/progress`) | **3** | `POST /events`, `GET /summary`, `GET /calendar` |
| **`csMentor.routes.js`** — Profile & Life (`/api/v1/cs-mentor`) | **12** | `GET /profile`, `PATCH /profile`, `POST /onboarding`, `POST /checkin`, `POST /reflection`, `POST /targeted-form`, `GET /life`, `POST /life`, `PATCH /life/:entryId`, `DELETE /life/:entryId`, `GET /export`, `DELETE /life-data` |
| **`csMentor.routes.js`** — Chat & Memory | **7** | `GET /threads`, `POST /threads`, `DELETE /threads/:threadId`, `GET /threads/:threadId/messages`, `POST /chat/stream`, `POST /threads/:threadId/stream`, `DELETE /memory/:memoryId` |
| **`csMentor.routes.js`** — Ledger | **6** | `GET /ledger/search`, `GET /ledger/summaries`, `POST /ledger/summaries`, `GET /ledger/day/:date`, `POST /ledger/day/:date/verdict`, `POST /ledger/sessions` |
| **`csMentor.routes.js`** — Direction, Audit & Opportunities | **10** | `GET /direction`, `POST /direction/generate`, `POST /direction/:planId/accept`, `POST /direction/:planId/quarterly-review`, `GET /curriculum-audit`, `POST /curriculum-audit/run`, `POST /curriculum-audit/suggestions/:suggestionId/decide`, `GET /opportunities`, `POST /opportunities/evaluate`, `POST /opportunities/:oppId/re-evaluate` |
| **`csMentor.routes.js`** — Time Coach | **6** | `GET /coach/overview`, `POST /coach/plan-day`, `POST /coach/replan-propose`, `POST /coach/nudge-respond`, `POST /coach/session-complete`, `POST /coach/apply-adaptation` |
| **`csMentor.routes.js`** — Breakdown, Projects & Build Verifier | **9** | `POST /breakdown`, `GET /projects`, `POST /projects/generate`, `PATCH /projects/:projectId`, `GET /github/status`, `POST /github/connect`, `DELETE /github/connect`, `GET /build-reviews`, `POST /build-reviews/verify` |
| **`csMentor.routes.js`** — Quests | **4** | `GET /quests`, `POST /quests/generate`, `POST /quests/:questId/decide`, `POST /quests/:questId/help` |
| **`csMentor.routes.js`** — Notifications | **7** | `GET /notifications`, `PATCH /notifications/settings`, `POST /notifications/subscribe`, `POST /notifications/test`, `POST /notifications/whatsapp-reply-ack`, `POST /notifications/:logId/read`, `POST /notifications/sweep` |
| **`csMentor.routes.js`** — Mindset, Ideas & Paths | **6** | `GET /command-dashboard`, `GET /mindset`, `GET /entrepreneur-ideas`, `POST /entrepreneur-ideas/incubate`, `GET /focused-paths`, `POST /focused-paths/toggle` |
| **`csMentor.routes.js`** — Wealth, Library, Mental Models & Money | **16** | `GET /wealth-ladder`, `POST /wealth-ladder/customize`, `POST /wealth-ladder/:rungIndex/celebrate`, `GET /founder-library`, `PATCH /founder-library/cap`, `POST /founder-library/:bookId/start`, `POST /founder-library/:bookId/log`, `GET /mental-models`, `POST /mental-models/:modelId/apply`, `POST /decision-journal/:journalId/retrospective`, `GET /money/overview`, `POST /money/rates/refresh`, `PATCH /money/preferences`, `POST /money/logs`, `DELETE /money/logs/:entryId`, `POST /money/migrate` |
| **`account.routes.js`** (`/api/v1/account`) | — | `POST /reset` (`modules.js`), `GET /export`, `POST /import` (`account.controller.js` — omits CS Mentor collections) |

### 2.3 Backend Controllers & Services

- **Controllers:** [`csMentor.controller.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/controllers/csMentor.controller.js) (696L), [`curriculum.controller.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/controllers/curriculum.controller.js) (85L), `progressEvents.controller.js`, [`account.controller.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/controllers/account.controller.js) (168L).
- **Middleware:** `auth.middleware.js` (`requireAuth`), `validate.middleware.js`, `csBuildUpload.middleware.js` (`server/uploads/cs_builds/<userId>`), `rateLimit.middleware.js`, `errorHandler.middleware.js`.
- **Services (18 total relevant to CS):**
  - `csBreakdownProjects.service.js` (436L), `csBuildVerification.service.js` (783L), `csCurrency.service.js` (703L), `csDirectionAudit.service.js` (685L), `csMentorChat.service.js` (313L), `csMentorLedger.service.js` (702L), `csMentorProfile.service.js` (440L), `csMindsetAndPaths.service.js` (692L), `csNotifications.service.js` (766L), `csOpportunity.service.js` (351L), `csQuests.service.js` (347L), `csTimeCoach.service.js` (726L), `csWealthLibraryMunger.service.js` (1,002L), `csWebResearch.service.js` (198L).
  - Shared/legacy services used by CS: `curriculum.service.js` (465L), `projectReviewService.js` (150L), `groqService.js` (821L), `progressEvents.service.js` (440L).

### 2.4 Models & Reset Registry Audit (33 Models Across 32 Files)

| Model(s) & File | User-Scoped? | Reset in `MODULE_REGISTRY.cs`? | Reset in `scope='everything'`? | Role |
| :--- | :---: | :---: | :---: | :--- |
| `CurriculumLevel` (`CurriculumLevel.js`) | No (Global Seed) | N/A (Preserve) | N/A (Preserve) | Holds 34 curriculum levels + Final Boss |
| `CsExchangeRateCache` (`CsExchangeRateCache.js`) | No (Shared Cache) | N/A (Preserve) | N/A (Preserve) | Cached USD/NGN FX rates |
| `Progress` (`Progress.js`) | Yes (`userId`) | **YES** | **YES** | Topic/project/requirement completion flags |
| `ProgressEvent` (`ProgressEvent.js`) | Yes (`userId`, `module: 'cs'`) | **YES** | **YES** | Unified Activity Calendar & streaks |
| `TrackState` (`TrackState.js`) | Yes (`userId`, `track: 'cs'`) | **YES** | **YES** | Current CS level, quota, streak, completedLevels |
| `DayLog` (`DayLog.js`) | Yes (`userId`) | **YES** (partial field clear) | **YES** | Legacy daily topic/project completed arrays |
| `CsBuildReview` (`CsBuildReview.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Verified build submissions & verdicts |
| `CsCurriculumOverride` (`CsCurriculumOverride.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Accepted topic/project curriculum modifications |
| `CsCurriculumAudit`, `CsCurriculumSuggestion` (`CsCurriculumSuggestion.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Curriculum audits & individual accept/reject proposals |
| `CsDailySchedule` (`CsDailySchedule.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Daily Learn/Build schedule blocks & replan proposals |
| `CsDayLedger` (`CsDayLedger.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Per-day CS hours learned/built, topics, verdicts |
| `CsDecisionJournal` (`CsDecisionJournal.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Munger decision records & retrospectives |
| `CsDirectionPlan` (`CsDirectionPlan.js`) | Yes | **NO — LEAK** | **NO — LEAK** | 3-Horizon career plans & quarterly reviews |
| `CsEntrepreneurIdea` (`CsEntrepreneurIdea.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Incubated startup ideas & ranked wedge pick |
| `CsFocusedTrackProgress` (`CsFocusedTrackProgress.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Stocks/Cloud/AI focused lesson completions |
| `CsFounderBook` (`CsFounderBook.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Books, chapters logged, reading cap state |
| `CsLedgerSummary` (`CsLedgerSummary.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Periodic weekly/monthly CS summaries |
| `CsMentalModelEntry` (`CsMentalModelEntry.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Mental models library & application logs |
| `CsMentorMessage` (`CsMentorMessage.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Persisted Mentor chat turns & sources |
| `CsMentorProfile` (`CsMentorProfile.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Onboarding, check-ins, memoryFacts, encrypted GitHub PAT, FX pref |
| `CsMentorThread` (`CsMentorThread.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Mentor chat threads |
| `CsMindsetSnapshot` (`CsMindsetSnapshot.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Daily Menace score & briefings |
| `CsMoneyLogEntry` (`CsMoneyLogEntry.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Naira-normalized income/cost cashflow entries |
| `CsNotificationLog` (`CsNotificationLog.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Dispatched notification logs & unread state |
| `CsNotificationSetting` (`CsNotificationSetting.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Channels, push subscriptions, quiet hours, slots |
| `CsOpportunity` (`CsOpportunity.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Friend/opportunity Gatekeeper verdicts (Adopted/Standby/Dropped) |
| `CsQuest` (`CsQuest.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Active/completed career & coding quests |
| `CsRichProject` (`CsRichProject.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Detailed project specs & per-project timelines |
| `CsStudySession` (`CsStudySession.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Completed/abandoned study/build timer blocks |
| `CsTopicBreakdown` (`CsTopicBreakdown.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Cached per-user topic breakdowns |
| `CsWealthLadder` (`CsWealthLadder.js`) | Yes | **NO — LEAK** | **NO — LEAK** | 11 Naira wealth rungs & milestone celebrations |
| `PersonalLifeEntry` (`PersonalLifeEntry.js`) | Yes | **NO — LEAK** | **NO — LEAK** | Private & shared life events/constraints |

**Disk Leak:** [`csBuildVerification.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csBuildVerification.service.js#L686-L688) stores uploaded build screenshots/videos in `server/uploads/cs_builds/<userId>/`, which is likewise never deleted in `modules.js` on reset.

### 2.5 Seeds, Prompts & Configurations Inventory

- **`server/src/seeds/curriculum.json` + `seedCurriculum.js`:**
  - `levels` array = `34` levels (`core: 10` [l0, l8, l1, l2, l3, l8b, l5, l6, l9, l13], `career: 6` [l14, l19, l20, l21, l22, l33], `levelup: 3` [l4, l7, l10], `specialize: 15` [l11, l12, l15, l16, l17, l18, l23, l24, l25, l27..l32]) + `boss: 1` = **35 total units**, **380 topics**, **76 projects**, **301 requirements**.
  - Opening level `l0` (`The Reset — JavaScript Foundations`, `hours: "40-60"`) packs **23 heterogeneous topics** (`var vs let vs const` -> closures -> async/await -> Fetch -> DOM -> DevTools) into one un-staged block and attaches `l0:p:0` (**Grade & Tip Calculator**) right next to `l0:t:0` (`var vs let vs const`).
- **Prompts:**
  - [`server/src/config/csMentorPrompt.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/csMentorPrompt.js) (221L): Section 1 baseline, Section 2B vision/ethics, Section 2C Naira-first, Section 2 human style, Section 3 rich UI fences, Section 4 honesty rules.
  - [`server/src/prompts/mentor.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/prompts/mentor.js) (21L) & [`drillInstructor.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/prompts/drillInstructor.js) (22L): Global dual-instructor personas + hard health/relationship rules (minimum 7h sleep, never push through pain/dizziness, never skip meals, Sunday rest & girlfriend time sacred, immediate warm support on hopelessness).
- **Configs & Server Boot:** [`env.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/env.js), [`engine.config.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/engine.config.js), [`dates.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/utils/dates.js), [`server.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/server.js) (`startNotificationScheduler` every 60s), [`app.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/app.js), [`server/.env.example`](file:///c:/Users/ojiom/Desktop/White%20Room/server/.env.example).

---

## 3. Before Diagram: Current CS Track Navigation & Cognitive Load

```mermaid
flowchart TD
    APP["App /cs (CSPage.jsx - 1,255 lines)"] --> TOP["Header + Overall % + Quota + AI Mentor Button"]
    TOP --> MISSION["Today's Mission + Pace Insights (Pairs l0:t:0 var/let with Grade Calculator)"]
    MISSION --> STRIP["Expandable Command Strip (CsCommandDashboardSection)"]
    STRIP --> TABS["15 Horizontal Tabs (TRACK_TABS)"]

    TABS --> T1["5 Curriculum Tabs: Core / Level Up / Specialize / Career / Boss"]
    T1 --> LPILLS["34 Level Pills + 16 Tag Filters + Topics + Projects"]
    LPILLS -->|Click Explain| TDRAWER["Drawer: CsTopicBreakdownDrawer"]
    LPILLS -->|Click AI Review| PMODAL["Modal: ProjectReviewModal"]

    TABS --> T2["Project Blueprints -> 5 Cards x 3 Sub-tabs (Reqs / Build / Hints)"]
    TABS --> T3["Command & Mindset -> 3 Sub-tabs + 3 Focused Track Switches"]
    TABS --> T4["Ladder, Books & Models -> 4 Sub-tabs (Ladder / Money FX / Library / Munger)"]
    TABS --> T5["Builds & Quests -> 3 Sub-tabs (Projects / Build Verifier / Starter Quests)"]
    TABS --> T6["Focus & Coach (750L Planner + LocalStorage Timer + Modals)"]
    TABS --> T7["Lock-In Alerts -> 4 Setup Guide Tabs"]
    TABS --> T8["Direction & Audit -> 2 Sub-tabs (Direction / Audit)"]
    TABS --> T9["Gatekeeper (6-Field Friend Idea Form)"]
    TABS --> T10["Profile & Life (1,010L) -> 3 Sub-tabs (Vision / Check-In / Life)"]
    TABS --> T11["Progress Ledger (613L) -> Duplicates /calendar"]

    TOP -->|Click AI Mentor| MDRAWER["Floating Drawer: CsMentorDrawer (No tools, no current time)"]
```

---

## 4. Beginner Lens Walkthrough (Current Experience)

Evaluating `/cs` today as an **absolute beginner** opening Room Zero on Day 1:

1. **Do I know what to do next?**  
   **No.** The screen opens with 5 competing attention magnets at once: `"Overall Curriculum"`, `"Daily Quota"`, `"Today's Mission"`, `"CS Command Telemetry"` (with `"Menace: 0"` & `"Rung 0"`), `"AI Mentor"`, and 15 top-level tabs. Worse, `Today's Mission` shows `var vs let vs const` right above `Next Project Requirement: Grade & Tip Calculator`, while `Builds & Quests` pre-seeds `"Build Your Proof-of-Work Engineering Portfolio"`, `"Craft a 1-Page Impact CV"`, and `"Send 3 Cold Outreach Messages"` due in 1–7 days — before the learner knows what a function, terminal, or portfolio even is.
2. **Is there jargon I was not taught?**  
   **Severe.** Day-1 screens contain unexplained terms everywhere: `"Generation 4 Individuality"`, `"Temporal Dead Zone"`, `"Lexical Environment"`, `"Hoisting"`, `"Zero-Trust Perimeter"`, `"Argon2id"`, `"BullMQ"`, `"ATS-friendly CV"`, `"Paystack webhook idempotency"`, `"Menace Score"`, `"Munger Inversion"`. Even the built-in `var vs let vs const` breakdown uses `"Temporal Dead Zone"`, `"enclosing function"`, `"ESLint"`, and `"closure"` inside its opening paragraph.
3. **Am I overwhelmed?**  
   **Yes.** `15` top-level tabs + `25` nested sub-tabs + `1,010`-line multi-tab Profile/Onboarding form + a single Level 00 dumping `23` JS topics from variables all the way to Chrome DevTools Network debugging with no duration structure or checkpoints.
4. **Do I feel supported?**  
   **Inconsistent.** The Mentor chat drawer (`csMentorPrompt.js`) now has warm, human-sounding style rules, **but** it sits hidden behind a button, guesses wrong clock times (`2:14 am` at `19:54`), cannot start a timer or open a lesson or put an actionable Plan Card in the chat, and `CsMindsetAndPathsPanel` simultaneously pushes `"Menace Mode"` lines like `"Nobody is coming to rescue a half-hearted week"`.

---

## 5. Defect Register (Requirements F1–F13 & Systemic Engineering Defects S1–S5)

### 5.1 Summary Defect Register

| ID | Defect / Requirement | Exact Root Cause (`file:line`) | Severity |
| :---: | :--- | :--- | :---: |
| **F1** | Shallow, jargony topic breakdowns; generic fallback & unrealistic single-topic projects | [`csBreakdownProjects.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csBreakdownProjects.service.js#L43-L182) (`howItWorks` fallback 1 sentence; `var/let` explainer uses TDZ/closures without defining; `maxTokens: 2800` / no word-length or readability check; no code-output execution check); [`CsTopicBreakdownDrawer.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsTopicBreakdownDrawer.jsx#L145-L291) | High |
| **F2** | Prerequisite-blind project assignment (`Grade & Tip Calculator` paired with `var/let/const`) | [`curriculum.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/curriculum.service.js#L188-L216) grabs `uncheckedTopics[0]` + first unfinished `proj.reqs[0]` in `l0`; [`CSPage.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/CSPage.jsx#L505-L537); [`csBreakdownProjects.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csBreakdownProjects.service.js#L231-L301) has zero concept mastery gate | Critical |
| **F3** | Mentor is not smart & **hallucinates time (`2:14 am` when `19:54`)**; lacks state/memory/tools | **Root Cause:** [`csMentorPrompt.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/csMentorPrompt.js#L99-L221) prints only `Timezone: Africa/Lagos` (L113) with **zero current date/time/weekday**; [`csMentorChat.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csMentorChat.service.js#L171-L243) passes no clock object and exposes **zero tools** (`get_now`, etc.). **Secondary time bugs:** UTC date `toISOString().slice(0,10)` in [`CsProfileAndLifePanel.jsx:91`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsProfileAndLifePanel.jsx#L91), [`CsProgressLedgerPanel.jsx:17`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsProgressLedgerPanel.jsx#L17), [`CsWealthLibraryMungerPanel.jsx:55`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsWealthLibraryMungerPanel.jsx#L55), [`CalendarPage.jsx:138`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/CalendarPage.jsx#L138); host-local `setDate`/`toLocaleDateString` in [`curriculum.service.js:247-253`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/curriculum.service.js#L247-L253) | Critical |
| **F4** | No beginner staging, no durations, overwhelming starter tasks & portfolio ignorance | [`curriculum.json`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/seeds/curriculum.json) lumps 23 JS topics in `l0` with no computers/web/tools stage; [`csQuests.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csQuests.service.js#L18-L169) auto-seeds `Portfolio`, `CV`, `LinkedIn`, `Cold Outreach` on Day 1 for beginners | High |
| **F5** | No proactive portfolio standard guide, config-driven targets, or profile-level portfolio review | [`csBuildVerification.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csBuildVerification.service.js#L59-L64) only parses single `/owner/repo` URLs (cannot review GitHub profile URLs, languages API, or case studies); no config-driven portfolio standard | High |
| **F6** | AI-era career fears & alternative earning paths siloed in tabs instead of chat | [`CsDirectionAndAuditPanel.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsDirectionAndAuditPanel.jsx), [`CsMindsetAndPathsPanel.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsMindsetAndPathsPanel.jsx), [`csWebResearch.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csWebResearch.service.js#L170-L175) relies on keyword regex and isn't exposed as an AI tool | Medium |
| **F7** | Missing stage durations, day counting, overrun alerts, tests, non-repeat guarantees, failure logs & revisions | [`CurriculumLevel.js:83-86`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/models/CurriculumLevel.js#L83-L86) only stores string `hours: "40-60"`; [`curriculum.service.js:299-440`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/curriculum.service.js#L299-L440) advances levels strictly by user clicking checkboxes — zero stage tests, zero `QuestionFingerprint`, zero `FailedTestLog`, zero `RevisionTask`, zero overrun detection | Critical |
| **F8** | Navigation explosion & cognitive overload across 15 tabs + 25 sub-tabs | [`CSPage.jsx:51-67`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/CSPage.jsx#L51-L67) plus 7 sub-tabbed workspace panels; Mentor drawer is isolated instead of being all those capabilities | Critical |
| **F9** | Mentor cannot proactively message in chat, control timers, or manage coding time | [`useCsFocusTimer.js:23,160-182`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/hooks/useCsFocusTimer.js#L23) keeps timer strictly in browser `localStorage`; [`csNotifications.service.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csNotifications.service.js#L504-L744) writes only to `CsNotificationLog` (never into Mentor chat); quiet hours default `23:00` ([`CsNotificationSetting.js:67`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/models/CsNotificationSetting.js#L67)) with no daily cap/snooze/mute/per-type controls | High |
| **F10** | Plans do not appear or update inside the conversation with Accept/Adjust & version history | [`csMentorChat.service.js:23-69`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csMentorChat.service.js#L23-L69) only parses `<!--MEMORY_FACT-->` and `<!--TARGETED_FORM-->`; no `PlanCard`, no `CsPlanVersion`, no tool-driven plan mutations | High |
| **F11** | Encouragement vs hype/guilt & missing persistent hopelessness safeguard in CS Mentor | [`csMentorPrompt.js`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/csMentorPrompt.js) omits the persistent low-mood/hopelessness rule that exists in [`prompts/mentor.js:20`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/prompts/mentor.js#L20); [`csMindsetAndPaths.service.js:366`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csMindsetAndPaths.service.js#L366) outputs `"Nobody is coming to rescue a half-hearted week"` | Medium |
| **F12** | Friend money tips require opening a separate 6-field tab instead of pasting in chat | [`CsOpportunityGatekeeperPanel.jsx:24-72`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsOpportunityGatekeeperPanel.jsx#L24-L72) and [`csOpportunity.service.js:109-319`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csOpportunity.service.js#L109-L319) have no chat tool bridge | High |
| **F13** | Layered technical debt instead of cohesive CS module architecture | Incremental Phases 1–7 stacked panels without deprecating/merging legacy UIs or updating shared registries | High |
| **S1** | **Reset Registry & Export Leak** | [`modules.js:40-69, 297-372`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/modules.js#L40-L69) forgets 27 CS Mentor/Life collections + `uploads/cs_builds/<userId>`; [`account.controller.js:42-88`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/controllers/account.controller.js#L42-L88) forgets CS Mentor collections on export | Critical |
| **S2** | `streamChat` resilience & tool-call gap | [`groqService.js:505-573`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/groqService.js#L505-L573) omits `tools`, TPD fast-fail check (which `completeChat` has at L445), and Retry-After backoff on streaming | High |
| **S3** | Stale hardcoded counts in UI | [`CSPage.jsx:323,376`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/pages/CSPage.jsx#L323) displays `"357 Topics · 71 Projects"` instead of dynamic counts (`380` / `76`) | Low |
| **S4** | SSRF redirect & DNS rebinding exposure in URL checker | [`csBuildVerification.service.js:94-117, 295-300`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csBuildVerification.service.js#L94-L117) sets `redirect: 'follow'` (redirect to `http://127.0.0.1` or `169.254.169.254` bypasses pre-fetch host check) and skips DNS lookup / IPv6 ULA (`fc00::/7`) / IPv4-mapped IPv6 (`::ffff:127.0.0.1`) checks | High |
| **S5** | Static 1,010-line form onboarding | [`CsProfileAndLifePanel.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsProfileAndLifePanel.jsx) expects learners to fill giant profile/finance forms instead of a friendly conversation ending in a Plan Card | Medium |

### 5.2 Deep-Dive: Why the Mentor Guessed `2:14 am` at `19:54` (F3 Root Cause)

Tracing the exact runtime path when a user asks `"What time is it?"` or asks for a time-aware study plan:
1. [`CsMentorDrawer.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsMentorDrawer.jsx) posts `{ threadId, message, extraContext }` to `POST /api/v1/cs-mentor/chat/stream`. Note `extraContext` only carries `{ activeTab, currentLevelId, currentLevelTitle, todaysMissionTopics }` (`CSPage.jsx:1226-1231`) — no clock.
2. [`csMentorChat.service.js:171-226`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csMentorChat.service.js#L171-L226) fetches `aiCtx`, `curriculumState`, `recentLedgers`, `historyMsgs`, and `moneyOverview`, and calls `buildCsMentorSystemPrompt(...)`. It never calls `toLocalTimeString` or `new Date()` for prompt injection and registers **zero** tools (`groqService.js:534-543`).
3. [`csMentorPrompt.js:113`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/config/csMentorPrompt.js#L113) writes literally one line: `Timezone: ${profile.timezone || 'Africa/Lagos'}` — followed only by `Latest Daily Check-In (YYYY-MM-DD)` (a date string with no clock) and `Recent Progress Ledger` (`localTime` is not even attached inside `formatDayLedgerResponse`).
4. Left blind, Groq's autoregressive completion guesses a plausible-looking time (`2:14 am`) — creating instant distrust when the user checks their watch (`19:54`).

---

## 6. Duplicated & Overlapping Features Matrix

| Overlap Area | Surface A (Legacy / Duplicate) | Surface B (Newer / Alternate) | Impact on Beginner |
| :--- | :--- | :--- | :--- |
| **1. Project Code Review** | `POST /curriculum/review` + [`ProjectReviewModal.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ProjectReviewModal.jsx) (pasted snippets only) | `POST /cs-mentor/build-reviews/verify` + [`CsBuildsAndQuestsPanel.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/cs/CsBuildsAndQuestsPanel.jsx) (`verify` sub-tab) | Confusion over which `"Review"` button actually inspects GitHub vs pasted code |
| **2. Project Catalogues** | `CurriculumLevel.projects` + [`ProjectBlueprintGallery.jsx`](file:///c:/Users/ojiom/Desktop/White%20Room/client/src/components/ProjectBlueprintGallery.jsx) | `CsRichProject` (`csBreakdownProjects.service.js` + `Builds & Quests`) | Two separate project progress trackers that don't share unlock gates |
| **3. Data Export** | `GET /api/v1/account/export` ([`account.controller.js:42`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/controllers/account.controller.js#L42)) | `GET /api/v1/cs-mentor/export` ([`csMentorProfile.service.js:363`](file:///c:/Users/ojiom/Desktop/White%20Room/server/src/services/csMentorProfile.service.js#L363)) | Neither exports the whole user record cleanly |
| **4. Progress Ledger & Day Views** | `Progress Ledger` tab (`CSPage`) + `CsDayLedger` | `/calendar` (`CalendarPage.jsx:766+` already embeds `CsDayLedger` search & drawer) | Duplicate ledger UIs inside `/cs` and `/calendar` |
| **5. Daily Availability / Check-In** | `Profile & Life -> Daily Check-In` (`POST /cs-mentor/checkin`) | `Focus & Coach -> Am I Free? Plan Day` (`POST /cs-mentor/coach/plan-day`) | Both ask `"free today / hours / energy"` in two different tabs |
| **6. Dual Mentor Persona Systems** | Global `InstructorMessage` (`prompts/mentor.js` & `drillInstructor.js`) | CS Mentor Drawer (`csMentorPrompt.js`) + `ProjectReviewModal` ad-hoc dual prompts | Disjoint mentor memory & inconsistent tone controls |
| **7. Career & Learning Paths** | `Direction & Audit -> 3 Horizons` | `Command & Mindset -> Investing, Cloud & AI Paths` | Overlapping strategy prose scattered across separate tabs |

---

## 7. Feature Disposition Table (`Keep`, `Merge into Mentor`, `Remove + Migration Path`)

Every existing feature/surface is accounted for below — **zero user data or capability is dropped without a migration path**:

| Existing Page / Feature / Tab | Disposition | Migration Path / New Home in Redesign |
| :--- | :---: | :--- |
| **Mentor Chat (`CsMentorDrawer` + `CsMentorMessageRenderer`)** | **Keep & Elevate** | Becomes the default CS Track home (`Mentor`), upgraded with tool calling, authoritative time injection, streaming cards, and rolling memory summary |
| **Core / Level Up / Specialize / Career / Boss (`curriculum.json`)** | **Keep & Restructure** | Re-organized into beginner-first staged `Roadmap` (`StageDefinition` overlaying `curriculum.json` IDs; existing `Progress` migrates cleanly into `CsStageProgress`) |
| **Deep Topic Breakdown (`CsTopicBreakdownDrawer`)** | **Keep & Rewrite** | Upgraded to 700–1,200w grade-8 lessons + glossary + verified sandbox code + `Simpler`/`Deeper` actions, opened inline from Mentor (`open_lesson`) or `Roadmap` |
| **Focus Timer & Session Logging (`useCsFocusTimer`, `CsTimeCoachPanel`, `CsStudySession`)** | **Keep & Merge Timer into Server + Chat** | Server-side `CsActiveTimer` controlled by Mentor (`start_timer`, `pause_timer`, `stop_timer`, `get_timer`) and `Today` strip; `CsStudySession` & `/calendar` sync kept intact |
| **Daily Block Schedule & Replan (`CsDailySchedule`, `plan-day`, `proposeReplan`)** | **Merge into Mentor** | Replaced by `PlanCard` inside chat (`show_plan`, `update_plan` with Accept/Adjust + `CsPlanVersion`) |
| **Profile & Onboarding Forms (`CsProfileAndLifePanel` `vision`/`checkin`)** | **Merge into Mentor** | Replaced by conversational onboarding in chat + `get_user_state` / `log_progress` / `save_note`; editable compact preferences drawer for timezone & voice |
| **Personal Life & Privacy (`PersonalLifeEntry`, `isPrivate` boundary)** | **Keep Capability, Merge Intake into Mentor & Preferences** | `save_note` tool + quick private note drawer preserves strict `isPrivate: true` exclusion from AI calls (`buildPrivacySafeAiContext`) |
| **Direction Finder & AI-Era Strategy (`CsDirectionAndAuditPanel` -> `direction`)** | **Merge into Mentor** | `propose_paths` tool + pinned `PathsAndEarningCard` in chat + `CsPlanVersion`; existing `CsDirectionPlan` records remain readable |
| **Non-Destructive Curriculum Audit (`CsCurriculumAudit`, `CsCurriculumSuggestion`, `CsCurriculumOverride`)** | **Merge into Mentor + `Roadmap`** | Mentor proposes curriculum additions inside `PlanCard` (`update_plan`); `CsCurriculumOverride` still renders inline inside `Roadmap` — never auto-overwrites `curriculum.json` |
| **Opportunity Gatekeeper (`CsOpportunityGatekeeperPanel`)** | **Merge into Mentor** | Replaced by `add_friend_note` tool & `FriendNoteVerdictCard` in chat (`CsFriendNote` + existing `CsOpportunity` history migrated idempotently) |
| **Project Blueprints (`ProjectBlueprintGallery`) + Legacy `ProjectReviewModal`** | **Remove Legacy Modal/Tab -> Migrate to `Build`** | Unify into `Build` view's stage-gated mini-project catalog + `CsPortfolioReview`; legacy `Progress` requirement checkoffs migrate into `Build` milestone/concept completion |
| **Build Verifier & Rich Projects (`CsBuildsAndQuestsPanel` `projects`/`verify`)** | **Keep Core Evidence Engine -> Merge into `Build` + Mentor** | GitHub API + SSRF-hardened live URL + screenshot inspection evolve into `Build` Portfolio Review + `request_portfolio_review` tool; existing `CsRichProject` & `CsBuildReview` records migrate cleanly |
| **Starter Quests (`CsBuildsAndQuestsPanel` `quests`, `STARTER_CAREER_QUESTS`)** | **Remove Forced Day-1 Auto-Seeding -> Migrate to Stage-Gated Milestones** | Stop seeding CV/LinkedIn/Cold Outreach on Day 1; convert career quests into late-stage optional suggestions triggered by `Mentor` once prerequisites are met; existing user quests preserved in migration archive |
| **Lock-In Notifications (`CsNotificationsPanel`, `CsNotificationSetting`, `CsNotificationLog`)** | **Keep Scheduler -> Merge UX into Chat + Preferences Sheet** | `CsNudge` delivers directly into Mentor chat + app badge + optional VAPID Web Push; notification controls (quiet hours `22:00–06:30`, cap, snooze, mute, per-type toggles, optional Telegram/Email) move into a clean Settings sheet |
| **Progress Ledger Tab (`CsProgressLedgerPanel`)** | **Remove Duplicate CS Tab -> Keep `/calendar` Canonical** | `/calendar` already displays `CsDayLedger`, search, and summaries (`CalendarPage.jsx:766+`); chat `log_progress` & `get_user_state` handle in-track logging & review |
| **Command Strip & Mindset/Menace Tab (`CsCommandDashboardSection`, `CsMindsetAndPathsPanel`)** | **Merge into `Today` Strip + Mentor** | Remove permanent clutter strip & separate tab; warm encouraging check-ins, burnout guard, `propose_paths` (Cloud/AI/Investing/Earning), and entrepreneurship idea triage (`add_friend_note`/`propose_paths`) run directly in Mentor chat |
| **Ladder, Money Log, Founder Library & Munger Tab (`CsWealthLibraryMungerPanel`)** | **Merge into Mentor + `Build` / Compact Money Drawer** | Remove top-level tab explosion; retain backend Naira/FX & Decision/Book services accessible conversationally (`save_note`, `log_progress`, `propose_paths`) and via an optional compact Finance/Journal drawer link if the user wants raw tables without cluttering primary nav |
