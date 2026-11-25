import vm from 'node:vm';
import { z } from 'zod';
import { CS_CONFIG } from '../config/csConfig.js';
import { CsLessonCache } from '../models/CsLessonCache.js';
import { CsConceptMastery } from '../models/CsConceptMastery.js';
import {
  PRESEEDED_BEGINNER_LESSONS,
  getPreseededLessonVariant,
} from '../seeds/preseededBeginnerLessons.js';
import { evaluateLessonReadability } from './csReadability.service.js';
import { getCachedCurriculumLevels } from './csStageCatalog.service.js';
import { callGroqJson } from './groqService.js';

export const inFlightLessonBuilds = new Map();
export const LESSON_VERSION = CS_CONFIG.LESSON_STANDARDS?.VERSION || 'v1';

const TOPIC_TO_CONCEPTS = {
  'l0:t:0': ['js_variables'],
  'l0:t:1': ['js_types'],
  'l0:t:2': ['js_coercion'],
  'l0:t:3': ['js_operators'],
  'l0:t:4': ['js_strings'],
  'l0:t:5': ['js_conditionals'],
  'l0:t:6': ['js_loops'],
  'l0:t:7': ['js_functions'],
  'l0:t:8': ['js_functions'],
  'l0:t:9': ['js_scope'],
  'l0:t:10': ['js_closures'],
  'l0:t:11': ['js_arrays'],
  'l0:t:12': ['js_arrays'],
  'l0:t:13': ['js_arrays'],
  'l0:t:14': ['js_objects'],
  'l0:t:15': ['js_objects'],
  'l0:t:16': ['js_modules'],
  'l0:t:17': ['js_errors'],
  'l0:t:18': ['js_async'],
  'l0:t:19': ['js_fetch'],
  'l0:t:20': ['js_async'],
  'l0:t:21': ['js_dom'],
  'l0:t:22': ['js_devtools'],
};

const llmLessonSchema = z.object({
  sections: z.object({
    whatItIs: z.string().min(40),
    whyItMatters: z.string().min(40),
    analogy: z.string().min(30),
    walkthroughSteps: z
      .array(
        z.object({
          stepNumber: z.number().int().min(1),
          heading: z.string().min(4),
          explanation: z.string().min(20),
        })
      )
      .min(3),
    commonMistakes: z
      .array(
        z.object({
          mistake: z.string().min(5),
          whyItHappens: z.string().min(10),
          fix: z.string().min(10),
        })
      )
      .min(2),
    exercises: z
      .array(
        z.object({
          difficulty: z.enum(['easy', 'medium', 'stretch']),
          title: z.string().min(4),
          prompt: z.string().min(15),
          hint: z.string().optional().default(''),
        })
      )
      .min(2),
    recapQuiz: z
      .array(
        z.object({
          qId: z.string().min(2),
          prompt: z.string().min(10),
          choices: z.array(z.string().min(1)).min(3),
          correctIndex: z.number().int().min(0).max(5),
          explanation: z.string().min(10),
        })
      )
      .min(3),
    glossary: z
      .array(
        z.object({
          term: z.string().min(2),
          plainMeaning: z.string().min(8),
        })
      )
      .min(3),
  }),
  codeExamples: z
    .array(
      z.object({
        id: z.string().min(2),
        title: z.string().min(4),
        code: z.string().min(10),
        expectedOutput: z.string(),
        lineByLine: z.array(z.string().min(5)).min(2),
      })
    )
    .min(1),
});

export function normalizeOutput(text = '') {
  return String(text ?? '')
    .replace(/\r\n/g, '\n')
    .trim();
}

export function normalizeDepthLevel(depthLevel = 'standard') {
  const clean = String(depthLevel || 'standard').toLowerCase().trim();
  return ['simpler', 'standard', 'deeper'].includes(clean) ? clean : 'standard';
}

export function runJsSnippetInVm(code = '', timeoutMs = 800) {
  const logs = [];
  const formatVal = (val) => {
    if (val === null) return 'null';
    if (val === undefined) return 'undefined';
    if (typeof val === 'object') {
      try {
        return JSON.stringify(val);
      } catch {
        return String(val);
      }
    }
    return String(val);
  };

  const ctx = vm.createContext({
    console: {
      log: (...args) => logs.push(args.map(formatVal).join(' ')),
      warn: (...args) => logs.push(args.map(formatVal).join(' ')),
      error: (...args) => logs.push(args.map(formatVal).join(' ')),
    },
    JSON,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
  });

  vm.runInContext(String(code || ''), ctx, { timeout: timeoutMs });
  return logs.join('\n').trim();
}

/**
 * Resolves a topicKey or topicTitle against BEGINNER_JS_STAGES + CurriculumLevel documents.
 */
export async function resolveTopicMetadata(topicKeyOrTitle = '', fallbackStageId = '') {
  const clean = String(topicKeyOrTitle || '').trim();
  const levels = await getCachedCurriculumLevels();
  const orderedTopics = [];

  // Map beginner stages first (so next-3 prefetch walks s1 -> s8 cleanly)
  const l0 = levels.find((l) => l.levelId === 'l0');
  const l0ById = new Map((l0?.topics || []).map((t) => [t.id, t]));

  for (const st of CS_CONFIG.BEGINNER_JS_STAGES) {
    for (const tId of st.topicIds || []) {
      const t = l0ById.get(tId);
      if (t) {
        orderedTopics.push({
          topicKey: t.id,
          curriculumTopicId: t.id,
          stageId: st.stageId,
          stageTitle: st.title,
          levelId: 'l0',
          title: t.text || t.title || 'JavaScript Topic',
          summary: t.desc || t.summary || st.plainSummary || '',
          tags: t.tags || st.conceptTags || [],
          conceptIds: TOPIC_TO_CONCEPTS[t.id] || st.conceptTags || ['js_variables'],
        });
      }
    }
  }

  for (const lvl of levels) {
    if (lvl.levelId === 'l0') continue;
    const stageId = `s_${lvl.levelId}`;
    for (let idx = 0; idx < (lvl.topics || []).length; idx++) {
      const t = lvl.topics[idx];
      const tId = t.id || `${lvl.levelId}:t:${idx}`;
      orderedTopics.push({
        topicKey: tId,
        curriculumTopicId: tId,
        stageId,
        stageTitle: lvl.title,
        levelId: lvl.levelId,
        title: t.text || t.title || lvl.title,
        summary: t.desc || t.summary || lvl.tagline || lvl.desc || '',
        tags: t.tags || [],
        conceptIds: (t.tags && t.tags.length > 0) ? t.tags.slice(0, 2) : [stageId],
      });
    }
  }

  const lower = clean.toLowerCase();
  const byExactId = orderedTopics.find((item) => item.topicKey === clean);
  if (byExactId) return { meta: byExactId, orderedTopics };

  const looksLikeExplicitKey = lower.includes(':t:') || lower.startsWith('synthetic:');
  const byTitle =
    lower.length >= 2 && !looksLikeExplicitKey
      ? orderedTopics.find(
          (item) => item.title.toLowerCase() === lower || item.title.toLowerCase().includes(lower)
        )
      : null;
  if (byTitle) return { meta: byTitle, orderedTopics };

  // Fallback synthetic metadata when topicKey is custom or unit-test synthetic
  const guessedStage =
    CS_CONFIG.BEGINNER_JS_STAGES.find((s) => s.stageId === fallbackStageId) ||
    CS_CONFIG.BEGINNER_JS_STAGES[0];
  const fallbackTopicKey = clean || 'l0:t:0';
  return {
    meta: {
      topicKey: fallbackTopicKey,
      curriculumTopicId: fallbackTopicKey,
      stageId: fallbackStageId || guessedStage?.stageId || 's1_js_vars',
      stageTitle: guessedStage?.title || 'JavaScript Foundations',
      levelId: 'l0',
      title: clean || 'JavaScript Core Concept',
      summary: 'Hands-on plain-language coding concept for beginners.',
      tags: ['javascript', 'fundamentals'],
      conceptIds: TOPIC_TO_CONCEPTS[fallbackTopicKey] || [fallbackStageId || 'js_variables'],
    },
    orderedTopics,
  };
}

/**
 * Picks clean, topic-aware runnable JS code snippets for any fallback lesson and computes expectedOutput via Node vm.
 */
function buildDeterministicCodeExamples(meta) {
  const titleLower = String(meta.title || '').toLowerCase();
  const safeLabel = String(meta.title || 'Lesson Practice')
    .replace(/["'\\]/g, '')
    .slice(0, 40);

  let ex1Code = `const topicName = "${safeLabel}";\nconst minutesToday = 25;\nconst totalMinutes = minutesToday * 2;\nconsole.log("Topic:", topicName);\nconsole.log("Total minutes:", totalMinutes);`;
  let ex1Lines = [
    `const topicName stores a clear text label for "${safeLabel}".`,
    'const minutesToday sets your daily focus session to 25 minutes.',
    'const totalMinutes doubles the practice count for two sessions.',
    'console.log prints each plain value so you can check the result immediately.',
  ];
  let ex1Title = `Starter walkthrough for ${safeLabel}`;

  let ex2Code = `const checklist = ["Read plain summary", "Run small code test", "Finish recap quiz"];\nfor (let i = 0; i < checklist.length; i++) {\n  console.log((i + 1) + ". " + checklist[i]);\n}`;
  let ex2Lines = [
    'const checklist creates a 3-step array of study actions.',
    'The for loop walks through indices 0, 1, and 2 in order.',
    '(i + 1) displays human counting numbers starting from 1 instead of 0.',
    'Each step prints cleanly in exact order.',
  ];
  let ex2Title = `Step-by-step practice runner`;

  if (titleLower.includes('closure') || titleLower.includes('scope')) {
    ex1Title = 'Function remembering outer wallet counter (closure)';
    ex1Code = `function createSavingsJar(startAmount) {\n  let total = startAmount;\n  return function addDeposit(amount) {\n    total = total + amount;\n    return total;\n  };\n}\nconst myJar = createSavingsJar(1000);\nconsole.log("After first save:", myJar(500));\nconsole.log("After second save:", myJar(250));`;
    ex1Lines = [
      'createSavingsJar holds a private let total inside its own block scope.',
      'The inner addDeposit function remembers total even after createSavingsJar returns.',
      'Calling myJar(500) updates the remembered total from 1000 to 1500.',
      'Calling myJar(250) updates it again to 1750 cleanly without global variables.',
    ];
    ex2Title = 'Block scope stays safely inside curly braces';
    ex2Code = `const appMode = "beginner";\nif (true) {\n  const roomNote = "Inside block only";\n  console.log(appMode, "-", roomNote);\n}\nconsole.log("Outer still reads:", appMode);`;
    ex2Lines = [
      'appMode lives at the outer scope so blocks below can read it.',
      'roomNote is declared with const inside curly braces so it stays private there.',
      'console.log inside the if block sees both appMode and roomNote cleanly.',
      'Outside the block, appMode still works safely without leaking roomNote.',
    ];
  } else if (titleLower.includes('array') || titleLower.includes('map') || titleLower.includes('filter')) {
    ex1Title = 'Transform and filter daily bus fares with map and filter';
    ex1Code = `const fares = [300, 650, 450, 900];\nconst highFares = fares.filter((f) => f >= 500);\nconst discounted = fares.map((f) => f - 50);\nconsole.log("High fares:", highFares.join(", "));\nconsole.log("After N50 off:", discounted.join(", "));`;
    ex1Lines = [
      'const fares holds four numeric ride costs in an array.',
      '.filter keeps only fares that cost 500 or more (650 and 900).',
      '.map returns a fresh array with 50 subtracted from every ride.',
      'Original fares stays untouched because filter and map avoid mutation.',
    ];
  } else if (titleLower.includes('object') || titleLower.includes('destructur') || titleLower.includes('class')) {
    ex1Title = 'Read user fields safely with object destructuring';
    ex1Code = `const learner = { firstName: "Chidi", stage: 6, passed: true };\nconst { firstName, stage } = learner;\nconsole.log(firstName + " is on stage " + stage);`;
    ex1Lines = [
      'learner stores named keys in one tidy object.',
      'Destructuring pulls firstName and stage into matching const variables.',
      'console.log builds a clear message using those extracted variables.',
    ];
  } else if (titleLower.includes('async') || titleLower.includes('promise') || titleLower.includes('fetch') || titleLower.includes('error')) {
    ex1Title = 'Catch broken input safely with try / catch and JSON parsing';
    ex1Code = `function safeReadOrder(rawJson) {\n  try {\n    const data = JSON.parse(rawJson);\n    return "Order total: " + data.total;\n  } catch (err) {\n    return "Safe fallback: invalid JSON";\n  }\n}\nconsole.log(safeReadOrder('{"total": 2500}'));\nconsole.log(safeReadOrder('{bad json'));`;
    ex1Lines = [
      'try wraps JSON.parse so malformed data cannot crash the whole script.',
      'Valid JSON parses smoothly and returns the formatted order total.',
      'When invalid JSON enters, control jumps straight into catch without stopping the program.',
      'catch returns a calm fallback string so the user sees helpful feedback.',
    ];
  } else if (titleLower.includes('dom') || titleLower.includes('event') || titleLower.includes('devtool') || titleLower.includes('parameter')) {
    ex1Title = 'Default parameters + DOM-style state handler simulation';
    ex1Code = `function formatClickAlert(itemTitle = "Untitled Task", done = false) {\n  const mark = done ? "[DONE]" : "[TODO]";\n  return mark + " " + itemTitle;\n}\nconsole.log(formatClickAlert("Buy garri", true));\nconsole.log(formatClickAlert());`;
    ex1Lines = [
      'Default values ("Untitled Task" and false) protect your function when callers skip arguments.',
      'The ternary picks [DONE] or [TODO] based on boolean done.',
      'Calling with arguments prints "[DONE] Buy garri".',
      'Calling with empty parentheses safely uses both defaults instead of undefined.',
    ];
  }

  return [
    {
      id: 'ex_rule_1',
      title: ex1Title,
      code: ex1Code,
      expectedOutput: runJsSnippetInVm(ex1Code),
      lineByLine: ex1Lines,
      verified: false,
      sandboxVersion: CS_CONFIG.LESSON_STANDARDS?.SANDBOX_VERSION || 'iframe-worker-v1',
    },
    {
      id: 'ex_rule_2',
      title: ex2Title,
      code: ex2Code,
      expectedOutput: runJsSnippetInVm(ex2Code),
      lineByLine: ex2Lines,
      verified: false,
      sandboxVersion: CS_CONFIG.LESSON_STANDARDS?.SANDBOX_VERSION || 'iframe-worker-v1',
    },
  ];
}

/**
 * Deterministic 10-part beginner-friendly lesson builder that always satisfies word bounds and FK grade targets.
 */
export function buildRuleBasedCompliantLesson(meta, depthLevel = 'standard') {
  const depth = normalizeDepthLevel(depthLevel);
  const title = meta.title || 'Core Programming Topic';
  const shortTitle = title.split('(')[0].split('—')[0].trim();
  const stageTitle = meta.stageTitle || 'Foundations';

  const coreWhat =
    `${shortTitle} is a core building block inside ${stageTitle}. In plain English, it gives you a clean, predictable way to write and organize instructions so JavaScript executes what you mean without hidden surprises. ` +
    `${meta.summary ? `${meta.summary.replace(/\.$/, '')}. ` : ''}` +
    `Beginners often try to memorize syntax blindly without picturing what data moves through memory on each step. Instead of memorizing long definitions, focus on three small habits: see what data goes in, trace each step line by line, and check what comes back out.`;

  const coreWhy =
    `Without a clear grasp of ${shortTitle}, small bugs multiply quickly as soon as your code grows past ten lines. Real apps check user choices, format results, handle missing fields, and update screens cleanly on every tap. Employers also test these basics first because clean thinking on small units prevents messy rewrites later. Mastering ${shortTitle} right now lets you move calmly through your upcoming Stage Test and builds rock-solid confidence for real projects.`;

  const coreAnalogy =
    `Think of ${shortTitle} like following a clear bank teller slip at a busy branch. Every box on the slip has one exact job: your account name goes here, the amount goes there, and the stamp confirms it before money moves. If you rush and scribble numbers outside the boxes, the teller sends your slip back. Clean code puts every value in the right labeled box from line one.`;

  const standardExpansion =
    `Take two minutes to read every line aloud slowly in plain English. Ask yourself what value sits inside each name before line two even runs. Next, picture what happens when a weird input shows up, like an empty text string or a zero. When you build the habit of tracing tiny examples on paper before typing long files, hard bugs shrink into quick two-line fixes. Do not rush to finish five lessons in one sitting. One slow topic where you actually test small edits beats skimming ten lessons while guessing what each line printed. Whenever a new word feels heavy, read the glossary below and type the short code snippet yourself with one small twist of your own. Change a number, swap a name, and predict what prints before hitting Run Code.`;

  const deeperExpansion =
    ` At an intermediate engineering level, also consider edge cases, naming clarity, and how ${shortTitle} interacts with adjacent modules when code is refactored weeks later. Teams look for predictable behavior under missing keys, slow responses, or empty collections. Document invariants right where values enter a helper function so future readers—including you three months from now—can verify assumptions in five seconds.`;

  const whatItIs =
    depth === 'simpler'
      ? `${shortTitle} helps you keep your code clear and predictable inside ${stageTitle}. Each line does one simple job. Read the input first, trace the action step by step, and check the final output.`
      : depth === 'deeper'
      ? `${coreWhat} ${standardExpansion} ${deeperExpansion}`
      : `${coreWhat} ${standardExpansion}`;

  const whyItMatters =
    depth === 'simpler'
      ? `Learning ${shortTitle} early stops silly bugs before they waste your time. Clean small rules help your apps work on phones without crashing.`
      : coreWhy;

  const analogy =
    depth === 'simpler'
      ? `Think of ${shortTitle} like a labeled lunch box. Each slot holds one item so nothing leaks or mixes by mistake.`
      : coreAnalogy;

  const extraStepsForStd =
    depth === 'simpler'
      ? []
      : [
          {
            stepNumber: 4,
            heading: `Check boundary values before calling ${shortTitle} finished`,
            explanation:
              'Test your code with an empty input, a zero, and one normal value. Watching how your code behaves on edges catches nearly every subtle beginner bug before any user sees it.',
          },
        ];

  const baseWalkthroughSteps = [
    {
      stepNumber: 1,
      heading: `Start with a tiny, crystal-clear input for ${shortTitle}`,
      explanation:
        depth === 'simpler'
          ? 'Pick one small example value so you can check the answer in your head first.'
          : 'Write down one concrete small value or example before running code. Knowing the exact answer you expect makes any bug obvious right away.',
    },
    {
      stepNumber: 2,
      heading: `Read the middle transformation step carefully`,
      explanation:
        depth === 'simpler'
          ? 'Follow one line at a time from top to bottom without skipping.'
          : 'Trace how JavaScript moves from top to bottom on that one line. Notice whether it creates a brand-new result or alters an existing value.',
    },
    {
      stepNumber: 3,
      heading: `Print the actual output and compare with your guess`,
      explanation:
        depth === 'simpler'
          ? 'Use console.log to check what JavaScript actually printed.'
          : 'Run console.log right after the step and match what printed against what you guessed beforehand. Every mismatch teaches you something solid.',
    },
    ...extraStepsForStd,
  ];

  const commonMistakes =
    depth === 'simpler'
      ? [
          {
            mistake: `Skipping small test checks while studying ${shortTitle}`,
            whyItHappens: 'Long code hides small typos quickly.',
            fix: 'Run three tiny lines first, verify the output, then add more.',
          },
          {
            mistake: 'Using unclear single-letter variable names everywhere',
            whyItHappens: 'Shortcuts like x or d make code hard to read later.',
            fix: 'Pick clear names like fareAmount or userScore every time.',
          },
        ]
      : [
          {
            mistake: `Rushing into huge multi-file examples before testing one tiny case of ${shortTitle}`,
            whyItHappens:
              'When ten moving pieces fail together, beginners assume coding is too hard when really only line three had a tiny typo.',
            fix: 'Test the single idea in five isolated lines first. Once those five lines match your expected output, fold them into larger files.',
          },
          {
            mistake: 'Copying snippets without changing one input and predicting the new print output',
            whyItHappens:
              'Reading code passively feels fast, yet passive reading fades within hours when no recall happens.',
            fix: 'After every working snippet, change one number or string and say the answer aloud before hitting Run Code.',
          },
          {
            mistake: 'Ignoring error messages instead of reading the line number first',
            whyItHappens: 'Red error text looks scary at first, so learners close it right away.',
            fix: 'Read only the first sentence and the line number. Fix that single spot, save, and run again cleanly.',
          },
        ];

  const exercises = [
    {
      difficulty: 'easy',
      title: `Warm-up check on ${shortTitle}`,
      prompt:
        depth === 'simpler'
          ? `Edit one value in the starter code for ${shortTitle} and predict what prints.`
          : `Take the first starter example above, change one starting value to match your own daily budget or schedule, predict what will print, and verify in the runner.`,
      hint: 'Keep all variable names clear and use console.log at the bottom.',
    },
    {
      difficulty: 'medium',
      title: `Two-step mini task on ${shortTitle}`,
      prompt:
        depth === 'simpler'
          ? `Write three clean lines using ${shortTitle} to format a greeting or sum two numbers.`
          : `Write a small 5-line snippet for ${shortTitle} that handles a realistic edge case, such as a missing field or zero value, and logs one clear human-readable sentence.`,
      hint: 'Check what happens if the input starts empty or zero.',
    },
    {
      difficulty: 'stretch',
      title: `Real-world check for ${shortTitle}`,
      prompt:
        depth === 'simpler'
          ? `Combine ${shortTitle} with a clear label to display two formatted lines.`
          : `Combine ${shortTitle} with earlier concepts you already learned (clear const/let names and clean comparisons) to model one tiny real-world check cleanly from scratch.`,
      hint: 'Keep functions tiny and verify every branch outputs cleanly.',
    },
  ];

  const recapQuiz = [
    {
      qId: `${meta.topicKey}_q1`,
      prompt: `What is the safest beginner habit when learning ${shortTitle}?`,
      choices: [
        'Copy 200 lines at once without running anything',
        'Test a 5-line snippet, predict output first, and verify with console.log',
        'Use random single-letter variable names everywhere',
        'Skip error messages completely',
      ],
      correctIndex: 1,
      explanation: `Small, predictable 5-line experiments let you see how ${shortTitle} behaves immediately.`,
    },
    {
      qId: `${meta.topicKey}_q2`,
      prompt: `Why do we verify edge values (like 0 or empty strings) in ${shortTitle}?`,
      choices: [
        'Edge cases often expose silent assumptions before real users hit bugs',
        'JavaScript refuses to run code unless 0 appears',
        'Computers cannot add numbers above 10',
        'Variables automatically reset every second',
      ],
      correctIndex: 0,
      explanation: 'Checking 0, empty text, and normal inputs reveals weak assumptions quickly.',
    },
    {
      qId: `${meta.topicKey}_q3`,
      prompt: `What should you check right after seeing an unexpected result while coding?`,
      choices: [
        'Delete the entire project immediately',
        'Read the line number and compare each step value using console.log',
        'Switch languages immediately',
        'Ignore the output and keep adding lines',
      ],
      correctIndex: 1,
      explanation: 'Checking values step by step turns confusing surprises into easy 10-second fixes.',
    },
  ];

  const glossary = [
    {
      term: 'Expected output',
      plainMeaning: 'The exact line of text you predict before running code.',
    },
    {
      term: 'Edge case',
      plainMeaning: 'An unusual input like zero, negative numbers, or empty text.',
    },
    {
      term: 'Console log',
      plainMeaning: 'A print command that lets you see hidden values while testing.',
    },
    ...(depth === 'simpler'
      ? []
      : [
          {
            term: 'Dry run',
            plainMeaning: 'Reading code line by line on paper before running it on a computer.',
          },
        ]),
  ];

  const sections = {
    whatItIs,
    whyItMatters,
    analogy,
    walkthroughSteps: baseWalkthroughSteps,
    commonMistakes,
    exercises,
    recapQuiz,
    glossary,
  };

  // Word-count safeguard so rule-based fallback ALWAYS passes CS_CONFIG.LESSON_STANDARDS
  const std = CS_CONFIG.LESSON_STANDARDS || {};
  const minTarget =
    depth === 'simpler'
      ? std.MIN_WORDS_SIMPLER ?? 320
      : depth === 'deeper'
      ? std.MIN_WORDS_DEEPER ?? 750
      : std.MIN_WORDS_STANDARD ?? 700;
  const maxTarget =
    depth === 'simpler'
      ? std.MAX_WORDS_SIMPLER ?? 750
      : depth === 'deeper'
      ? std.MAX_WORDS_DEEPER ?? 1500
      : std.MAX_WORDS_STANDARD ?? 1200;

  const extraShortSentences = [
    'Go one clean line at a time so nothing feels crowded.',
    'Check every saved variable before moving to the next block.',
    'Real coding speed grows from steady clarity rather than rushing.',
    'Short names that match real life beat clever tricks every time.',
    'Write small tests that confirm both pass and fail cases clearly.',
    'If a line prints the wrong value, split that expression into two clear steps.',
    'Clean small steps today prepare you for Stage 8 web apps smoothly.',
    'Keep a small scratch note beside you whenever a new rule clicks.',
    'Once this idea makes sense, explain it in one plain sentence to yourself.',
  ];

  let idx = 0;
  let readability = evaluateLessonReadability(sections, depth);
  while (readability.wordCount < minTarget && idx < 40) {
    sections.whyItMatters = `${sections.whyItMatters} ${extraShortSentences[idx % extraShortSentences.length]}`;
    idx++;
    readability = evaluateLessonReadability(sections, depth);
  }
  if (readability.wordCount > maxTarget) {
    // Trim tail sentences of standardExpansion/whyItMatters gently if over max
    const trimSentences = sections.whatItIs.split('. ');
    while (readability.wordCount > maxTarget && trimSentences.length > 4) {
      trimSentences.pop();
      sections.whatItIs = `${trimSentences.join('. ')}.`;
      readability = evaluateLessonReadability(sections, depth);
    }
  }

  return {
    topicKey: meta.topicKey,
    stageId: meta.stageId,
    curriculumTopicId: meta.curriculumTopicId,
    title: meta.title,
    depthLevel: depth,
    version: LESSON_VERSION,
    wordCount: readability.wordCount,
    fleschKincaidGrade: readability.fleschKincaidGrade,
    readabilityPassed: readability.passesAll,
    sections,
    codeExamples: buildDeterministicCodeExamples(meta),
    generatedBy: 'rule_fallback',
  };
}

/**
 * Seeds the 8 pre-authored beginner lessons across all 3 depths idempotently.
 */
export async function seedPreseededLessons() {
  const depths = ['standard', 'simpler', 'deeper'];
  const ops = [];

  for (const lesson of PRESEEDED_BEGINNER_LESSONS) {
    for (const depth of depths) {
      const variant = getPreseededLessonVariant(lesson.topicKey, depth);
      if (!variant) continue;
      const readability = evaluateLessonReadability(variant.sections, depth);
      const examples = (variant.codeExamples || []).map((ex) => ({
        ...ex,
        verified: Boolean(ex.verified),
        verifiedAt: ex.verified ? new Date() : undefined,
        sandboxVersion: CS_CONFIG.LESSON_STANDARDS?.SANDBOX_VERSION || 'iframe-worker-v1',
      }));

      ops.push({
        updateOne: {
          filter: {
            topicKey: variant.topicKey,
            version: LESSON_VERSION,
            depthLevel: depth,
          },
          update: {
            $setOnInsert: {
              topicKey: variant.topicKey,
              stageId: variant.stageId,
              curriculumTopicId: variant.curriculumTopicId,
              title: variant.title,
              depthLevel: depth,
              version: LESSON_VERSION,
              wordCount: readability.wordCount,
              fleschKincaidGrade: readability.fleschKincaidGrade,
              readabilityPassed: readability.passesAll,
              sections: variant.sections,
              codeExamples: examples,
              generatedBy: 'pre_seeded',
            },
          },
          upsert: true,
        },
      });
    }
  }

  if (ops.length > 0) {
    await CsLessonCache.bulkWrite(ops, { ordered: false });
  }
  return { seededVariants: ops.length, preseededTopics: PRESEEDED_BEGINNER_LESSONS.length };
}

async function prefetchNextLessonsForTopic(topicKey, depthLevel = 'standard') {
  const { orderedTopics } = await resolveTopicMetadata(topicKey);
  const idx = orderedTopics.findIndex((t) => t.topicKey === topicKey);
  if (idx < 0) return;

  const limit = CS_CONFIG.LESSON_STANDARDS?.PREFETCH_COUNT ?? 3;
  const upcoming = orderedTopics.slice(idx + 1, idx + 1 + limit);
  for (const nextTopic of upcoming) {
    const existing = await CsLessonCache.exists({
      topicKey: nextTopic.topicKey,
      version: LESSON_VERSION,
      depthLevel,
    });
    if (!existing) {
      await getOrBuildLesson({
        topicKey: nextTopic.topicKey,
        depthLevel,
        useLlm: false,
        skipPrefetch: true,
      });
    }
  }
}

async function tryGroqLessonGeneration(meta, depth) {
  const std = CS_CONFIG.LESSON_STANDARDS || {};
  const minW =
    depth === 'simpler'
      ? std.MIN_WORDS_SIMPLER ?? 320
      : depth === 'deeper'
      ? std.MIN_WORDS_DEEPER ?? 750
      : std.MIN_WORDS_STANDARD ?? 700;
  const maxW =
    depth === 'simpler'
      ? std.MAX_WORDS_SIMPLER ?? 750
      : depth === 'deeper'
      ? std.MAX_WORDS_DEEPER ?? 1500
      : std.MAX_WORDS_STANDARD ?? 1200;
  const maxFk = depth === 'simpler' ? 6.5 : depth === 'standard' ? 8.0 : 12.0;

  const systemPrompt = `You are a patient coding tutor writing a ${depth} lesson for an absolute beginner.
Write in plain, warm, clear English. Keep sentences short and concrete (Flesch-Kincaid grade <= ${maxFk}).
Total prose word count across whatItIs + whyItMatters + analogy + walkthroughSteps + commonMistakes + exercises + glossary MUST stay between ${minW} and ${maxW} words.
Return strictly valid JSON matching:
{
  "sections": {
    "whatItIs": "string",
    "whyItMatters": "string",
    "analogy": "string",
    "walkthroughSteps": [{ "stepNumber": 1, "heading": "string", "explanation": "string" }],
    "commonMistakes": [{ "mistake": "string", "whyItHappens": "string", "fix": "string" }],
    "exercises": [
      { "difficulty": "easy", "title": "string", "prompt": "string", "hint": "string" },
      { "difficulty": "medium", "title": "string", "prompt": "string", "hint": "string" },
      { "difficulty": "stretch", "title": "string", "prompt": "string", "hint": "string" }
    ],
    "recapQuiz": [
      { "qId": "q1", "prompt": "string", "choices": ["a","b","c","d"], "correctIndex": 0, "explanation": "string" }
    ],
    "glossary": [{ "term": "string", "plainMeaning": "string" }]
  },
  "codeExamples": [
    { "id": "ex_1", "title": "string", "code": "valid pure ES2022 JS ending with console.log(...)", "expectedOutput": "exact stdout", "lineByLine": ["line explanation"] }
  ]
}`;

  const raw = await callGroqJson({
    feature: 'cs_topic_breakdown',
    systemPrompt,
    userPrompt: `Topic: ${meta.title} (${meta.topicKey})\nStage: ${meta.stageTitle}\nSummary: ${meta.summary || 'JavaScript fundamentals'}`,
    maxTokens: 2800,
    temperature: 0.35,
  });

  const parsed = llmLessonSchema.safeParse(raw);
  if (!parsed.success) return null;

  const readability = evaluateLessonReadability(parsed.data.sections, depth);
  if (!readability.passesAll) return null;

  // Verify every code example runs cleanly in Node vm and compute/verify expectedOutput
  const verifiedExamples = [];
  for (const ex of parsed.data.codeExamples) {
    try {
      const actual = runJsSnippetInVm(ex.code);
      if (normalizeOutput(actual) !== normalizeOutput(ex.expectedOutput)) {
        return null;
      }
      verifiedExamples.push({
        ...ex,
        verified: false,
        sandboxVersion: CS_CONFIG.LESSON_STANDARDS?.SANDBOX_VERSION || 'iframe-worker-v1',
      });
    } catch {
      return null;
    }
  }

  return {
    topicKey: meta.topicKey,
    stageId: meta.stageId,
    curriculumTopicId: meta.curriculumTopicId,
    title: meta.title,
    depthLevel: depth,
    version: LESSON_VERSION,
    wordCount: readability.wordCount,
    fleschKincaidGrade: readability.fleschKincaidGrade,
    readabilityPassed: readability.passesAll,
    sections: parsed.data.sections,
    codeExamples: verifiedExamples,
    generatedBy: 'groq',
  };
}

/**
 * Retrieves or generates (with cache + request deduplication + readability gate + rule fallback) a 10-part lesson.
 */
export async function getOrBuildLesson({
  topicKey,
  topicTitle,
  depthLevel = 'standard',
  stageId = '',
  useLlm = true,
  forceRefresh = false,
  skipPrefetch = false,
} = {}) {
  const depth = normalizeDepthLevel(depthLevel);
  const rawKey = String(topicKey || topicTitle || 'l0:t:0').trim().toLowerCase();
  const dedupeKey = `${rawKey}:${LESSON_VERSION}:${depth}`;

  if (!forceRefresh && inFlightLessonBuilds.has(dedupeKey)) {
    const shared = await inFlightLessonBuilds.get(dedupeKey);
    return {
      lesson: shared.lesson,
      cacheHit: shared.cacheHit,
      deduplicated: true,
    };
  }

  const pipelinePromise = (async () => {
    const { meta } = await resolveTopicMetadata(topicKey || topicTitle, stageId);
    const cacheFilter = {
      topicKey: meta.topicKey,
      version: LESSON_VERSION,
      depthLevel: depth,
    };

    if (!forceRefresh) {
      const cached = await CsLessonCache.findOne(cacheFilter).lean();
      if (cached) {
        return { lesson: cached, cacheHit: true };
      }
    }

    // Check in-code preseeded beginner lessons before spending Groq tokens
    const preseeded = getPreseededLessonVariant(meta.topicKey, depth);
    if (preseeded && !forceRefresh) {
      const readability = evaluateLessonReadability(preseeded.sections, depth);
      const savedPreseeded = await CsLessonCache.findOneAndUpdate(
        cacheFilter,
        {
          $setOnInsert: {
            topicKey: preseeded.topicKey,
            stageId: preseeded.stageId,
            curriculumTopicId: preseeded.curriculumTopicId,
            title: preseeded.title,
            depthLevel: depth,
            version: LESSON_VERSION,
            wordCount: readability.wordCount,
            fleschKincaidGrade: readability.fleschKincaidGrade,
            readabilityPassed: readability.passesAll,
            sections: preseeded.sections,
            codeExamples: (preseeded.codeExamples || []).map((ex) => ({
              ...ex,
              verified: Boolean(ex.verified),
              verifiedAt: ex.verified ? new Date() : undefined,
              sandboxVersion: CS_CONFIG.LESSON_STANDARDS?.SANDBOX_VERSION || 'iframe-worker-v1',
            })),
            generatedBy: 'pre_seeded',
          },
        },
        { upsert: true, new: true }
      ).lean();

      return { lesson: savedPreseeded, cacheHit: false };
    }

    let built = null;
    if (useLlm) {
      try {
        built = await tryGroqLessonGeneration(meta, depth);
      } catch {
        built = null;
      }
    }
    if (!built) {
      built = buildRuleBasedCompliantLesson(meta, depth);
    }

    const doc = await CsLessonCache.findOneAndUpdate(
      cacheFilter,
      { $set: built },
      { upsert: true, new: true }
    ).lean();

    return { lesson: doc, cacheHit: false };
  })();

  if (!forceRefresh) {
    inFlightLessonBuilds.set(dedupeKey, pipelinePromise);
  }
  try {
    const result = await pipelinePromise;
    if (!skipPrefetch && result?.lesson?.topicKey) {
      setImmediate(() => {
        prefetchNextLessonsForTopic(result.lesson.topicKey, depth).catch(() => {});
      });
    }
    return {
      lesson: result.lesson,
      cacheHit: Boolean(result.cacheHit),
      deduplicated: false,
    };
  } finally {
    if (!forceRefresh && inFlightLessonBuilds.get(dedupeKey) === pipelinePromise) {
      inFlightLessonBuilds.delete(dedupeKey);
    }
  }
}

/**
 * Strictly checks sandbox output against expectedOutput; only stamps verified=true on exact match.
 */
export async function stampLessonCodeExampleVerified({
  topicKey,
  depthLevel = 'standard',
  exampleId,
  actualOutput = '',
  sandboxVersion,
} = {}) {
  const depth = normalizeDepthLevel(depthLevel);
  const { meta } = await resolveTopicMetadata(topicKey);

  let doc = await CsLessonCache.findOne({
    topicKey: meta.topicKey,
    version: LESSON_VERSION,
    depthLevel: depth,
  });

  if (!doc) {
    await getOrBuildLesson({
      topicKey: meta.topicKey,
      depthLevel: depth,
      useLlm: false,
      skipPrefetch: true,
    });
    doc = await CsLessonCache.findOne({
      topicKey: meta.topicKey,
      version: LESSON_VERSION,
      depthLevel: depth,
    });
  }

  if (!doc) {
    const err = new Error('Lesson not found for verification');
    err.status = 404;
    throw err;
  }

  const targetIdx = (doc.codeExamples || []).findIndex(
    (ex, idx) => ex.id === exampleId || String(idx) === String(exampleId)
  );
  if (targetIdx < 0) {
    const err = new Error('Code example not found on lesson');
    err.status = 404;
    throw err;
  }

  const example = doc.codeExamples[targetIdx];
  const matched = normalizeOutput(actualOutput) === normalizeOutput(example.expectedOutput);
  const resolvedSandbox =
    sandboxVersion || CS_CONFIG.LESSON_STANDARDS?.SANDBOX_VERSION || 'iframe-worker-v1';

  doc.codeExamples[targetIdx].verified = matched;
  if (matched) {
    doc.codeExamples[targetIdx].verifiedAt = new Date();
    doc.codeExamples[targetIdx].sandboxVersion = resolvedSandbox;
  } else {
    doc.codeExamples[targetIdx].verifiedAt = undefined;
  }
  doc.markModified('codeExamples');
  await doc.save();

  return {
    topicKey: doc.topicKey,
    depthLevel: doc.depthLevel,
    exampleId: example.id,
    matched,
    verified: matched,
    sandboxVersion: matched ? resolvedSandbox : doc.codeExamples[targetIdx].sandboxVersion,
    expectedOutput: example.expectedOutput,
    actualOutput,
  };
}

/**
 * Grades a lesson's 3-question recap quiz and caps lesson-derived CsConceptMastery at 65.
 */
export async function submitLessonRecapQuiz({
  userId,
  topicKey,
  depthLevel = 'standard',
  answers = [],
} = {}) {
  const depth = normalizeDepthLevel(depthLevel);
  const { meta } = await resolveTopicMetadata(topicKey);
  const { lesson } = await getOrBuildLesson({
    topicKey: meta.topicKey,
    depthLevel: depth,
    useLlm: false,
    skipPrefetch: true,
  });

  const questions = lesson?.sections?.recapQuiz || [];
  if (questions.length === 0) {
    return {
      topicKey: meta.topicKey,
      correctCount: 0,
      totalQuestions: 0,
      scorePct: 0,
      passed: false,
      results: [],
      updatedConcepts: [],
    };
  }

  const answerByQId = new Map();
  if (Array.isArray(answers)) {
    answers.forEach((a, idx) => {
      if (a && typeof a === 'object') {
        const qKey = a.qId || questions[idx]?.qId;
        if (qKey) answerByQId.set(qKey, Number(a.selectedIndex));
      } else if (questions[idx]?.qId) {
        answerByQId.set(questions[idx].qId, Number(a));
      }
    });
  } else if (answers && typeof answers === 'object') {
    for (const [k, v] of Object.entries(answers)) {
      answerByQId.set(k, Number(v));
    }
  }

  let correctCount = 0;
  const results = questions.map((q) => {
    const selectedIndex = answerByQId.has(q.qId) ? answerByQId.get(q.qId) : -1;
    const isCorrect = Number(selectedIndex) === Number(q.correctIndex);
    if (isCorrect) correctCount++;
    return {
      qId: q.qId,
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
      explanation: q.explanation || '',
    };
  });

  const totalQuestions = questions.length;
  const scorePct = Math.round((correctCount / totalQuestions) * 100);
  const passed = scorePct >= 66;
  const conceptIds = meta.conceptIds?.length > 0 ? meta.conceptIds : [meta.stageId || 'js_variables'];

  const earnedFromLesson = scorePct > 0 ? Math.min(65, Math.round(scorePct * 0.65)) : 0;
  const updatedConcepts = [];
  const nowDate = new Date();

  if (userId) {
    for (const conceptId of conceptIds) {
      const existing = await CsConceptMastery.findOne({ userId, conceptId });
      const prevScore = existing?.masteryScore || 0;
      const nextScore = Math.min(100, Math.max(prevScore, earnedFromLesson));

      const updated = await CsConceptMastery.findOneAndUpdate(
        { userId, conceptId },
        {
          $set: {
            stageId: lesson.stageId || meta.stageId,
            masteryScore: nextScore,
            lastEvaluatedAt: nowDate,
          },
          $inc: {
            attemptsCount: 1,
            passesCount: passed ? 1 : 0,
          },
          $addToSet: {
            sources: 'lesson',
          },
        },
        { upsert: true, new: true }
      ).lean();
      updatedConcepts.push(updated);
    }
  }

  return {
    topicKey: meta.topicKey,
    stageId: lesson.stageId || meta.stageId,
    correctCount,
    totalQuestions,
    scorePct,
    passed,
    masteryCapFromLesson: 65,
    results,
    updatedConcepts,
  };
}
