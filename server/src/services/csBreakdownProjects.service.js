import { CsTopicBreakdown } from '../models/CsTopicBreakdown.js';
import { CsRichProject } from '../models/CsRichProject.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import { buildPrivacySafeAiContext } from './csMentorProfile.service.js';
import { callGroqJson } from './groqService.js';
import { toLocalDateString } from './progressEvents.service.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

function normalizeTopicKey(topicId, topicTitle) {
  if (topicId && String(topicId).trim()) {
    return `id:${String(topicId).trim()}`;
  }
  const slug = String(topicTitle || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  return `q:${slug || 'general'}`;
}

function toSafeString(val, fallback = '') {
  if (typeof val === 'string') return val.trim() || fallback;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (val && typeof val === 'object') {
    const s = val.text || val.title || val.summary || val.description || JSON.stringify(val);
    return String(s).trim() || fallback;
  }
  return fallback;
}

function toSafeStringArray(arr, fallback = []) {
  if (!Array.isArray(arr) || arr.length === 0) return fallback;
  const cleaned = arr
    .flat(2)
    .map((item) => toSafeString(item, ''))
    .filter((s) => s && s !== ':' && !/^[a-zA-Z0-9_]+$/.test(s));
  return cleaned.length > 0 ? cleaned.slice(0, 12) : fallback;
}

function buildCuratedOrFallbackBreakdown(topicTitle) {
  const lower = String(topicTitle || '').toLowerCase();

  if (lower.includes('var') && lower.includes('let')) {
    return {
      howItWorks:
        'In JavaScript, variable declarations reserve bindings in a scope. `const` creates a block-scoped binding (`{ ... }`) whose reference cannot be reassigned (though properties inside an object or array declared with `const` can still mutate). `let` creates a reassignable block-scoped binding. Both `let` and `const` enter the Temporal Dead Zone (TDZ) from the start of their block until execution reaches their declaration line, throwing a ReferenceError if read early. By contrast, `var` is function-scoped (ignoring `if` and `for` blocks), hoists its binding to the top of its enclosing function initialized as `undefined`, and allows silent re-declaration — which creates subtle loop and closure bugs.',
      whyItExists:
        '`var` was JavaScript’s original 1995 declaration keyword before ES6 (2015) standardized `let` and `const` to eliminate accidental global leakage, `for`-loop variable sharing bugs, and silent variable shadowing across blocks.',
      whatItDoes:
        'Controls binding lifetime, block vs function visibility, mutability of reassignment, and hoisting behavior during JS execution.',
      whenToUse: [
        'Use `const` as your default (~90% of variables) for imports, functions, API responses, DOM refs, and values that are never reassigned.',
        'Use `let` only when you genuinely reassign the binding (e.g., loop counters, accumulators, retry attempts).',
        'Know how `var` behaves strictly when reading legacy pre-2015 codebases or answering JS fundamentals interviews.',
      ],
      whenNotToUse: [
        'Never use `var` in new production TypeScript, Node.js, or React code.',
        'Do not assume `const obj = {}` freezes object properties deeply — `const` locks the binding, not object internals (`Object.freeze` is separate).',
      ],
      modernRelevanceToday:
        'Critical foundational knowledge today: ESLint enforces `no-var` + `prefer-const` in virtually every modern MERN/TypeScript repository, and JS technical interviews routinely ask why `var` fails inside asynchronous `for` loops.',
      bestPractices: [
        'Default to `const`; downgrade to `let` only when reassignment is strictly required.',
        'Declare bindings at the tightest possible block scope and avoid mutating shared module-level `let` state.',
        'Enable ESLint `no-var` and `prefer-const` rules on every project.',
      ],
      commonMistakes: [
        'Using `for (var i = 0; i < 3; i++) setTimeout(() => console.log(i))` and expecting `0, 1, 2` — `var` prints `3, 3, 3` because one single function-scoped `i` is shared.',
        'Reading `let`/`const` above their declaration triggers a Temporal Dead Zone `ReferenceError`, whereas `var` silently evaluates to `undefined`.',
        'Using `let` everywhere out of habit instead of signaling intent clearly with `const`.',
      ],
      connectionsToOtherTopics: [
        'Closures & Lexical Scope (why `let` creates a fresh binding per loop iteration)',
        'Execution Context & Hoisting Phase vs Execution Phase',
        'React Hooks & Immutability (why `const` prevents accidental state reference swaps)',
      ],
      exampleCode:
        '// Modern best practice\nconst apiEndpoint = "/api/v1/projects";\nlet retriesRemaining = 3;\n\n// Legacy var trap inside async callbacks:\nfor (var i = 0; i < 3; i++) {\n  setTimeout(() => console.log("var:", i), 10); // prints 3, 3, 3\n}\nfor (let j = 0; j < 3; j++) {\n  setTimeout(() => console.log("let:", j), 10); // prints 0, 1, 2\n}',
      practiceExercises: [
        {
          title: 'Fix the Async Loop Capture Bug',
          prompt: 'Write a loop scheduling 3 delayed logs (`0`, `1`, `2`). Test it once with `var` and once with `let` and explain why the output changes.',
          starterHint: 'Compare function-scoped single binding vs per-iteration block lexical environment.',
          solutionApproach: 'Replace `var i` with `let i`; each loop iteration binds a distinct `i` closed over by `setTimeout`.',
        },
        {
          title: 'Const Reference vs Mutation Drill',
          prompt: 'Declare `const cart = { items: [] }`, push an item cleanly without reassigning `cart`, then try reassigning `cart = {}` inside a `try/catch`.',
          starterHint: '`cart.items.push(...)` mutates the array property while keeping the binding fixed.',
          solutionApproach: 'Observing TypeError on `cart = {}` builds crystal clarity on `const` semantics.',
        },
      ],
    };
  }

  return {
    howItWorks: `${topicTitle} works by giving your application a structured, repeatable mechanism to manage inputs, state, control flow, or persistence without duplicating fragile ad-hoc code.`,
    whyItExists: `${topicTitle} was designed so developers solve recurring reliability, maintainability, and scale problems consistently across real production systems.`,
    whatItDoes: `Core building block in your CS curriculum (${topicTitle}) connecting language/runtime behavior directly to full-stack product features.`,
    whenToUse: [
      `When building production MERN workflows or APIs that directly benefit from ${topicTitle}'s guarantees.`,
      'When clarity, predictability, and testability outweigh quick throwaway hacks.',
    ],
    whenNotToUse: [
      'Avoid over-engineering early prototypes with heavy abstractions before verifying real user requirements.',
      'Do not bypass security, validation, or error handling even in small exercises.',
    ],
    modernRelevanceToday: `Actively relevant in modern remote full-stack teams across Nigeria, US, Canada, and Europe; understanding ${topicTitle} helps you debug AI-generated code confidently instead of trusting broken output blindly.`,
    bestPractices: [
      'Start with the smallest working code example in Node or browser DevTools and verify outputs.',
      'Handle failure paths explicitly (`try/catch`, null guards, input validation).',
      'Read documentation examples and write one small test verifying edge cases.',
    ],
    commonMistakes: [
      'Memorizing syntax definitions without writing runnable code or triggering deliberate errors.',
      'Ignoring async timing, scope boundaries, or invalid input edge cases.',
    ],
    connectionsToOtherTopics: [
      'Curriculum Fundamentals & Execution Model',
      'Backend API / Data Validation & Security',
      'Production Debugging & Automated Testing',
    ],
    exampleCode: `// Practice template for: ${topicTitle}\nfunction runExample(input) {\n  if (!input) throw new Error("Input required");\n  return { topic: "${topicTitle}", verified: true, input };\n}\nconsole.log(runExample("Room Zero Drill"));`,
    practiceExercises: [
      {
        title: `Build a Mini Working Drill for ${topicTitle}`,
        prompt: `Write a self-contained 20-line script testing normal input, empty input, and one failure case for ${topicTitle}.`,
        starterHint: 'Log both normal return values and caught errors cleanly.',
        solutionApproach: 'Verify normal path + boundary error path with `console.assert` or `node --test`.',
      },
    ],
  };
}

export async function getOrGenerateTopicBreakdown(
  userId,
  { topicId = null, topicTitle, levelId = null, forceRegenerate = false } = {},
  timezone = DEFAULT_TZ
) {
  const cleanTitle = String(topicTitle || topicId || '').trim();
  if (!cleanTitle) throw ApiError.badRequest('topicTitle or topicId is required');

  const topicKey = normalizeTopicKey(topicId, cleanTitle);

  if (!forceRegenerate) {
    const cached = await CsTopicBreakdown.findOne({ userId, topicKey }).lean();
    if (cached) return { breakdown: cached, fromCache: true };
  }

  let data = buildCuratedOrFallbackBreakdown(cleanTitle);

  try {
    const aiCtx = await buildPrivacySafeAiContext(userId, timezone);
    const aiResp = await callGroqJson({
      feature: 'general_json',
      systemPrompt:
        `You are a patient, crystal-clear Senior Engineer Mentor explaining a CS/coding topic to a self-taught Nigerian builder learning web development & preparing to ship real products.\n` +
        `Cover EVERY required angle honestly & clearly:\n` +
        `- howItWorks (step-by-step mental model, beginner-friendly)\n` +
        `- whyItExists (historical/architectural problem it solved)\n` +
        `- whatItDoes (concise definition)\n` +
        `- whenToUse (array of concrete cases)\n` +
        `- whenNotToUse (array of anti-patterns / legacy cautions)\n` +
        `- modernRelevanceToday (honest assessment: heavily used vs legacy pitfall)\n` +
        `- bestPractices (array)\n` +
        `- commonMistakes (array of real bugs beginners hit)\n` +
        `- connectionsToOtherTopics (array)\n` +
        `- exampleCode (short runnable JS/TS/React/Node example)\n` +
        `- practiceExercises: [{ title, prompt, starterHint, solutionApproach }]\n` +
        `Strict JSON matching those exact keys.`,
      userPrompt: JSON.stringify({
        topicTitle: cleanTitle,
        levelId,
        traineeSkillSnapshot: aiCtx.profile.onboarding?.skillRatings || {},
      }),
      maxTokens: 2800,
      timeoutMs: 14000,
    });

    if (aiResp?.howItWorks && aiResp?.whyItExists) {
      data = {
        howItWorks: toSafeString(aiResp.howItWorks, data.howItWorks),
        whyItExists: toSafeString(aiResp.whyItExists, data.whyItExists),
        whatItDoes: toSafeString(aiResp.whatItDoes, data.whatItDoes),
        whenToUse: toSafeStringArray(aiResp.whenToUse, data.whenToUse),
        whenNotToUse: toSafeStringArray(aiResp.whenNotToUse, data.whenNotToUse),
        modernRelevanceToday: toSafeString(aiResp.modernRelevanceToday, data.modernRelevanceToday),
        bestPractices: toSafeStringArray(aiResp.bestPractices, data.bestPractices),
        commonMistakes: toSafeStringArray(aiResp.commonMistakes, data.commonMistakes),
        connectionsToOtherTopics: toSafeStringArray(aiResp.connectionsToOtherTopics, data.connectionsToOtherTopics),
        exampleCode: toSafeString(aiResp.exampleCode, data.exampleCode),
        practiceExercises:
          Array.isArray(aiResp.practiceExercises) && aiResp.practiceExercises.length
            ? aiResp.practiceExercises.slice(0, 6).map((ex, i) => ({
                title: toSafeString(ex?.title, `Exercise ${i + 1}`),
                prompt: toSafeString(ex?.prompt, toSafeString(ex, 'Implement and test cleanly.')),
                starterHint: toSafeString(ex?.starterHint, ''),
                solutionApproach: toSafeString(ex?.solutionApproach, ''),
              }))
            : data.practiceExercises,
      };
    }
  } catch (err) {
    console.warn('[TopicBreakdown] Fallback used:', err.message);
  }

  const saved = await CsTopicBreakdown.findOneAndUpdate(
    { userId, topicKey },
    {
      $set: {
        topicId: topicId || null,
        levelId: levelId || null,
        topicTitle: cleanTitle,
        ...data,
      },
    },
    { upsert: true, new: true }
  );

  return { breakdown: saved.toObject(), fromCache: false };
}

export async function listRichProjects(userId) {
  const projects = await CsRichProject.find({ userId }).sort({ createdAt: -1 }).limit(50).lean();
  return { projects };
}

export async function generateRichProject(
  userId,
  {
    topicId = null,
    topicTitle = '',
    combineWithTopics = [],
    projectIdea = '',
    linkedOpportunityId = null,
  } = {},
  timezone = DEFAULT_TZ
) {
  const cleanTopic = String(topicTitle || projectIdea || 'Full-Stack Workflow').trim();
  const combo = Array.isArray(combineWithTopics)
    ? combineWithTopics.map((x) => String(x || '').trim()).filter(Boolean)
    : [];

  // Small concepts (like var/let or single syntax primitives) auto-combine into a cohesive build if none specified
  const autoCombined =
    combo.length > 0
      ? combo
      : /\b(var|let|const|hoisting|scope|primitive|closure|event loop)\b/i.test(cleanTopic)
      ? [cleanTopic, 'DOM Events / Node CLI', 'Input Validation & Automated Tests']
      : [];

  const isCombined = autoCombined.length > 1;

  let spec = {
    title: isCombined
      ? `Practical Build: ${cleanTopic} + Interactive Validator CLI/Web App`
      : `Production Mini-App: ${cleanTopic}`,
    description: isCombined
      ? `Because "${cleanTopic}" is a language/conceptual building block rather than an isolated standalone product, this project combines it with interactive forms, state validation, and automated tests into one deployable tool.`
      : `A complete deployable web application proving practical command of ${cleanTopic} for clients and employers.`,
    purpose: `Turns theoretical knowledge of ${cleanTopic} into verifiable working software you can link on your portfolio, GitHub, and Build Verifier.`,
    features: [
      'Clean responsive input/form workflow with explicit validation & zero silent crashes',
      'Persistent JSON/MongoDB storage or downloadable summary report',
      'Automated unit/integration checks covering normal flow and 2 failure edge cases',
      'Clear README with architecture diagram & local setup instructions',
    ],
    userStories: [
      'As a user, I can enter valid records, get immediate visual feedback, and inspect saved history without page crashes.',
      'As an interviewer or client reviewing this repo, I can read the README, run tests in 1 command, and test a live URL.',
    ],
    techStack: ['React + Tailwind CSS', 'Node.js + Express REST API', 'MongoDB / Mongoose', 'Node Test Runner / Playwright'],
    dataModel: [
      'User/Owner (`userId`, `createdAt`)',
      'CoreRecord (`id`, `title`, `status`, `payload`, `updatedAt`)',
    ],
    folderStructure:
      'project-root/\n  client/src/\n    components/\n    pages/\n  server/src/\n    models/\n    services/\n    routes/\n  server/test/\n  README.md',
    milestones: [
      { id: 'm1', title: 'Scaffold repo, data schema & clean README', description: 'Initialize git repo, env sample, and data model.', done: false },
      { id: 'm2', title: 'Implement core backend route + validation', description: 'Validate payloads strictly and handle errors.', done: false },
      { id: 'm3', title: 'Build frontend UI + happy/error states', description: 'Connect API cleanly with loading & empty states.', done: false },
      { id: 'm4', title: 'Write automated tests & deploy live URL', description: 'Verify zero console/server errors and run Build Verification.', done: false },
    ],
    acceptanceCriteria: [
      { id: 'ac1', text: 'Zero hardcoded secrets in git repository and valid `.env.example` included', met: false },
      { id: 'ac2', text: 'Core workflow handles valid and invalid inputs gracefully with clear UI states', met: false },
      { id: 'ac3', text: 'Automated test suite passes cleanly and live deployment/demo works', met: false },
    ],
    stretchGoals: [
      'Add Paystack/Stripe test-mode webhook support or CSV export',
      'Add dark/light theme support & mobile-responsive polish',
    ],
    estimatedHours: isCombined ? 8 : 14,
    portfolioValue: 'High signal if deployed live with clean README, tests, and zero tutorial clones.',
    incomeValueEstimate: 'Builds direct reusable proof-of-work supporting roughly ₦200,000–₦850,000 freelance or SME MVP offers (depending on scope & FX).',
    wealthLadderRung: 'Rung 1: First Online Naira Earned (Portfolio Proof Asset)',
  };

  try {
    const aiCtx = await buildPrivacySafeAiContext(userId, timezone);
    const aiProj = await callGroqJson({
      feature: 'general_json',
      systemPrompt:
        `Design a complete, crystal-clear software project spec matching Section 3.8 for a CS trainee.\n` +
        `If the target topic is too small to stand alone (e.g., 'var/let', single syntax concept), explicitly explain how it combines with neighboring skills (` +
        `description explaining combination + features implementing it practically).\n` +
        `Strict JSON: { "title": string, "description": string, "purpose": string, "features": string[], "userStories": string[], "techStack": string[], "dataModel": string[], "folderStructure": string, "milestones": [{ "title": string, "description": string }], "acceptanceCriteria": string[], "stretchGoals": string[], "estimatedHours": number, "portfolioValue": string, "incomeValueEstimate": string, "wealthLadderRung": string }`,
      userPrompt: JSON.stringify({
        topicTitle: cleanTopic,
        combinedTopics: autoCombined,
        projectIdea,
        chosenDirection: aiCtx.profile.chosenDirection?.primaryPath || 'Full-Stack Web + Applied AI',
      }),
      maxTokens: 3200,
      timeoutMs: 16000,
    });

    if (aiProj?.title && aiProj?.description && Array.isArray(aiProj?.milestones)) {
      spec = {
        ...spec,
        title: toSafeString(aiProj.title, spec.title),
        description: toSafeString(aiProj.description, spec.description),
        purpose: toSafeString(aiProj.purpose, spec.purpose),
        features: toSafeStringArray(aiProj.features, spec.features),
        userStories: toSafeStringArray(aiProj.userStories, spec.userStories),
        techStack: toSafeStringArray(aiProj.techStack, spec.techStack),
        dataModel: toSafeStringArray(aiProj.dataModel, spec.dataModel),
        folderStructure: toSafeString(aiProj.folderStructure, spec.folderStructure),
        milestones: aiProj.milestones.slice(0, 8).map((m, idx) => ({
          id: `m${idx + 1}`,
          title: typeof m === 'string' ? m : toSafeString(m?.title, `Milestone ${idx + 1}`),
          description: typeof m === 'string' ? '' : toSafeString(m?.description, ''),
          done: false,
        })),
        acceptanceCriteria: (Array.isArray(aiProj.acceptanceCriteria) ? aiProj.acceptanceCriteria : spec.acceptanceCriteria)
          .slice(0, 6)
          .map((ac, idx) => ({
            id: `ac${idx + 1}`,
            text: typeof ac === 'string' ? ac : toSafeString(ac?.text || ac, `Acceptance Criterion ${idx + 1}`),
            met: false,
          })),
        stretchGoals: toSafeStringArray(aiProj.stretchGoals, spec.stretchGoals),
        estimatedHours: Math.max(2, Math.min(80, Number(aiProj.estimatedHours) || spec.estimatedHours)),
        portfolioValue: toSafeString(aiProj.portfolioValue, spec.portfolioValue),
        incomeValueEstimate: toSafeString(aiProj.incomeValueEstimate, spec.incomeValueEstimate),
        wealthLadderRung: toSafeString(aiProj.wealthLadderRung, spec.wealthLadderRung),
      };
    }
  } catch (err) {
    console.warn('[RichProject] Fallback used:', err.message);
  }

  const created = await CsRichProject.create({
    userId,
    sourceTopicId: topicId || null,
    sourceTopicName: cleanTopic,
    combinedTopics: autoCombined,
    isCombinedMultiTopic: isCombined,
    linkedOpportunityId: linkedOpportunityId || null,
    ...spec,
  });

  return { project: created.toObject() };
}

export async function updateRichProjectProgress(
  userId,
  projectId,
  { status, milestoneId, done, githubRepoUrl, liveUrl, timelineEntry } = {},
  timezone = DEFAULT_TZ
) {
  const project = await CsRichProject.findOne({ _id: projectId, userId });
  if (!project) throw ApiError.notFound('Project not found');

  if (status && ['not_started', 'in_progress', 'in_review', 'done'].includes(status)) {
    project.status = status;
  }
  if (typeof githubRepoUrl === 'string') {
    project.githubRepoUrl = githubRepoUrl.trim();
  }
  if (typeof liveUrl === 'string') {
    project.liveUrl = liveUrl.trim();
  }
  if (milestoneId) {
    const m = project.milestones.find((item) => item.id === milestoneId);
    if (m) {
      m.done = Boolean(done);
      m.doneAt = m.done ? new Date() : null;
      if (m.done && project.status === 'not_started') {
        project.status = 'in_progress';
      }
    }
  }

  if (timelineEntry && timelineEntry.summary && String(timelineEntry.summary).trim()) {
    const dateStr =
      timelineEntry.date && /^\d{4}-\d{2}-\d{2}$/.test(timelineEntry.date)
        ? timelineEntry.date
        : toLocalDateString(new Date(), timezone);
    const cleanSummary = String(timelineEntry.summary).trim();
    const hoursSpent = Math.max(0, Number(timelineEntry.hoursSpent || 0));

    project.dailyTimeline.unshift({
      date: dateStr,
      summary: cleanSummary,
      milestoneCompleted: String(timelineEntry.milestoneCompleted || '').trim(),
      hoursSpent,
      proofUrl: String(timelineEntry.proofUrl || '').trim(),
      source: 'manual',
    });

    await CsDayLedger.findOneAndUpdate(
      { userId, date: dateStr },
      {
        $setOnInsert: { userId, date: dateStr },
        $push: {
          projectWork: {
            projectId: String(project._id),
            projectName: project.title,
            milestone: String(timelineEntry.milestoneCompleted || ''),
            whatBuilt: cleanSummary,
            durationSec: Math.round(hoursSpent * 3600),
          },
        },
      },
      { upsert: true }
    );
  }

  await project.save();
  return { project: project.toObject() };
}
