import { CS_CONFIG } from '../config/csConfig.js';
import { CsConceptMastery } from '../models/CsConceptMastery.js';
import { ensureUserStagesInitialized } from './csStageCatalog.service.js';

export const CURATED_BEGINNER_PROJECT_CATALOG = [
  {
    id: 'l0:p:0',
    title: 'Grade & Tip Calculator',
    minStageId: 's3_js_cond',
    minStageOrder: 3,
    requiredConcepts: [
      'js_variables',
      'js_types',
      'js_strings',
      'js_coercion',
      'js_operators',
      'js_conditionals',
    ],
    keywords: ['calculator', 'tip', 'grade', 'bmi', 'grade & tip calculator'],
    tier: 'mini',
    estimatedHours: 3,
    description:
      'Compute a letter grade, split bills cleanly with tip rules, and handle edge numbers like 0 or invalid strings without crashing.',
    deliverables: [
      'Handle strict === comparisons and explicit Number() conversion',
      'Compute A–F grades cleanly in descending threshold order',
      'Format human-readable Naira/percent totals via template literals',
    ],
  },
  {
    id: 'm3_danfo_fare',
    title: 'Lagos Danfo / Bus Fare Estimator',
    minStageId: 's3_js_cond',
    minStageOrder: 3,
    requiredConcepts: ['js_variables', 'js_operators', 'js_conditionals'],
    keywords: ['fare', 'bus', 'danfo', 'transport', 'shipping', 'commute'],
    tier: 'mini',
    estimatedHours: 2,
    description:
      'Calculate daily transport fare across short, medium, and express zones with peak-hour and weekend rules.',
    deliverables: [
      'Clean if/else if/else zone pricing brackets',
      'Peak multiplier math rounded accurately',
      'Input validation for negative or zero stops',
    ],
  },
  {
    id: 'm4_expense_cli',
    title: 'Weekly Expense & Airtime Totals Runner',
    minStageId: 's4_js_loops',
    minStageOrder: 4,
    requiredConcepts: ['js_variables', 'js_operators', 'js_conditionals', 'js_loops'],
    keywords: ['expense', 'spending', 'airtime', 'summary', 'loop', 'totals'],
    tier: 'mini',
    estimatedHours: 3,
    description:
      'Loop over seven days of spending logs to compute weekly totals, highest single day spend, and budget warnings.',
    deliverables: [
      'Use for...of or bounded for loops without off-by-one bugs',
      'Track running sum and max spend across 7+ entries',
      'Flag days exceeding daily threshold',
    ],
  },
  {
    id: 'm5_quiz_engine',
    title: 'Reusable Console Quiz Engine',
    minStageId: 's5_js_funcs',
    minStageOrder: 5,
    requiredConcepts: ['js_conditionals', 'js_loops', 'js_functions', 'js_scope'],
    keywords: ['quiz', 'trivia', 'flashcard', 'exam', 'test engine'],
    tier: 'mini',
    estimatedHours: 4,
    description:
      'Package question grading, score tallying, and pass/fail feedback into small pure functions.',
    deliverables: [
      'Small pure helper functions with explicit parameters & return values',
      'No leaked outer-scope bugs',
      'Accurate percentage pass/fail summary',
    ],
  },
  {
    id: 'm6_budget_tracker',
    title: 'Naira Personal Budget & Category Tracker',
    minStageId: 's6_js_data',
    minStageOrder: 6,
    requiredConcepts: ['js_functions', 'js_arrays', 'js_objects', 'js_modules'],
    keywords: ['budget', 'inventory', 'ledger', 'tracker', 'wallet', 'money tracker'],
    tier: 'milestone',
    estimatedHours: 6,
    description:
      'Organize structured transactions into arrays of objects, filter by category, sum totals with reduce, and split helpers cleanly.',
    deliverables: [
      'Filter & summarize expenses via .filter() and .reduce()',
      'Store entries as structured objects with category, amountNgn, date',
      'Separate helper modules with ES import/export',
    ],
  },
  {
    id: 'm7_fx_cli',
    title: 'Live NGN/USD Exchange Rate CLI Fetcher',
    minStageId: 's7_js_async',
    minStageOrder: 7,
    requiredConcepts: ['js_arrays', 'js_objects', 'js_errors', 'js_async', 'js_fetch'],
    keywords: ['api', 'exchange', 'fx', 'currency', 'crypto', 'stock', 'fetcher'],
    tier: 'milestone',
    estimatedHours: 6,
    description:
      'Fetch live exchange quotes asynchronously, validate JSON payloads, and handle offline/API failures gracefully.',
    deliverables: [
      'Async/await fetch wrapped inside try/catch',
      'Check response.ok and malformed JSON gracefully',
      'Clear formatted NGN conversion summary',
    ],
  },
  {
    id: 'l0:p:1',
    title: 'DOM To-Do List',
    minStageId: 's8_js_dom',
    minStageOrder: 8,
    requiredConcepts: ['js_functions', 'js_arrays', 'js_objects', 'js_dom'],
    keywords: ['todo', 'to-do', 'task', 'checklist', 'notes', 'dom', 'web app'],
    tier: 'portfolio_starter',
    estimatedHours: 8,
    description:
      'Build an interactive browser task list with add/toggle/delete state synced to the DOM and localStorage.',
    deliverables: [
      'Event listeners updating array-of-objects state cleanly',
      'Empty/whitespace input guard',
      'Mobile-friendly responsive layout',
    ],
  },
  {
    id: 'l0:p:2',
    title: 'Async Weather Dashboard',
    minStageId: 's8_js_dom',
    minStageOrder: 8,
    requiredConcepts: [
      'js_arrays',
      'js_objects',
      'js_errors',
      'js_async',
      'js_fetch',
      'js_dom',
    ],
    keywords: ['weather', 'dashboard', 'forecast', 'live dashboard', 'full app'],
    tier: 'portfolio_starter',
    estimatedHours: 10,
    description:
      'Combine async API fetching, loading/error UI states, and clean DOM cards to inspect live city forecasts.',
    deliverables: [
      'Loading, success, empty, and error states rendered visibly',
      'Clean retry flow on failed network request',
      'Deployed README + live screenshot proof ready for portfolio review',
    ],
  },
];

const ADVANCED_BUILD_GATE = {
  id: 'advanced_web_app',
  title: 'Full Web / React / Full-Stack Application',
  minStageId: 's_l8',
  minStageOrder: 9,
  requiredConcepts: [
    'js_variables',
    'js_conditionals',
    'js_loops',
    'js_functions',
    'js_arrays',
    'js_objects',
    'js_async',
    'js_dom',
  ],
  keywords: [
    'react',
    'next',
    'nextjs',
    'full-stack',
    'fullstack',
    'saas',
    'ecommerce',
    'e-commerce',
    'clone',
    'social media',
    'chat app',
    'backend',
    'mobile app',
    'spotify',
    'uber',
    'netflix',
  ],
  tier: 'advanced',
  estimatedHours: 24,
  description:
    'Multi-screen React or full-stack web apps require comfortable mastery across all 8 JavaScript foundation stages first.',
  deliverables: [
    'Complete Stages 1–8 JavaScript Foundations first',
    'Reach 70%+ mastery across JS functions, arrays, async fetch, and DOM events',
  ],
};

const ACTIVE_STAGE_STATUSES = ['active', 'in_progress', 'ready_for_test', 'testing', 'revision'];
const UNLOCKED_STAGE_STATUSES = [...ACTIVE_STAGE_STATUSES, 'passed', 'completed', 'tested_out'];

function buildSafeNextStep(stages = []) {
  const current =
    stages.find((s) => ACTIVE_STAGE_STATUSES.includes(s.status)) ||
    stages[0];

  const firstTopic =
    current?.topics?.[0]?.text ||
    current?.topics?.[0]?.title ||
    current?.objectives?.[0] ||
    'var vs let vs const — and why const is the default';
  if (!current) {
    return 'Open your Stage 1 lesson on JavaScript variables, finish its short code example and recap check, and pass Stage 1 first.';
  }
  return `Stay right inside ${current.title || 'your current stage'}: open the lesson on "${firstTopic}", verify the small snippet in the sandbox, and pass the Stage Test when ready.`;
}

/**
 * Deterministically evaluates whether a project unlocks for a user based on stage progression + 70% concept mastery.
 */
export function evaluateProjectGate(
  project,
  {
    stages = [],
    conceptMasteryMap = new Map(),
    minMasteryPct = CS_CONFIG.PROJECT_GATE_MIN_MASTERY_PCT || 70,
  } = {}
) {
  const activeOrPassedStages = stages.filter((s) =>
    UNLOCKED_STAGE_STATUSES.includes(s.status)
  );
  const highestUnlockedOrder = activeOrPassedStages.reduce(
    (max, st) => Math.max(max, Number(st.order || 0)),
    0
  );

  const matchingMinStage = stages.find((s) => s.stageId === project.minStageId);
  const minStageOrder = Number(project.minStageOrder || matchingMinStage?.order || 3);
  const stageReady = Boolean(
    (matchingMinStage && UNLOCKED_STAGE_STATUSES.includes(matchingMinStage.status)) ||
      highestUnlockedOrder >= minStageOrder
  );

  const requiredConcepts = Array.isArray(project.requiredConcepts)
    ? project.requiredConcepts
    : [];

  const conceptProgress = requiredConcepts.map((conceptId) => {
    const score = Number(conceptMasteryMap.get(conceptId) ?? 0);
    return {
      conceptId,
      score,
      required: minMasteryPct,
      met: score >= minMasteryPct,
    };
  });

  const missingConcepts = conceptProgress.filter((c) => !c.met).map((c) => c.conceptId);
  const allConceptsMet = missingConcepts.length === 0;
  const allowed = stageReady && allConceptsMet;

  const currentStage =
    stages.find((s) => ACTIVE_STAGE_STATUSES.includes(s.status)) ||
    activeOrPassedStages[activeOrPassedStages.length - 1] ||
    stages[0];
  const requiredStageTitle =
    matchingMinStage?.title || `Stage ${minStageOrder}`;

  let reason = '';
  if (!allowed) {
    const parts = [];
    if (!stageReady) {
      parts.push(
        `You're currently on ${currentStage?.title || 'Stage 1'}, and "${project.title}" unlocks at ${requiredStageTitle}.`
      );
    }
    if (missingConcepts.length > 0) {
      const missingStr = conceptProgress
        .filter((c) => !c.met)
        .map((c) => `${c.conceptId} (${c.score}%/${minMasteryPct}%)`)
        .join(', ');
      parts.push(`Build ${minMasteryPct}%+ mastery first on: ${missingStr}.`);
    }
    reason = parts.join(' ');
  }

  return {
    allowed,
    locked: !allowed,
    stageReady,
    minStageId: project.minStageId,
    minStageOrder,
    requiredStageTitle,
    minMasteryPct,
    conceptProgress,
    missingConcepts,
    reason,
    safeAlternative: buildSafeNextStep(stages),
  };
}

/**
 * Returns the full project catalog (8 curated beginner projects + Stage 9+ curriculum projects)
 * annotated with live stage & concept-mastery gates.
 */
export async function getProjectCatalogForUser(userId, timezone = 'UTC') {
  const { catalog, stageDocs } = await ensureUserStagesInitialized(userId, timezone);
  const masteryDocs = await CsConceptMastery.find({ userId }).lean();
  const conceptMasteryMap = new Map(
    masteryDocs.map((m) => [m.conceptId, Number(m.masteryScore || 0)])
  );

  const stageDocById = new Map(stageDocs.map((d) => [d.stageId, d]));
  const mergedStages = catalog.map((cat) => {
    const doc = stageDocById.get(cat.stageId);
    return {
      ...cat,
      status: doc?.status || 'locked',
    };
  });

  const minMasteryPct = CS_CONFIG.PROJECT_GATE_MIN_MASTERY_PCT || 70;
  const projects = [];
  const seenIds = new Set();

  for (const proj of CURATED_BEGINNER_PROJECT_CATALOG) {
    seenIds.add(proj.id);
    const gate = evaluateProjectGate(proj, {
      stages: mergedStages,
      conceptMasteryMap,
      minMasteryPct,
    });
    projects.push({
      ...proj,
      ...gate,
      category: 'beginner_milestone',
    });
  }

  // Append curriculum projects from Stage 9+ (s_l8 and upward) so all curriculum projects stay intact
  for (const st of mergedStages) {
    if (st.order <= 8) continue;
    for (const rawProj of st.projects || []) {
      const pId = rawProj.id || `${st.stageId}:p`;
      if (seenIds.has(pId)) continue;
      seenIds.add(pId);
      const item = {
        id: pId,
        title: rawProj.title || rawProj.name || `${st.title} Project`,
        minStageId: st.stageId,
        minStageOrder: st.order,
        requiredConcepts:
          (st.conceptTags && st.conceptTags.length > 0 ? st.conceptTags.slice(0, 4) : [st.stageId]),
        keywords: [String(rawProj.title || '').toLowerCase()],
        tier: st.phase === 'boss' ? 'boss' : 'curriculum',
        estimatedHours: 12,
        description: rawProj.desc || rawProj.description || st.plainSummary || '',
        deliverables: Array.isArray(rawProj.reqs) ? rawProj.reqs.slice(0, 4) : [],
      };
      const gate = evaluateProjectGate(item, {
        stages: mergedStages,
        conceptMasteryMap,
        minMasteryPct,
      });
      projects.push({
        ...item,
        ...gate,
        category: 'curriculum_advanced',
      });
    }
  }

  const currentStage =
    mergedStages.find((s) => ACTIVE_STAGE_STATUSES.includes(s.status)) || mergedStages[0] || null;
  const beginnerProjects = projects.filter((p) => p.category === 'beginner_milestone');

  return {
    minMasteryPct,
    currentStage: currentStage
      ? {
          stageId: currentStage.stageId,
          order: currentStage.order,
          title: currentStage.title,
          status: currentStage.status,
        }
      : null,
    beginnerProjectsCount: beginnerProjects.length,
    totalProjectsCount: projects.length,
    unlockedCount: projects.filter((p) => p.allowed).length,
    lockedCount: projects.filter((p) => p.locked).length,
    projects,
    conceptMastery: masteryDocs,
  };
}

export function looksLikeProjectBuildIntent(text = '') {
  const clean = String(text || '').toLowerCase();
  if (!clean) return false;
  if (
    /\b(exercises?|drills?|practice\s+problems?|instead\s+of|not\s+jumping|rather\s+than)\b/i.test(clean)
  ) {
    return false;
  }
  return /\b(build|create|make|code|start|write|develop|let'?s build|want to build|can i build)\b/.test(
    clean
  ) &&
    /(calculator|tip|grade|danfo|fare|expense|quiz|budget|tracker|fx|exchange|todo|to-do|weather|dashboard|react|next|full[- ]stack|saas|ecommerce|e-commerce|clone|chat app|mobile app|app|project)/.test(
      clean
    );
}

/**
 * Evaluates a user's project request (`projectId` or free-text `query`) against their prerequisite gates.
 */
export async function checkProjectRequestGate(
  userId,
  { projectId = '', query = '', timezone = 'UTC' } = {}
) {
  const catalogData = await getProjectCatalogForUser(userId, timezone);
  const { projects, conceptMastery, minMasteryPct } = catalogData;

  let matchedProject = null;
  if (projectId) {
    matchedProject = projects.find((p) => p.id === projectId) || null;
  }

  const cleanQuery = String(query || '').toLowerCase().trim();
  if (!matchedProject && cleanQuery) {
    // Score matches preferring curated keyword hits
    let bestScore = 0;
    for (const proj of projects) {
      let score = 0;
      if (proj.title && cleanQuery.includes(proj.title.toLowerCase())) score += 5;
      for (const kw of proj.keywords || []) {
        if (kw && cleanQuery.includes(kw.toLowerCase())) score += 2;
      }
      if (score > bestScore) {
        bestScore = score;
        matchedProject = proj;
      }
    }

    if (!matchedProject) {
      const advHits = ADVANCED_BUILD_GATE.keywords.filter((kw) => cleanQuery.includes(kw));
      if (advHits.length > 0) {
        // Compute gate against ADVANCED_BUILD_GATE using live stage + mastery
        const { catalog, stageDocs } = await ensureUserStagesInitialized(userId, timezone);
        const docById = new Map(stageDocs.map((d) => [d.stageId, d]));
        const mergedStages = catalog.map((c) => ({
          ...c,
          status: docById.get(c.stageId)?.status || 'locked',
        }));
        const conceptMap = new Map(
          conceptMastery.map((m) => [m.conceptId, Number(m.masteryScore || 0)])
        );
        const gate = evaluateProjectGate(ADVANCED_BUILD_GATE, {
          stages: mergedStages,
          conceptMasteryMap: conceptMap,
          minMasteryPct,
        });
        matchedProject = { ...ADVANCED_BUILD_GATE, ...gate };
      }
    }
  }

  if (!matchedProject) {
    return {
      matched: false,
      project: null,
      allowed: true,
      locked: false,
      minMasteryPct,
      conceptProgress: [],
      missingConcepts: [],
      requiredStageTitle: null,
      refusalReason: '',
      safeAlternative: '',
    };
  }

  const refusalReason = matchedProject.allowed
    ? ''
    : `Hold on — let's protect your momentum first. "${matchedProject.title}" is locked right now. ${matchedProject.reason} Trying to build this before those pieces click usually turns into copying code without understanding why it breaks.`;

  return {
    matched: true,
    project: matchedProject,
    allowed: Boolean(matchedProject.allowed),
    locked: Boolean(matchedProject.locked),
    stageReady: Boolean(matchedProject.stageReady),
    minMasteryPct,
    conceptProgress: matchedProject.conceptProgress || [],
    missingConcepts: matchedProject.missingConcepts || [],
    requiredStageTitle: matchedProject.requiredStageTitle || '',
    refusalReason,
    safeAlternative: matchedProject.safeAlternative || '',
  };
}
