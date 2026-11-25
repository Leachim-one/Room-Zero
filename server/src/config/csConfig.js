/**
 * Room Zero CS Track — Centralized Configuration (Phase C1+)
 * Approved defaults, beginner-first stage definitions, and portfolio standard.
 */

import { DEFAULT_PORTFOLIO_STANDARD } from './csPortfolioStandard.js';

export const CS_CONFIG = {
  DEFAULT_TZ: 'Africa/Lagos',
  STAGE_PASS_MARK_PCT: 75,
  SLEEPING_HOURS_DEFAULT: {
    start: '22:00',
    end: '06:30',
  },
  DAILY_NUDGE_CAP_DEFAULT: 3,
  TIMER_MAX_AUTO_END_SEC: 4 * 3600, // 4 hours max before auto check-in
  ROLLING_SUMMARY_TRIGGER_MSGS: 16,
  ROLLING_SUMMARY_STRIDE: 8,
  RECENT_MESSAGES_WINDOW: 10,
  PROJECT_GATE_MIN_MASTERY_PCT: 70,

  LESSON_STANDARDS: {
    VERSION: 'v1',
    MIN_WORDS_STANDARD: 700,
    MAX_WORDS_STANDARD: 1200,
    MAX_FK_GRADE_STANDARD: 8.0,
    MIN_WORDS_SIMPLER: 320,
    MAX_WORDS_SIMPLER: 750,
    MAX_FK_GRADE_SIMPLER: 6.5,
    MIN_WORDS_DEEPER: 750,
    MAX_WORDS_DEEPER: 1500,
    PREFETCH_COUNT: 3,
    SANDBOX_VERSION: 'iframe-worker-v1',
  },

  /**
   * Beginner-first JavaScript stages layered cleanly over curriculum.json level `l0`
   * (starts directly at JS Variables — zero prelude detour, zero premature projects).
   */
  BEGINNER_JS_STAGES: [
    {
      stageId: 's1_js_vars',
      order: 1,
      phase: 'beginner',
      title: 'JavaScript Basics I: Variables, Types & Strings',
      plainSummary:
        'Learn how JavaScript stores text, numbers, and booleans using const and let without touching overwhelming app projects yet.',
      plannedDays: 4,
      plannedHours: 6,
      levelId: 'l0',
      topicIds: ['l0:t:0', 'l0:t:1', 'l0:t:4'],
      conceptTags: ['js_variables', 'js_types', 'js_strings'],
      allowedProjectIds: [],
      prerequisiteStageIds: [],
      objectives: [
        'Choose between const and let cleanly and avoid var pitfalls',
        'Distinguish strings, numbers, booleans, null, undefined, and objects',
        'Format text dynamically with template literals',
      ],
    },
    {
      stageId: 's2_js_ops',
      order: 2,
      phase: 'beginner',
      title: 'JavaScript Basics II: Operators & Strict Equality',
      plainSummary:
        'Do math reliably in code, combine conditions with AND/OR, and understand why === prevents subtle bugs.',
      plannedDays: 3,
      plannedHours: 5,
      levelId: 'l0',
      topicIds: ['l0:t:2', 'l0:t:3'],
      conceptTags: ['js_coercion', 'js_operators'],
      allowedProjectIds: [],
      prerequisiteStageIds: ['s1_js_vars'],
      objectives: [
        'Compare values safely with === and !== instead of ==',
        'Combine arithmetic, comparison, logical, and ternary expressions',
      ],
    },
    {
      stageId: 's3_js_cond',
      order: 3,
      phase: 'beginner',
      title: 'Decisions in Code: Conditionals',
      plainSummary:
        'Make your programs decide between different paths with if/else and switch — unlocking your first realistic mini-projects.',
      plannedDays: 4,
      plannedHours: 6,
      levelId: 'l0',
      topicIds: ['l0:t:5'],
      conceptTags: ['js_conditionals'],
      allowedProjectIds: ['l0:p:0'],
      prerequisiteStageIds: ['s2_js_ops'],
      objectives: [
        'Branch cleanly with if / else if / else and switch statements',
        'Build a multi-rule calculator once variables, operators, and conditionals are mastered',
      ],
    },
    {
      stageId: 's4_js_loops',
      order: 4,
      phase: 'beginner',
      title: 'Repeating Work: Loops',
      plainSummary:
        'Automate repetitive calculations and list scanning with for, while, and for...of loops.',
      plannedDays: 4,
      plannedHours: 6,
      levelId: 'l0',
      topicIds: ['l0:t:6'],
      conceptTags: ['js_loops'],
      allowedProjectIds: [],
      prerequisiteStageIds: ['s3_js_cond'],
      objectives: ['Iterate counts and collections safely without infinite loops'],
    },
    {
      stageId: 's5_js_funcs',
      order: 5,
      phase: 'beginner',
      title: 'Reusable Code: Functions, Scope & Closures',
      plainSummary:
        'Package logic into reusable functions, understand where variables live, and see how closures remember values.',
      plannedDays: 5,
      plannedHours: 8,
      levelId: 'l0',
      topicIds: ['l0:t:7', 'l0:t:8', 'l0:t:9', 'l0:t:10'],
      conceptTags: ['js_functions', 'js_scope', 'js_closures'],
      allowedProjectIds: [],
      prerequisiteStageIds: ['s4_js_loops'],
      objectives: [
        'Write arrow and standard functions with default/rest/spread parameters',
        'Reason clearly about block scope, function scope, and closures',
      ],
    },
    {
      stageId: 's6_js_data',
      order: 6,
      phase: 'beginner',
      title: 'Organizing Data: Arrays, Objects & Modules',
      plainSummary:
        'Store real lists and structured records with map/filter/reduce, destructuring, classes, and ES Modules.',
      plannedDays: 6,
      plannedHours: 10,
      levelId: 'l0',
      topicIds: ['l0:t:11', 'l0:t:12', 'l0:t:13', 'l0:t:14', 'l0:t:15', 'l0:t:16'],
      conceptTags: ['js_arrays', 'js_objects', 'js_modules'],
      allowedProjectIds: [],
      prerequisiteStageIds: ['s5_js_funcs'],
      objectives: [
        'Transform arrays cleanly using map, filter, reduce, and find',
        'Structure objects, destructure data, and split files via import/export',
      ],
    },
    {
      stageId: 's7_js_async',
      order: 7,
      phase: 'beginner',
      title: 'Talking to APIs: Errors, Promises & Fetch',
      plainSummary:
        'Handle failures cleanly with try/catch and fetch live data over the internet using async/await and JSON.',
      plannedDays: 5,
      plannedHours: 8,
      levelId: 'l0',
      topicIds: ['l0:t:17', 'l0:t:18', 'l0:t:19', 'l0:t:20'],
      conceptTags: ['js_errors', 'js_async', 'js_fetch'],
      allowedProjectIds: [],
      prerequisiteStageIds: ['s6_js_data'],
      objectives: [
        'Handle errors intentionally with try/catch',
        'Fetch JSON APIs safely with async/await and promises',
      ],
    },
    {
      stageId: 's8_js_dom',
      order: 8,
      phase: 'beginner',
      title: 'Interactive Pages: DOM & Chrome DevTools',
      plainSummary:
        'Connect JavaScript to real browser buttons, inputs, and pages — unlocking interactive web apps.',
      plannedDays: 5,
      plannedHours: 8,
      levelId: 'l0',
      topicIds: ['l0:t:21', 'l0:t:22'],
      conceptTags: ['js_dom', 'js_devtools'],
      allowedProjectIds: ['l0:p:1', 'l0:p:2'],
      prerequisiteStageIds: ['s7_js_async'],
      objectives: [
        'Read inputs, update HTML elements, and inspect network/console errors in DevTools',
      ],
    },
  ],

  /**
   * Config-driven Portfolio Standard (Approved 2-Tier: 4 Core + 1 Capstone = 5 total).
   */
  PORTFOLIO_STANDARD: DEFAULT_PORTFOLIO_STANDARD,

  /**
   * Career Counsellor & Proactive AI-Era Check-In Config (Phase C6).
   */
  CAREER_COUNSELLOR: {
    PROACTIVE_COOLDOWN_DAYS: 14,
    PROACTIVE_MIN_DAYS_ON_STAGE: 4,
    VERSION: 'v1',
  },
};
