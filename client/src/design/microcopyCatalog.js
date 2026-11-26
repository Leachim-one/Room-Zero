/**
 * Proposed Microcopy Simplification Catalogue (Phase D2 — Pending User Approval)
 * Brand nouns (Room Zero, Body Forge, Chess Lab, Crucible Pressure Index, Igbo Studio)
 * are preserved unchanged. Only developer-jargon, ALL-CAPS terminal prefixes, and "//"
 * decorations are simplified to calm plain language.
 */
export const MICROCOPY_CHANGES = [
  {
    id: 'MC-01',
    location: 'AppHeader subtitle (`AppHeader.jsx`)',
    before: 'ADAPTIVE CRUCIBLE',
    after: 'Removed / Personal Workspace',
    rationale: 'Removes uppercase 10px monospace sub-brand noise beside Room Zero header lockup.',
    ref: 'O9',
  },
  {
    id: 'MC-02',
    location: 'Auth (`LoginPage.jsx`, `RegisterPage.jsx`)',
    before: 'Trainee Email / Passphrase / Identify yourself to enter the crucible / Enter Crucible',
    after: 'Email / Password / Sign in to continue your training / Sign in',
    rationale: 'Replaces dramatic sci-fi form copy with familiar, calm sign-in language.',
    ref: 'O9',
  },
  {
    id: 'MC-03',
    location: 'Module page eyebrows (`LanguagesPage`, `BodyweightPage`, `CardioShell`)',
    before: 'MODULE 03 // POLYGLOT LAB, MODULE 04 // BODY FORGE, AEROBIC CONDITIONING // GPS TELEMETRY',
    after: 'Languages, Body Forge, Outdoor Cardio',
    rationale: 'Eliminates terminal "//" prefixes and internal module numbering.',
    ref: 'O9',
  },
  {
    id: 'MC-04',
    location: 'Body Forge Skill Tree (`SkillTreePage.jsx`)',
    before: '7 Pattern Ladders / Skill Tree (DAG) / XP Ledger (0) / Placement Check',
    after: 'Pattern ladders / Skill tree / XP history (0) / Placement check',
    rationale: 'Replaces computer-science graph/accounting jargon (DAG, Ledger) with natural plain English in sentence case.',
    ref: 'O2',
  },
  {
    id: 'MC-05',
    location: 'Cardio Road Safety Banner (`CardioShell.jsx`)',
    before: 'PRACTICAL ROAD SAFETY // LAGOS ROAD WORK + GOT IT, STAY ALERT',
    after: 'Road awareness in Lagos + Got it',
    rationale: 'Removes "//" uppercase drama and allows clean stacked button copy.',
    ref: 'O5',
  },
  {
    id: 'MC-06',
    location: 'Cardio GPS Pill (`CardioShell.jsx`, `cardioTrackingUtils.js`)',
    before: 'LOCKING GPS, ACCURACY 160M + MISSION CONTROL',
    after: 'Locking GPS · ±160 m + Route planner',
    rationale: 'Shortens status copy so it sits in a calm top strip without colliding with map scrubber; replaces "Mission Control".',
    ref: 'O4',
  },
  {
    id: 'MC-07',
    location: 'Body Forge Workout Completion & Safety (`BodyweightPage.jsx`)',
    before: 'Workout Logged // Crucible Auto-Completed + Safety Protocol',
    after: 'Workout logged + Form & recovery notes',
    rationale: 'Friendly human workout feedback; removes "//" and harsh emergency-sounding protocol label on everyday guidance.',
    ref: 'O9',
  },
  {
    id: 'MC-08',
    location: 'Languages Audio Dictation (`LanguagesPage.jsx`)',
    before: 'FRENCH AUDIO DICTATION // SENTENCE & STORY + 📖 Story / 📝 Sentence / Play Normal (1.0x)',
    after: 'French dictation + Story / Sentence (icons from lucide-react) + Play 1× / Slow 0.75× / Stop',
    rationale: 'Replaces emojis with consistent line icons, removes "//", and unifies audio button widths for mobile alignment.',
    ref: 'O6',
  },
  {
    id: 'MC-09',
    location: 'Cognitive Drills Outcomes (`DrillPage.jsx`)',
    before: 'LEVEL UP // ACCELERATED, HOLD TIGHT // TIGHTENED TIME PRESSURE, CRITICAL PRESSURE',
    after: 'Level up — pace increased / Steady — slightly tighter clock / Heavy load',
    rationale: 'Plain-language feedback consistent with the shared PressureMeter component.',
    ref: 'O9',
  },
  {
    id: 'MC-10',
    location: 'Dashboard Gauge (`PressureGauge.jsx`, `DashboardPage.jsx`)',
    before: 'NOMINAL / ELEVATED TENSION / CRITICAL PRESSURE + Day Closed // Adaptation Debrief',
    after: 'Steady / Busy / Heavy load + Daily summary',
    rationale: 'Matches calm Gentler Streak–inspired readiness tone alongside Crucible Pressure Index brand name.',
    ref: 'O9',
  },
  {
    id: 'MC-11',
    location: 'Calendar Eyebrow & Search (`CalendarPage.jsx`)',
    before: 'PROGRESS LEDGER + CS Ledger search: "When did I..."',
    after: 'Training log & schedule + Search CS topics or milestones…',
    rationale: 'Fits mobile input width cleanly without truncation and removes "Ledger".',
    ref: 'O3, O9',
  },
  {
    id: 'MC-12',
    location: 'Bottom Navigation (`RootLayout.jsx`)',
    before: '9px uppercase: DASH, CS, DRILLS, LANG, FORGE, CHESS, CAL',
    after: '12px sentence case: Today, CS, Drills, Languages, Body, Chess, Calendar',
    rationale: 'Plain words readable at 12px without abbreviations where space fits (Home/Today, CS, Drills, Lang, Forge, Chess, Cal if needed on 360px — verified in D3).',
    ref: 'O10',
  },
];
