import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const SCREENSHOT_DIR =
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_c8';

const API_BASE = 'http://localhost:5000/api/v1';

function getLagosTimeCandidates() {
  const now = new Date();
  const candidates = [];
  for (const offsetSec of [-60, 0, 60]) {
    const dt = new Date(now.getTime() + offsetSec * 1000);
    const hhmm24 = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Lagos',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(dt);
    const h12 = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Lagos',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
    candidates.push(hhmm24, h12, h12.replace(/\s?(AM|PM)/i, ''));
  }
  return candidates;
}

function solvePredictSnippet(codeSnippet = '') {
  try {
    const out = [];
    const mockConsole = { log: (...a) => out.push(a.join(' ')) };
    const fn = new Function('console', codeSnippet);
    fn(mockConsole);
    return out[0] ?? '';
  } catch {
    return '';
  }
}

function buildWorkingCodeForPrompt(prompt = '', starterCode = '') {
  const fnMatch = /function\s+([a-zA-Z0-9_$]+)\s*\(([^)]*)\)/.exec(starterCode);
  const fnName = fnMatch ? fnMatch[1] : 'solve';
  const params = fnMatch
    ? fnMatch[2]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : ['a', 'b'];

  if (fnName.startsWith('update') && starterCode.includes('const current')) {
    return starterCode.replace('const current =', 'let current =');
  }
  if (fnName.startsWith('parse') && starterCode.includes('textCost + tax')) {
    return starterCode.replace('textCost + tax', 'Number(textCost) + Number(tax)');
  }
  if (fnName.startsWith('format') && starterCode.includes('return "${hub}: ${amount}"')) {
    return starterCode.replace('"${hub}: ${amount}"', '`${hub}: ${amount}`');
  }
  if (fnName.startsWith('matchesExact')) {
    return starterCode.replace('inputVal == target', 'inputVal === target');
  }
  if (fnName.startsWith('sum') && starterCode.includes('\n  total;\n')) {
    return starterCode.replace('\n  total;\n', '\n  return total;\n');
  }
  if (fnName.startsWith('clean') && starterCode.includes('text.trim();\n  return text;')) {
    return starterCode.replace('text.trim();\n  return text;', 'return text.trim();');
  }
  if (fnName.startsWith('calc')) {
    return `function ${fnName}(${params.join(', ')}) { return Number(${params[0]}) * Number(${params[1]}); }`;
  }
  if (fnName.startsWith('build')) {
    const unitMatch = /<count>\s+([A-Za-z]+)"/.exec(prompt);
    const unit = unitMatch ? unitMatch[1] : 'units';
    return `function ${fnName}(${params.join(', ')}) { return \`\${${params[0]}} -> \${${params[1]}} ${unit}\`; }`;
  }
  if (fnName.startsWith('inspect')) {
    return `function ${fnName}(${params.join(', ')}) { return typeof ${params[0]}; }`;
  }
  if (fnName.startsWith('addFee')) {
    return `function ${fnName}(${params.join(', ')}) { let total = Number(${params[0]}); total += Number(${params[1]}); return total; }`;
  }
  if (fnName.startsWith('isSame')) {
    return `function ${fnName}(${params.join(', ')}) { return ${params[0]} === ${params[1]}; }`;
  }
  if (fnName.startsWith('cleanNote')) {
    return `function ${fnName}(${params.join(', ')}) { return String(${params[0]}).trim().toLowerCase(); }`;
  }
  return starterCode;
}

function pickCorrectMcqIndex(prompt = '', choices = []) {
  const lowerChoices = choices.map((c) => c.toLowerCase());
  const pickIdx = (pred) => {
    const idx = lowerChoices.findIndex(pred);
    return idx >= 0 ? idx : 0;
  };
  const lp = prompt.toLowerCase();
  if (lp.includes('never changes') || lp.includes('protects it')) {
    return pickIdx((c) => c === 'const');
  }
  if (lp.includes('increments on each sale') || lp.includes('which keyword is appropriate')) {
    return pickIdx((c) => c === 'let');
  }
  if (lp.includes('const rate =') || lp.includes('reassignment')) {
    return pickIdx((c) => c.includes('typeerror'));
  }
  if (lp.includes('why avoid `var')) {
    return pickIdx((c) => c.includes('function-scoped') || c.includes('leaks'));
  }
  if (lp.includes('what makes `let` succeed')) {
    return pickIdx((c) => c.includes('reassignment'));
  }
  if (lp.includes('before any assignment') || lp.includes('let label')) {
    return pickIdx((c) => c.includes('undefined'));
  }
  if (lp.includes('safer than let') || lp.includes('default pick')) {
    return pickIdx((c) => c.includes('will not change') || c.includes('intentions'));
  }
  if (lp.includes('valid identifier names')) {
    return pickIdx((c) => c.includes('letters, digits'));
  }
  if (lp.includes('typeof')) {
    if (lp.includes('typeof paid')) return pickIdx((c) => c.includes('boolean'));
    if (lp.includes('typeof')) return pickIdx((c) => c === 'typeof' || c.includes('typeof'));
  }
  if (lp.includes('number(') && lp.includes('concatenation')) {
    return pickIdx((c) => c.includes('concatenation'));
  }
  if (lp.includes('null')) {
    return pickIdx((c) => c.includes('empty') || c.includes('cleared'));
  }
  if (lp.includes('nan')) {
    return pickIdx((c) => c.includes('isnan'));
  }
  if (lp.includes('boolean("")') && lp.includes('boolean(')) {
    return pickIdx((c) => c === 'false and true');
  }
  if (lp.includes('how do their types differ')) {
    return pickIdx((c) => c.includes('"number"') && c.includes('"string"'));
  }
  if (lp.includes('boolean(note)')) {
    return pickIdx((c) => c === 'false');
  }
  if (lp.includes('template literal') || lp.includes('${city}')) {
    return pickIdx((c) => c.includes('`${city}'));
  }
  if (lp.includes('accidental spaces')) {
    return pickIdx((c) => c.includes('.trim()'));
  }
  if (lp.includes('how many characters')) {
    return pickIdx((c) => c.includes('.length'));
  }
  if (lp.includes('how a customer capitalized')) {
    return pickIdx((c) => c.includes('tolowercase'));
  }
  if (lp.includes('mentions')) {
    return pickIdx((c) => c.includes('.includes'));
  }
  if (lp.includes('mutate the original')) {
    return pickIdx((c) => c.includes('immutable'));
  }
  if (lp.includes('two lines inside one message')) {
    return pickIdx((c) => c.includes('newline') || c.includes('\\n'));
  }
  if (lp.includes('slicing the first 3')) {
    return pickIdx((c) => c.includes('.slice(0, 3)'));
  }
  return pickIdx((c) => c.includes('strict') || c.includes('const') || c.includes('type'));
}

function pickCorrectRevisionOption(choices = []) {
  const lower = choices.map((c) => c.toLowerCase());
  const match = lower.findIndex(
    (c) =>
      c === 'const' ||
      c === 'string' ||
      c.includes('backtick') ||
      c === 'false' ||
      c.includes('both conda') ||
      c.includes('falls through') ||
      c === 'continue' ||
      c.includes('check inputs')
  );
  return match >= 0 ? match : 0;
}

test.describe('Phase C8 End-to-End Absolute Beginner Journey', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('C8-E2E: Full Beginner Journey across Stages A-G (Onboarding -> Time & Timer -> Lesson & Sandbox -> Project Gate & Portfolio -> Fail/Revise/Pass Stage 1 -> Career & Friend Note & Nudge -> A11y, 390px Mobile & Export)', async ({
    page,
  }) => {
    test.setTimeout(240000);

    const pageErrors = [];
    const consoleErrors = [];
    let capturing = false;
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (capturing && msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // =========================================================================
    // STAGE A: Registration, 3-Destination IA Check, Zero Stray Badges & Plan v2
    // =========================================================================
    const email = `c8_beginner_${Date.now()}@roomzero.test`;
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('Ada Beginner');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/register'), { timeout: 20000 });

    capturing = true;
    await page.goto('/cs');
    await expect(page.getByTestId('cs-page-shell')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('[aria-label="CS Track views"] > button')).toHaveCount(3);
    await expect(page.getByTestId('cs-unread-badge')).toHaveCount(0);
    await expect(page.getByTestId('app-cs-badge')).toHaveCount(0);
    await expect(page.getByTestId('cs-today-strip')).toContainText('Stage 1');
    await expect(page.getByTestId('cs-today-strip')).toContainText('JavaScript Basics I');

    await expect(page.getByTestId('cs-onboarding-card')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('onb-hours-2').click();
    await page.getByTestId('onb-schedule-internship-work-weekdays').click();
    await page.getByTestId('cs-onboarding-submit').click();

    await expect(page.getByTestId('cs-plan-accept-btn').first()).toBeVisible({ timeout: 20000 });
    await page.getByTestId('cs-plan-accept-btn').first().click();
    await expect(page.getByTestId('cs-plan-accept-btn')).toHaveCount(0, { timeout: 15000 });
    await expect(page.getByTestId('cs-pinned-plan-bar')).toContainText('Pinned Plan · v2', {
      timeout: 15000,
    });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c8_01_onboarding_plan_accepted.png') });

    // =========================================================================
    // STAGE B: Authoritative Time Truth & Server-Persisted Focus Timer
    // =========================================================================
    await expect(page.getByTestId('cs-authoritative-clock')).toBeVisible();
    const countBeforeTime = await page.getByTestId('cs-msg-assistant').count();
    await page.getByTestId('cs-chat-input').fill('What time is it?');
    await page.getByTestId('cs-chat-send').click();

    await expect(page.getByTestId('cs-msg-assistant')).toHaveCount(countBeforeTime + 1, {
      timeout: 35000,
    });
    await expect(page.getByTestId('cs-msg-streaming')).toHaveCount(0, { timeout: 35000 });

    const timeReply = await page.getByTestId('cs-msg-assistant').last().innerText();
    const validTimes = getLagosTimeCandidates();
    expect(
      validTimes.some((t) => timeReply.toLowerCase().includes(t.toLowerCase())),
      `Expected Lagos time (${validTimes.join(' | ')}) in reply: ${timeReply}`
    ).toBeTruthy();

    await page.getByTestId('cs-strip-start-timer').click();
    await expect(page.getByTestId('cs-strip-active-timer')).toBeVisible({ timeout: 15000 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('cs-page-shell')).toBeVisible({ timeout: 25000 });
    await expect(page.getByTestId('cs-strip-active-timer')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('cs-strip-active-timer').getByRole('button', { name: 'Stop timer' }).click();
    await expect(page.getByTestId('cs-strip-active-timer')).toHaveCount(0, { timeout: 15000 });

    // =========================================================================
    // STAGE C: Plain-Language 10-Part Lesson + Sandbox Verify + Recap Quiz (65%)
    // =========================================================================
    await page.getByTestId('cs-nav-roadmap').click();
    await expect(page.getByTestId('cs-roadmap-view')).toBeVisible({ timeout: 15000 });
    const topicRow = page.getByTestId('roadmap-topic-l0:t:0');
    await expect(topicRow).toBeVisible({ timeout: 15000 });
    await topicRow.getByRole('button', { name: /Explain Simply/i }).click();

    const reader = page.getByTestId('cs-lesson-reader');
    await expect(reader).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('lesson-word-count')).toContainText(/\d+\s+words/, { timeout: 15000 });

    const stdWords = Number.parseInt(await page.getByTestId('lesson-word-count').innerText(), 10);
    expect(stdWords).toBeGreaterThanOrEqual(700);
    expect(stdWords).toBeLessThanOrEqual(1200);
    const stdFk = Number.parseFloat(
      (await page.getByTestId('lesson-fk-grade').innerText()).replace(/[^0-9.]/g, '')
    );
    expect(stdFk).toBeLessThanOrEqual(8.0);
    const plainReaderText = await reader.innerText();
    expect(plainReaderText.includes('```')).toBe(false);
    expect(plainReaderText.includes('###')).toBe(false);

    await page.getByTestId('lesson-depth-simpler').click();
    await expect
      .poll(async () => Number.parseInt(await page.getByTestId('lesson-word-count').innerText(), 10))
      .toBeLessThanOrEqual(750);
    const simplerFk = Number.parseFloat(
      (await page.getByTestId('lesson-fk-grade').innerText()).replace(/[^0-9.]/g, '')
    );
    expect(simplerFk).toBeLessThanOrEqual(6.5);

    await page.getByTestId('lesson-depth-standard').click();
    await expect
      .poll(async () => Number.parseInt(await page.getByTestId('lesson-word-count').innerText(), 10))
      .toBeGreaterThanOrEqual(700);

    await page.getByTestId('lesson-verify-example-0').click();
    await expect(page.getByTestId('lesson-example-output-0')).toContainText('Fare: 500 Left: 2', {
      timeout: 12000,
    });
    await expect(page.getByTestId('lesson-example-verified-0')).toContainText('Verified');

    await page.getByTestId('lesson-recap-quiz').scrollIntoViewIfNeeded();
    await page.getByTestId('lesson-quiz-q-0-opt-2').click();
    await page.getByTestId('lesson-quiz-q-1-opt-0').click();
    await page.getByTestId('lesson-quiz-q-2-opt-1').click();
    await page.getByTestId('lesson-quiz-submit').click();

    const quizResult = page.getByTestId('lesson-quiz-result');
    await expect(quizResult).toContainText('Score: 100% (3/3)', { timeout: 12000 });
    await expect(quizResult).toContainText('js_variables: 65%');
    await quizResult.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c8_02_roadmap_lesson_verified.png') });
    await page.getByLabel('Close lesson reader').click();

    // =========================================================================
    // STAGE D: Project Mastery Gate Refusal & SSRF-Safe Portfolio Review
    // =========================================================================
    await page.getByTestId('cs-nav-build').click();
    await expect(page.getByTestId('cs-build-view')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('cs-portfolio-primer')).toContainText('4 Core Builds');
    await expect(page.getByTestId('portfolio-progress-pill')).toContainText('0 / 5 verified', {
      timeout: 15000,
    });

    const calcCard = page.getByTestId('build-project-l0:p:0');
    await expect(calcCard).toBeVisible();
    await expect(calcCard).toHaveAttribute('data-locked', 'true');
    await expect(page.getByTestId('project-concept-l0:p:0-js_variables')).toContainText('65%/70%', {
      timeout: 15000,
    });

    await page.getByTestId('build-gate-check-input').fill('build a calculator');
    await page.getByTestId('build-gate-check-btn').click();
    const gateResBox = page.getByTestId('build-gate-result');
    await expect(gateResBox).toContainText('Locked right now: Grade & Tip Calculator', {
      timeout: 12000,
    });
    await expect(gateResBox).toContainText('Safe next step:');

    await page.getByTestId('portfolio-archetype-select').selectOption('personal_site');
    await page.getByTestId('portfolio-title-input').fill('C8 Beginner Draft Site');
    await page.getByTestId('portfolio-live-input').fill('http://127.0.0.1:5000');
    await page.getByTestId('portfolio-notes-input').fill('SSRF safety check in beginner journey');
    await page.getByTestId('portfolio-review-submit').click();

    const reviewCard = page.getByTestId('portfolio-review-card');
    await expect(reviewCard).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('portfolio-verdict-badge')).toContainText('Not Ready Yet');
    await expect(reviewCard).toContainText('SSRF Security Block');
    await expect(reviewCard).toContainText('Next 3 Concrete Actions');
    await reviewCard.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c8_03_build_gate_and_portfolio.png') });

    // =========================================================================
    // STAGE E: Stage 1 Fail -> Gated Revision -> Non-Repeating Retest -> Stage 2
    // =========================================================================
    await page.getByTestId('cs-nav-roadmap').click();
    await expect(page.getByTestId('cs-roadmap-view')).toBeVisible({ timeout: 15000 });

    for (const tid of ['l0:t:0', 'l0:t:1', 'l0:t:4']) {
      await page.getByTestId(`roadmap-toggle-${tid}`).click();
    }
    await expect(page.getByTestId('stage-status-pill-s1_js_vars')).toContainText('Ready for Test', {
      timeout: 15000,
    });

    await page.getByTestId('stage-take-test-s1_js_vars').click();
    const testModal = page.getByTestId('cs-stage-test-modal');
    await expect(testModal).toBeVisible({ timeout: 15000 });
    await expect(page.locator('[data-testid^="test-q-"]').first()).toBeVisible({ timeout: 15000 });

    const probeRes = await page.evaluate(async () => window.__csSandboxRunner.probeSandboxIsolation());
    expect(probeRes.origin).toBe('null');
    expect(probeRes.cookieBlocked).toBe(true);
    expect(probeRes.localStorageBlocked).toBe(true);
    expect(probeRes.parentAccessBlocked).toBe(true);
    expect(probeRes.fetchDisabledInWorker).toBe(true);

    const att1Prompts = await page.locator('[data-testid^="test-q-"] p').allInnerTexts();
    expect(att1Prompts.length).toBe(5);

    await page.getByTestId('stage-test-submit-btn').click();
    await expect(page.getByTestId('stage-test-result')).toContainText('Revision Needed', {
      timeout: 20000,
    });
    await page.getByTestId('stage-test-goto-revisions-btn').click();
    await expect(testModal).toHaveCount(0);

    await expect(page.getByTestId('stage-retest-locked-s1_js_vars')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('failed-test-log-toggle-s1_js_vars').click();
    await expect(page.getByTestId('failed-test-log-list-s1_js_vars')).toBeVisible();

    while ((await page.locator('[data-testid^="revision-task-"]').count()) > 0) {
      const taskCard = page.locator('[data-testid^="revision-task-"]').first();
      const taskTid = (await taskCard.getAttribute('data-testid')).replace('revision-task-', '');
      const opts = await taskCard.locator(`[data-testid^="revision-opt-${taskTid}-"]`).allInnerTexts();
      if (opts.length > 0) {
        const rightIdx = pickCorrectRevisionOption(opts);
        await page.getByTestId(`revision-opt-${taskTid}-${rightIdx}`).click();
      }
      await page.getByTestId(`revision-complete-btn-${taskTid}`).click();
      await expect(page.getByTestId(`revision-task-${taskTid}`)).toHaveCount(0, { timeout: 10000 });
    }

    await expect(page.getByTestId('stage-retest-btn-s1_js_vars')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('stage-retest-btn-s1_js_vars').click();
    await expect(testModal).toBeVisible({ timeout: 15000 });
    await expect(testModal).toContainText('Attempt #2', { timeout: 15000 });

    const att2Prompts = await page.locator('[data-testid^="test-q-"] p').allInnerTexts();
    expect(att2Prompts.length).toBe(5);
    const att1Set = new Set(att1Prompts.map((s) => s.trim().toLowerCase()));
    for (const p2 of att2Prompts) {
      expect(att1Set.has(p2.trim().toLowerCase())).toBe(false);
    }

    const qBoxes = await page.locator('[data-testid^="test-q-"]').all();
    for (const qBox of qBoxes) {
      const tid = (await qBox.getAttribute('data-testid')).replace('test-q-', '');
      const promptText = await qBox.locator('p').first().innerText();

      if ((await qBox.locator(`[data-testid^="test-mcq-${tid}-"]`).count()) > 0) {
        const choiceTexts = await qBox.locator(`[data-testid^="test-mcq-${tid}-"]`).allInnerTexts();
        await page.getByTestId(`test-mcq-${tid}-${pickCorrectMcqIndex(promptText, choiceTexts)}`).click();
      } else if ((await qBox.locator(`[data-testid="test-predict-${tid}"]`).count()) > 0) {
        const codeSnippet = await qBox.locator('pre').first().innerText();
        await page.getByTestId(`test-predict-${tid}`).fill(solvePredictSnippet(codeSnippet));
      } else if ((await qBox.locator(`[data-testid="test-code-${tid}"]`).count()) > 0) {
        const starter = await page.getByTestId(`test-code-${tid}`).inputValue();
        await page.getByTestId(`test-code-${tid}`).fill(buildWorkingCodeForPrompt(promptText, starter));
        await page.getByTestId(`test-run-sandbox-${tid}`).click();
        await expect(page.getByTestId(`test-sandbox-output-${tid}`)).toContainText('2/2', {
          timeout: 12000,
        });
      } else if ((await qBox.locator(`[data-testid="test-explain-${tid}"]`).count()) > 0) {
        await page
          .getByTestId(`test-explain-${tid}`)
          .fill(
            'Use const by default so values cannot be overwritten or reassigned unexpectedly, and use let only when a counter must change. Quoted strings join with + via text concatenation instead of Number() math, === checks both value and type to stop == coercion bugs, typeof checks runtime string vs number bugs early, backtick ${} template literals improve readability with multiple lines, and null marks intentionally empty while undefined is unassigned.'
          );
      }
    }

    await page.getByTestId('stage-test-submit-btn').click();
    await expect(page.getByTestId('stage-test-result')).toContainText('Stage Passed', {
      timeout: 25000,
    });
    await page.getByTestId('stage-test-done-btn').click();
    await expect(testModal).toHaveCount(0);
    await expect(page.getByTestId('stage-status-pill-s1_js_vars')).toContainText('Passed', {
      timeout: 20000,
    });
    await expect(page.getByTestId('stage-status-pill-s2_js_ops')).toContainText('Active Stage', {
      timeout: 10000,
    });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'c8_04_stage1_passed_stage2_unlocked.png'),
    });

    // =========================================================================
    // STAGE F: AI-Era Career Counsellor + Friend Scam Block + Proactive Nudge
    // =========================================================================
    await page.getByTestId('cs-nav-mentor').click();
    await expect(page.getByTestId('cs-mentor-chat-home')).toBeVisible({ timeout: 15000 });

    const beforePathsCards = await page.getByTestId('cs-card-paths').count();
    await page.getByTestId('cs-chat-input').fill('Will AI replace full-stack developers?');
    await page.getByTestId('cs-chat-send').click();
    await expect(page.getByTestId('cs-card-paths')).toHaveCount(beforePathsCards + 1, {
      timeout: 35000,
    });
    await expect(page.getByTestId('cs-msg-streaming')).toHaveCount(0, { timeout: 35000 });
    const pathsCard = page.getByTestId('cs-card-paths').last();
    await expect(pathsCard).toBeVisible({ timeout: 10000 });
    await expect(pathsCard.getByTestId('cs-paths-date')).toContainText(/As of \d{4}-\d{2}-\d{2}/);
    await expect(pathsCard).toContainText('No income guarantees');

    const beforeScamCards = await page.getByTestId('cs-card-friend-verdict').count();
    await page
      .getByTestId('cs-chat-input')
      .fill('My friend told me: Pay N50k for a guaranteed 10x weekly crypto ROI trading bot');
    await page.getByTestId('cs-chat-send').click();
    await expect(page.getByTestId('cs-card-friend-verdict')).toHaveCount(beforeScamCards + 1, {
      timeout: 35000,
    });
    await expect(page.getByTestId('cs-msg-streaming')).toHaveCount(0, { timeout: 35000 });
    const scamCard = page.getByTestId('cs-card-friend-verdict').last();
    await expect(scamCard).toBeVisible({ timeout: 10000 });
    await expect(scamCard.getByTestId('cs-friend-verdict-badge')).toContainText(/red flag scam/i);
    await expect(scamCard).toContainText('Kept out of your active study plan');

    await page.getByTestId('cs-prefs-btn').click();
    await expect(page.getByTestId('cs-push-limits-note')).toBeVisible();
    await page.getByTestId('cs-prefs-preview-nudge').click();
    await expect(page.getByTestId('cs-prefs-sheet')).toHaveCount(0, { timeout: 15000 });

    const nudgeCard = page.getByTestId('cs-card-nudge').last();
    await expect(nudgeCard).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('cs-unread-badge')).toContainText('1');
    await expect(page.getByTestId('app-cs-badge')).toContainText('1');

    await nudgeCard.scrollIntoViewIfNeeded();
    await nudgeCard.getByTestId('nudge-snooze-1h').click();
    await expect(nudgeCard.getByTestId('nudge-status-pill')).toContainText(/snoozed/i, {
      timeout: 15000,
    });
    await expect(page.getByTestId('cs-unread-badge')).toHaveCount(0);
    await expect(page.getByTestId('app-cs-badge')).toHaveCount(0);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'c8_05_mentor_career_friend_nudge.png'),
    });

    // =========================================================================
    // STAGE G: A11y Landmarks & Buttons + 390x844 Mobile Across All 3 Views + Export
    // =========================================================================
    const a11yReport = await page.evaluate(() => {
      const hasMain = Boolean(document.querySelector('main'));
      const hasHeader = Boolean(document.querySelector('header'));
      const nav = document.querySelector('nav[aria-label="CS Track views"]');
      const activeBtn = nav?.querySelector('button[aria-current="page"]');
      const shell = document.querySelector('[data-testid="cs-page-shell"]');
      const unlabeledButtons = [];
      for (const btn of Array.from(shell?.querySelectorAll('button') || [])) {
        const style = window.getComputedStyle(btn);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = btn.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const label =
          btn.innerText.trim() ||
          btn.getAttribute('aria-label')?.trim() ||
          btn.getAttribute('title')?.trim() ||
          '';
        if (!label) unlabeledButtons.push(btn.outerHTML.slice(0, 80));
      }
      return { hasMain, hasHeader, hasActiveCurrent: Boolean(activeBtn), unlabeledButtons };
    });
    expect(a11yReport.hasMain).toBe(true);
    expect(a11yReport.hasHeader).toBe(true);
    expect(a11yReport.hasActiveCurrent).toBe(true);
    expect(a11yReport.unlabeledButtons).toEqual([]);

    await page.setViewportSize({ width: 390, height: 844 });
    for (const viewBtn of ['cs-nav-mentor', 'cs-nav-roadmap', 'cs-nav-build']) {
      await page.getByTestId(viewBtn).click();
      await page.waitForTimeout(200);
      const okOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 2
      );
      expect(okOverflow, `Mobile 390px horizontal overflow on ${viewBtn}`).toBeTruthy();
    }
    await page.getByTestId('cs-nav-roadmap').click();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'c8_06_mobile_390_beginner_journey.png'),
    });

    const exportBundle = await page.evaluate(async (apiUrl) => {
      const res = await fetch(`${apiUrl}/account/export`, { credentials: 'include' });
      const json = await res.json();
      return { status: res.status, data: json?.data };
    }, API_BASE);
    expect(exportBundle.status).toBe(200);
    expect(exportBundle.data?.schemaVersion).toBe('1.0');
    const cs = exportBundle.data?.csMentor || {};
    expect(cs.stageProgress?.length).toBeGreaterThanOrEqual(42);
    expect(cs.planVersions?.length).toBeGreaterThanOrEqual(2);
    expect(cs.failedTests?.length).toBeGreaterThanOrEqual(1);
    expect(cs.revisionTasks?.length).toBeGreaterThanOrEqual(1);
    expect(cs.conceptMastery?.length).toBeGreaterThanOrEqual(1);
    expect(cs.portfolioReviews?.length).toBeGreaterThanOrEqual(1);
    expect(cs.friendNotes?.length).toBeGreaterThanOrEqual(1);
    expect(cs.nudges?.length).toBeGreaterThanOrEqual(1);

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join('; ')}`).toEqual([]);
    expect(
      consoleErrors.filter((e) => !e.includes('favicon')),
      `Console errors: ${consoleErrors.join('; ')}`
    ).toEqual([]);
  });
});
