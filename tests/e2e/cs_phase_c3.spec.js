import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const SCREENSHOT_DIR =
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_c3';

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

test.describe('Phase C3 Stage Tests, Sandbox Isolation, Revision Loop & Unlock E2E', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('C3-E2E: Sandbox Isolation + Infinite Loop Kill -> Fail Stage 1 -> Gated Revision + Log -> Unique Retest Pass -> Stage 2 Unlock + 390px Mobile', async ({
    page,
  }) => {
    test.setTimeout(120000);

    const pageErrors = [];
    const consoleErrors = [];
    let capturing = false;
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (capturing && msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Fresh registration
    const email = `c3_e2e_${Date.now()}@roomzero.test`;
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('C3 Trainee');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/register'), { timeout: 15000 });

    capturing = true;
    await page.goto('/cs');
    await expect(page.getByTestId('cs-onboarding-card')).toBeVisible({ timeout: 25000 });
    await page.getByTestId('cs-onboarding-card').getByRole('button', { name: /Skip/i }).click();

    // 2. Complete all 3 Stage 1 topics on Roadmap -> Ready for Test
    await page.getByTestId('cs-nav-roadmap').click();
    await expect(page.getByTestId('cs-roadmap-view')).toBeVisible();
    for (const tid of ['l0:t:0', 'l0:t:1', 'l0:t:4']) {
      await expect(page.getByTestId(`roadmap-toggle-${tid}`)).toBeVisible({ timeout: 10000 });
      await page.getByTestId(`roadmap-toggle-${tid}`).click();
    }
    await expect(page.getByTestId('stage-status-pill-s1_js_vars')).toContainText('Ready for Test', {
      timeout: 15000,
    });

    // 3. Open Stage 1 Test Modal
    await page.getByTestId('stage-take-test-s1_js_vars').click();
    const testModal = page.getByTestId('cs-stage-test-modal');
    await expect(testModal).toBeVisible({ timeout: 15000 });
    await expect(page.locator('[data-testid^="test-q-"]').first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c3_desktop_stage_test_modal.png') });

    // 4. Verify opaque <iframe sandbox="allow-scripts"> isolation via real browser probe
    const probeRes = await page.evaluate(async () => {
      return window.__csSandboxRunner.probeSandboxIsolation();
    });
    expect(probeRes.origin).toBe('null');
    expect(probeRes.cookieBlocked).toBe(true);
    expect(probeRes.localStorageBlocked).toBe(true);
    expect(probeRes.parentAccessBlocked).toBe(true);
    expect(probeRes.fetchDisabledInWorker).toBe(true);

    // 5. Verify 2000ms infinite loop termination on a live sandbox code question
    const firstCodeTextarea = page.locator('[data-testid^="test-code-"]').first();
    const firstCodeTestId = await firstCodeTextarea.getAttribute('data-testid');
    const timeoutQId = firstCodeTestId.replace('test-code-', '');
    await firstCodeTextarea.fill('while (true) {}');
    await page.getByTestId(`test-run-sandbox-${timeoutQId}`).click();
    await expect(page.getByTestId(`test-sandbox-output-${timeoutQId}`)).toContainText('Timed out', {
      timeout: 8000,
    });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c3_desktop_sandbox_timeout.png') });

    // 6. Verify 390x844 mobile layout inside Stage Test Modal (zero horizontal overflow)
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileTestOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(mobileTestOverflow, 'Mobile 390px Stage Test Modal has horizontal overflow').toBeTruthy();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c3_mobile_390_stage_test.png') });
    await page.setViewportSize({ width: 1280, height: 860 });

    // Record Attempt #1 question prompts to prove zero repetition in Attempt #2
    const att1Prompts = await page
      .locator('[data-testid^="test-q-"] p')
      .allInnerTexts();
    expect(att1Prompts.length).toBe(5);

    // 7. Submit failing Attempt #1 -> Revision Needed + FailedTestLog + RevisionTasks
    await page.getByTestId('stage-test-submit-btn').click();
    await expect(page.getByTestId('stage-test-result')).toContainText('Revision Needed', {
      timeout: 20000,
    });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c3_desktop_test_failed_revision.png') });
    await page.getByTestId('stage-test-goto-revisions-btn').click();
    await expect(testModal).toHaveCount(0);

    // Verify locked retest + Past Failed Test Log on Roadmap
    await expect(page.getByTestId('stage-status-pill-s1_js_vars')).toContainText('Revision Needed', {
      timeout: 10000,
    });
    await expect(page.getByTestId('stage-retest-locked-s1_js_vars')).toBeVisible();
    await page.getByTestId('failed-test-log-toggle-s1_js_vars').click();
    await expect(page.getByTestId('failed-test-log-list-s1_js_vars')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c3_desktop_roadmap_revisions.png') });

    // Mobile 390x844 Revision Panel overflow check
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileRevisionsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(mobileRevisionsOverflow, 'Mobile 390px Roadmap Revisions view has horizontal overflow').toBeTruthy();
    await page.setViewportSize({ width: 1280, height: 860 });

    // Complete every pending revision task cleanly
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

    // 8. Retest button unlocks -> Open Attempt #2 & assert zero repeated prompts -> Answer & Pass -> Stage 2 unlocked!
    await expect(page.getByTestId('stage-retest-btn-s1_js_vars')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('stage-retest-btn-s1_js_vars').click();
    await expect(testModal).toBeVisible({ timeout: 15000 });
    await expect(testModal).toContainText('Attempt #2', { timeout: 15000 });

    const att2Prompts = await page
      .locator('[data-testid^="test-q-"] p')
      .allInnerTexts();
    expect(att2Prompts.length).toBe(5);
    const att1Set = new Set(att1Prompts.map((s) => s.trim().toLowerCase()));
    for (const p2 of att2Prompts) {
      expect(att1Set.has(p2.trim().toLowerCase())).toBe(false);
    }

    // Solve all 5 Attempt #2 questions cleanly in the real UI
    const qBoxes = await page.locator('[data-testid^="test-q-"]').all();
    for (const qBox of qBoxes) {
      const tid = (await qBox.getAttribute('data-testid')).replace('test-q-', '');
      const promptText = await qBox.locator('p').first().innerText();

      if ((await qBox.locator(`[data-testid^="test-mcq-${tid}-"]`).count()) > 0) {
        const choiceTexts = await qBox.locator(`[data-testid^="test-mcq-${tid}-"]`).allInnerTexts();
        const rightChoice = pickCorrectMcqIndex(promptText, choiceTexts);
        await page.getByTestId(`test-mcq-${tid}-${rightChoice}`).click();
      } else if ((await qBox.locator(`[data-testid="test-predict-${tid}"]`).count()) > 0) {
        const codeSnippet = await qBox.locator('pre').first().innerText();
        const expectedOut = solvePredictSnippet(codeSnippet);
        await page.getByTestId(`test-predict-${tid}`).fill(expectedOut);
      } else if ((await qBox.locator(`[data-testid="test-code-${tid}"]`).count()) > 0) {
        const starter = await page.getByTestId(`test-code-${tid}`).inputValue();
        const fixedCode = buildWorkingCodeForPrompt(promptText, starter);
        await page.getByTestId(`test-code-${tid}`).fill(fixedCode);
        await page.getByTestId(`test-run-sandbox-${tid}`).click();
        await expect(page.getByTestId(`test-sandbox-output-${tid}`)).toContainText('2/2', {
          timeout: 10000,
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
    await expect(page.getByTestId('stage-test-result')).toContainText('Operators & Strict Equality');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c3_desktop_retest_passed_unlock.png') });

    await page.getByTestId('stage-test-done-btn').click();
    await expect(testModal).toHaveCount(0);
    await expect(page.getByTestId('stage-status-pill-s1_js_vars')).toContainText('Passed', {
      timeout: 20000,
    });
    await expect(page.getByTestId('stage-status-pill-s2_js_ops')).toContainText('Active Stage', {
      timeout: 10000,
    });

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join('; ')}`).toEqual([]);
    expect(
      consoleErrors.filter((e) => !e.includes('favicon')),
      `Console errors: ${consoleErrors.join('; ')}`
    ).toEqual([]);
  });
});
