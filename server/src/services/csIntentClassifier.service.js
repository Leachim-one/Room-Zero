import { parseTimerCommand } from './csTimerParser.service.js';
import { callGroqJson } from './groqService.js';

export const INTENT_TYPES = Object.freeze([
  'timer_command',
  'exercise_request',
  'direct_question',
  'career_question',
  'cv_advice',
  'certificate_request',
  'plan_request',
  'emotional_support',
  'mid_session_help',
  'small_talk',
]);

/**
 * Classifies every learner message deterministically first (and optionally via LLM tie-breaker)
 * so the mentor ALWAYS answers the literal question or fulfills the exact request FIRST
 * instead of hijacking with an unwanted daily agenda or roadmap.
 */
export function classifyUserIntentDeterministic(userMessage = '', { hasActiveTimer = false } = {}) {
  const raw = String(userMessage || '').trim();
  const lower = raw.toLowerCase();
  if (!lower) {
    return { intent: 'small_talk', confidence: 0.5, answerFirstRequired: false };
  }

  // 1. Timer command (highest precedence when explicit verb/timer/duration detected)
  const timerCmd = parseTimerCommand(raw);
  if (timerCmd.isTimerCommand) {
    return {
      intent: 'timer_command',
      confidence: 0.96,
      timerCommand: timerCmd,
      answerFirstRequired: true,
    };
  }

  // 2. Emotional support / stress / hopelessness / overwhelmed
  if (
    /\b(hopeless|worthless|feel\s+down|depressed|burnout|burnt\s+out|exhausted|overwhelmed|stuck\s+for\s+years|feel\s+behind|tired\s+of\s+life|want\s+to\s+quit|give\s+up)\b/i.test(
      lower
    )
  ) {
    return { intent: 'emotional_support', confidence: 0.92, answerFirstRequired: true };
  }

  // 3. Exercise / practice problem request (explicitly distinct from roadmap or big project)
  if (
    /\b(exercises?|practice\s+(?:problems?|tasks?|drills?|snippets?|exercises?)|tiny\s+(?:variable|function|loop|array|object|js)\b|(?:small|tiny|quick|more|some|a\s+few|practice)\s+drills?\b|drills?\s+(?:on|for|about)\b|give\s+me\s+(?:some|tiny|small|a\s+few|quick)\s+.*?(?:exercises?|drills?|problems?|tasks?)|var\s*,?\s*let\s*,?\s*const)\b/i.test(
      lower
    )
  ) {
    return { intent: 'exercise_request', confidence: 0.95, answerFirstRequired: true };
  }

  // 4. Certificates request
  if (/\b(certificates?|certifications?|aws\s+certified|freecodecamp|cs50|coursera|az-900|credentials?)\b/i.test(lower)) {
    return { intent: 'certificate_request', confidence: 0.92, answerFirstRequired: true };
  }

  // 5. CV / Resume / LinkedIn / "by hand vs AI" advice
  if (
    /\b(cv|resume|linkedin|by\s+hand\s+(?:or|vs|versus)\s+(?:with\s+)?ai|using\s+ai\s+(?:to\s+build|vs|or|while\s+coding)|ai\s+while\s+coding|portfolio\s+(?:review|ready)|(?:bsc|degree|graduate).*\b(?:cv|resume|linkedin)\b|\b(?:cv|resume|linkedin)\b.*(?:bsc|degree|graduate))\b/i.test(
      lower
    )
  ) {
    return { intent: 'cv_advice', confidence: 0.9, answerFirstRequired: true };
  }

  // 6. Plan / Agenda request (only when user actually asks for an agenda, schedule, or daily plan!)
  if (
    /\b(plan\s+my\s+day|today'?s\s+(?:plan|agenda|schedule)|show\s+(?:my\s+)?plan|what\s+should\s+i\s+do\s+(?:today|right\s+now|next)|my\s+roadmap|agenda\s+for\s+today)\b/i.test(
      lower
    )
  ) {
    return { intent: 'plan_request', confidence: 0.9, answerFirstRequired: true };
  }

  // 7. Career / 5-year relevance / side hustle / earning path question
  if (
    /\b(5\s*years?|five\s+years?|next\s+\d+\s+years?|relevant|will\s+ai\s+replace|side\s*hustles?|career|naira|income|remote\s+jobs?|cloud\s+engineer(?:ing)?|job\s+market|freelanc(?:ing|e)|entry[\s-]+level|meta\s+ads|ghostwriting|clipping|growth\s+operator|human\s+voice|newsletter\s+operator|should\s+i\s+(?:focus|learn|skip)|what\s+to\s+focus|which\s+path)\b/i.test(
      lower
    )
  ) {
    return { intent: 'career_question', confidence: 0.9, answerFirstRequired: true };
  }

  // 8. Mid-session study help when active timer is running or code/debug question asked
  if (
    hasActiveTimer ||
    /\b(why\s+does|how\s+does|what\s+is\s+(?:a|an|the)?\s*(?:const|let|var|function|closure|array|object|loop|promise|async)|syntaxerror|typeerror|referenceerror|debug|stuck\s+on\s+this|explain\s+this\s+code)\b/i.test(
      lower
    )
  ) {
    return { intent: 'mid_session_help', confidence: 0.85, answerFirstRequired: true };
  }

  // 9. Small talk / greeting
  if (/^(hi|hello|hey|yo|good\s+(morning|afternoon|evening)|how\s+are\s+you|thanks|thank\s+you|ok|okay)(?:,?\s+(?:mentor|coach|buddy|there|sir|boss))?[!.\s]*$/i.test(lower)) {
    return { intent: 'small_talk', confidence: 0.9, answerFirstRequired: false };
  }

  // 10. Direct question
  if (
    /\?\s*$/.test(raw) ||
    /^(would|will|what|why|how|when|where|which|should|can|could|do|does|is|are|explain|tell\s+me)\b/i.test(
      lower
    )
  ) {
    return { intent: 'direct_question', confidence: 0.88, answerFirstRequired: true };
  }

  return { intent: 'direct_question', confidence: 0.7, answerFirstRequired: true };
}

/**
 * Optional LLM tie-breaker for low-confidence ambiguous intents.
 */
export async function classifyUserIntent(userMessage = '', opts = {}) {
  const det = classifyUserIntentDeterministic(userMessage, opts);
  if (det.confidence >= 0.85 || opts.skipLlmClassifier) {
    return det;
  }
  try {
    const raw = await callGroqJson({
      feature: 'word_meaning',
      systemPrompt:
        `Classify the user message into one label from ${INTENT_TYPES.join(', ')}. Respond JSON: {"intent":"...","answerFirstRequired":true}.`,
      userPrompt: String(userMessage).slice(0, 600),
      maxTokens: 80,
      temperature: 0,
    });
    if (raw?.intent && INTENT_TYPES.includes(raw.intent)) {
      return {
        ...det,
        intent: raw.intent,
        confidence: 0.85,
        answerFirstRequired: raw.answerFirstRequired !== false,
        usedLlmClassifier: true,
      };
    }
  } catch {
    // Deterministic result stands
  }
  return det;
}

/**
 * Generates Answer-First instructions tailored to the classified intent.
 */
export function buildAnswerFirstSystemDirective(classification = {}, currentStage = null) {
  const intent = classification?.intent || 'direct_question';
  const stageTitle = currentStage?.title || 'Stage 1: JavaScript Basics I';

  const baseRule =
    `\n=== MANDATORY ANSWER-FIRST POLICY ===\n` +
    `- Detected user intent: "${intent}".\n` +
    `- RULE 1: Answer the user's LITERAL question or fulfill their EXACT request FIRST, thoroughly and honestly.\n` +
    `- RULE 2: NEVER substitute an unasked 1-day agenda, generic roadmap, or Pomodoro schedule in place of answering their question.\n` +
    `- RULE 3: Keep in mind the user's real goal (building lasting engineering skills & honest income to support their family and repay their dad for his sacrifices) — warm, realistic, zero scam hype, zero quick-riches promises.\n`;

  if (intent === 'exercise_request') {
    return (
      baseRule +
      `- SPECIFIC TASK: The learner explicitly asked for TINY focused practice exercises (NOT a full roadmap or Grade 8 project). Give 4 to 6 tiny, concrete hands-on exercises matching ${stageTitle} (e.g. var/let/const declaration, reassignment, scope/hoisting trap, string template literal), each with a 1-line hint and collapsed/clearly-labeled expected answer.\n`
    );
  }

  if (intent === 'career_question' || intent === 'direct_question') {
    return (
      baseRule +
      `- SPECIFIC TASK: Answer the exact question directly in paragraph 1. For 5-year tech/AI questions, state what we know vs what is uncertain (2–3 realistic 5-year scenarios: AI commodity coding vs systems/architecture/debugging/product ownership), how MERN + fundamentals remain transferable, and do NOT emit a study agenda unless the user asks for one afterward.\n`
    );
  }

  if (intent === 'cv_advice') {
    return (
      baseRule +
      `- SPECIFIC TASK: Acknowledge their BSc in Computer Science directly, give concrete ATS-safe CV guidance tailored to Nigeria/Benin + remote roles, or give honest balanced advice on building by hand until fundamentals stick vs using AI as a pair-programmer/reviewer (always understanding every line & disclosing AI use transparently).\n`
    );
  }

  return baseRule;
}

/**
 * Deterministic generator for Stage 1 tiny variable exercises (M1 guarantee).
 */
export function buildTinyStage1VariableExercises({ userMessage = '' } = {}) {
  const mentionsGrade8 = /tip calculator|grade/i.test(userMessage);
  const intro = mentionsGrade8
    ? `Good call — skip jumping straight into a multi-feature Grade & Tip Calculator for now. Let's lock in Stage 1 variables with 5 tiny 2-minute exercises first:`
    : `Here are 5 tiny Stage 1 variable exercises focusing cleanly on \`const\`, \`let\`, \`var\`, and string templates:`;

  return (
    `${intro}\n\n` +
    `1. **Constant vs Reassignable (\`const\` vs \`let\`)**\n` +
    `   Create two variables: your birth year (must never change) and your current study streak (starts at \`1\`, then increment to \`2\`).\n` +
    `   - *Hint:* Try reassigning a \`const\` once on purpose to see the \`TypeError\`.\n` +
    `   - *Answer:* \`const birthYear = 2002; let streak = 1; streak = streak + 1;\`\n\n` +
    `2. **Block Scope Trap (\`let\` vs \`var\`)**\n` +
    `   Inside an \`if (true) { ... }\` block, declare one \`var a = 10\` and one \`let b = 20\`. Log both right after the closing \`}\`. Which one leaks outside the block?\n` +
    `   - *Hint:* \`var\` ignores \`{}\` block boundaries; \`let\` respects them.\n` +
    `   - *Answer:* \`a\` prints \`10\`, while \`b\` throws a \`ReferenceError: b is not defined\`.\n\n` +
    `3. **String + Number Coercion Check**\n` +
    `   Predict what \`const price = "500"; const fee = 100; console.log(price + fee);\` prints, then fix it so it prints \`600\`.\n` +
    `   - *Hint:* Wrapping a string in \`Number(...)\` turns text digits into math.\n` +
    `   - *Answer:* Unfixed prints \`"500100"\` (string join). Fixed: \`Number(price) + fee\` prints \`600\`.\n\n` +
    `4. **Template Literal Formatting**\n` +
    `   Store \`city = "Cotonou"\` and \`hours = 2\` in variables, then use backticks (\`\`\`) to build \`"Studying 2 hours in Cotonou today."\`.\n` +
    `   - *Hint:* Use \`\${variableName}\` inside backticks.\n` +
    `   - *Answer:* \`const msg = \\\`Studying \${hours} hours in \${city} today.\\\`;\`\n\n` +
    `5. **Swapping Two \`let\` Variables Safely**\n` +
    `   Given \`let left = "first"; let right = "second";\`, swap their values so \`left\` holds \`"second"\` and \`right\` holds \`"first"\`.\n` +
    `   - *Hint:* Use a temporary third variable (\`const temp = left\`) before overwriting \`left\`.\n` +
    `   - *Answer:* \`const temp = left; left = right; right = temp;\`\n\n` +
    `Try Exercise 1 and 3 first, and paste your answer or output if you want me to check it.`
  );
}

/**
 * Deterministic honest answer for 5-year engineering relevance questions (M1 regression guarantee).
 */
export function buildHonestFiveYearRelevanceAnswer() {
  return (
    `Short honest answer: **specific framework syntax changes quickly, so memorized boilerplate won't stay identical for 5 years — but the core engineering habits behind what I advised will stay relevant and even more valuable.**\n\n` +
    `Here are three realistic scenarios for the next 5 years (based on engineering & AI trends as of 2026; exact timelines remain uncertain):\n` +
    `- **Scenario A (Most Likely — AI handles routine boilerplate):** Simple CRUD UI and standard endpoints keep getting cheaper via coding agents. Knowing system decomposition, clean data modeling, debugging tricky state/security bugs, and reviewing generated code becomes the main differentiator — which is why mastering fundamentals by hand before leaning on AI protects you.\n` +
    `- **Scenario B (Full-Stack + Cloud Hybrid):** Roles in Nigeria, Benin, and international remote teams increasingly expect developers who can handle backend logic, auth/security, cloud deployment, and payments cleanly end-to-end.\n` +
    `- **Scenario C (Fast Tooling Churn / Uncertainty):** Even if UI frameworks evolve, HTTP semantics, SQL/NoSQL data modeling, security, and disciplined testing carry forward.\n\n` +
    `So focus on turning your BSc foundation into real debugging skill and shipped proof of work rather than chasing framework hype.`
  );
}
