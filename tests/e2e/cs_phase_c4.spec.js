import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const SCREENSHOT_DIR =
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_c4';

test.describe('Phase C4 Beginner Lessons, Sandbox Verification & Project Mastery Gates E2E', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('C4-E2E: 10-Part Plain-Language Lesson + Depth Switch + Live Sandbox Verify + Recap Quiz (65% Cap) + Project Gates & 390px Mobile', async ({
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
    const email = `c4_e2e_${Date.now()}@roomzero.test`;
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('C4 Beginner');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/register'), { timeout: 15000 });

    capturing = true;
    await page.goto('/cs');
    await expect(page.getByTestId('cs-onboarding-card')).toBeVisible({ timeout: 25000 });
    await page.getByTestId('cs-onboarding-card').getByRole('button', { name: /Skip/i }).click();

    // 2. Navigate to Roadmap and open Stage 1 Topic 1 Lesson (`l0:t:0`)
    await page.getByTestId('cs-nav-roadmap').click();
    await expect(page.getByTestId('cs-roadmap-view')).toBeVisible({ timeout: 15000 });

    const topicRow = page.getByTestId('roadmap-topic-l0:t:0');
    await expect(topicRow).toBeVisible({ timeout: 15000 });
    await topicRow.getByRole('button', { name: /Explain Simply/i }).click();

    // 3. Assert 10-part Lesson Reader loads Standard depth cleanly with zero raw markdown symbols
    const reader = page.getByTestId('cs-lesson-reader');
    await expect(reader).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('lesson-word-count')).toContainText(/\d+\s+words/, { timeout: 15000 });

    const stdWordsText = await page.getByTestId('lesson-word-count').innerText();
    const stdWordsNum = Number.parseInt(stdWordsText, 10);
    expect(stdWordsNum).toBeGreaterThanOrEqual(700);
    expect(stdWordsNum).toBeLessThanOrEqual(1200);

    const stdFkText = await page.getByTestId('lesson-fk-grade').innerText();
    const stdFkNum = Number.parseFloat(stdFkText.replace(/[^0-9.]/g, ''));
    expect(stdFkNum).toBeLessThanOrEqual(8.0);

    const readerPlainText = await reader.innerText();
    expect(readerPlainText.includes('```')).toBe(false);
    expect(readerPlainText.includes('###')).toBe(false);
    expect(readerPlainText).toMatch(/1\. What It Is/i);
    expect(readerPlainText).toMatch(/8\. 3-Question Recap Check/i);
    expect(readerPlainText).toMatch(/9\. Plain-English Mini Glossary/i);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c4_desktop_lesson_standard.png') });

    // 4. Switch to Simpler depth -> FK grade <= 6.5 and smaller word count
    await page.getByTestId('lesson-depth-simpler').click();
    await expect(page.getByTestId('lesson-word-count')).toContainText(/\d+\s+words/, { timeout: 15000 });
    await expect
      .poll(async () => {
        const txt = await page.getByTestId('lesson-word-count').innerText();
        return Number.parseInt(txt, 10);
      })
      .toBeLessThanOrEqual(750);

    const simplerFkText = await page.getByTestId('lesson-fk-grade').innerText();
    const simplerFkNum = Number.parseFloat(simplerFkText.replace(/[^0-9.]/g, ''));
    expect(simplerFkNum).toBeLessThanOrEqual(6.5);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c4_desktop_lesson_simpler.png') });

    // 5. Switch back to Standard -> run Example 0 in real opaque iframe + Web Worker Sandbox
    await page.getByTestId('lesson-depth-standard').click();
    await expect
      .poll(async () => {
        const txt = await page.getByTestId('lesson-word-count').innerText();
        return Number.parseInt(txt, 10);
      })
      .toBeGreaterThanOrEqual(700);

    await page.getByTestId('lesson-verify-example-0').click();
    await expect(page.getByTestId('lesson-example-output-0')).toContainText('Fare: 500 Left: 2', {
      timeout: 12000,
    });
    await expect(page.getByTestId('lesson-example-verified-0')).toContainText('Verified');

    // 6. Answer all 3 Recap Check quiz questions correctly -> js_variables reaches 65% (cap)
    const quizSection = page.getByTestId('lesson-recap-quiz');
    await quizSection.scrollIntoViewIfNeeded();
    await page.getByTestId('lesson-quiz-q-0-opt-2').click();
    await page.getByTestId('lesson-quiz-q-1-opt-0').click();
    await page.getByTestId('lesson-quiz-q-2-opt-1').click();
    await page.getByTestId('lesson-quiz-submit').click();

    const quizResult = page.getByTestId('lesson-quiz-result');
    await expect(quizResult).toBeVisible({ timeout: 12000 });
    await expect(quizResult).toContainText('Score: 100% (3/3)');
    await expect(quizResult).toContainText('js_variables: 65%');
    await quizResult.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c4_desktop_lesson_verified_quiz.png') });

    // 7. Verify 390x844 mobile layout inside Lesson Reader (zero horizontal overflow)
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOk = await page.evaluate(() => {
      const docOk = document.documentElement.scrollWidth <= window.innerWidth + 2;
      const drawerEl = document.querySelector('[data-testid="cs-lesson-reader"]');
      const drawerOk = !drawerEl || drawerEl.scrollWidth <= drawerEl.clientWidth + 2;
      return docOk && drawerOk;
    });
    expect(mobileOk, 'Mobile 390px Lesson Reader has horizontal overflow').toBeTruthy();
    await page.getByTestId('cs-lesson-reader').evaluate((el) => {
      el.scrollTop = 0;
    });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c4_mobile_390_lesson_reader.png') });
    await page.setViewportSize({ width: 1280, height: 860 });

    // 8. Close drawer -> Open Build tab -> confirm project gates show 65%/70% & l0:p:0 still locked
    await page.getByLabel('Close lesson reader').click();
    await page.getByTestId('cs-nav-build').click();
    await expect(page.getByTestId('cs-build-view')).toBeVisible({ timeout: 15000 });

    const calcCard = page.getByTestId('build-project-l0:p:0');
    await expect(calcCard).toBeVisible({ timeout: 15000 });
    await expect(calcCard).toHaveAttribute('data-locked', 'true');
    await expect(page.getByTestId('project-concept-l0:p:0-js_variables')).toContainText('65%/70%', {
      timeout: 15000,
    });

    await calcCard.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c4_desktop_build_project_gates.png') });

    // 9. Run interactive "Check a Project Idea" form with "build a calculator" -> honest locked refusal + safe step
    await page.getByTestId('build-gate-check-form').scrollIntoViewIfNeeded();
    await page.getByTestId('build-gate-check-input').fill('build a calculator');
    await page.getByTestId('build-gate-check-btn').click();

    const gateResBox = page.getByTestId('build-gate-result');
    await expect(gateResBox).toBeVisible({ timeout: 12000 });
    await expect(gateResBox).toContainText('Locked right now: Grade & Tip Calculator');
    await expect(gateResBox).toContainText('Safe next step:');
    await expect(gateResBox).toContainText('JavaScript Basics I');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c4_desktop_build_gate_refusal.png') });

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
  });
});
