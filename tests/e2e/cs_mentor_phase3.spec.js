import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://localhost:5174';
const SHOT_DIR = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_mentor_p3';

test.describe('CS Track Mentor Phase 3 E2E (Time Manager, Session Timer & Alarm, Early-Exit & Earned Feedback)', () => {
  test('Full Phase 3 workflow on clean registered user with zero console/page errors', async ({ page }) => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    test.setTimeout(150000);

    const ts = Date.now();
    const email = `tg16_csp3_${ts}@roomzero.io`;

    // 1. Register fresh trainee
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('Kiyotaka').fill('Kiyotaka P3');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('StrongPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL(`${BASE_URL}/`, { timeout: 20000 });

    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    // 2. Navigate to /cs and verify core preserved + Focus & Coach tab available
    await page.goto(`${BASE_URL}/cs`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'MERN Core' })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Focus & Coach' })).toBeVisible();

    // 3. Open Focus & Coach tab
    await page.getByRole('button', { name: 'Focus & Coach' }).click();
    await expect(page.getByTestId('cs-time-coach-panel')).toBeVisible();
    await expect(page.getByTestId('learn-minutes-input')).toHaveValue('60');
    await expect(page.getByTestId('build-minutes-input')).toHaveValue('120');

    // Test alarm chime trigger safely
    await page.getByTestId('test-alarm-btn').click();

    // Plan day using 3h Standard (1h Learn -> 2h Build) quick-tap preset
    await page.getByTestId('preset-hours-3').click();
    await expect(page.getByTestId('planned-block-item').first()).toBeVisible({ timeout: 15000 });
    expect(await page.getByTestId('planned-block-item').count()).toBeGreaterThanOrEqual(2);

    // Trigger Re-Plan Proposal ("Ask Before Assuming") -> Confirm
    await page.getByRole('button', { name: /Re-Plan/i }).click();
    await expect(page.getByTestId('coach-replan-proposal')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('confirm-replan-btn').click();
    await expect(page.getByTestId('coach-replan-proposal')).toBeHidden({ timeout: 15000 });
    await expect(page.getByTestId('coach-block-nudge')).toHaveCount(0);

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp3_planner_and_timer.png'),
      fullPage: true,
    });

    // 4. Start Learn timer -> verify live Mini-Bar persists when switching back to MERN Core
    await page.getByTestId('start-learn-timer-btn').click();
    await expect(page.getByTestId('pause-timer-btn')).toBeVisible();

    await page.getByRole('button', { name: 'MERN Core' }).click();
    await expect(page.getByTestId('active-timer-minibar')).toBeVisible();
    await page.getByRole('button', { name: 'Open Timer' }).click();
    await expect(page.getByTestId('cs-time-coach-panel')).toBeVisible();

    // 5. Complete Learn block -> fill Wrap-Up -> verify Earned Feedback & Learn-to-Build Auto-Transition Card
    await page.getByTestId('complete-timer-btn').click();
    await expect(page.getByTestId('timer-wrapup-modal')).toBeVisible();
    await page.getByTestId('wrapup-what-learned-input').fill('Mastered const/let block scope and reference vs primitive types');
    await page.getByTestId('submit-wrapup-btn').click();

    await expect(page.getByTestId('learn-to-build-transition')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('coach-feedback-card')).toContainText(/Learn Block Complete/i);
    await expect(page.getByTestId('coach-feedback-card')).toContainText(/var vs let vs const/i);

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp3_learn_to_build_transition.png'),
      fullPage: true,
    });

    // 6. Auto-transition into paired Build Block -> then test Compassionate Early-Exit Coach
    await page.getByTestId('start-linked-build-btn').click();
    await expect(page.getByTestId('leave-early-timer-btn')).toBeVisible();
    await page.getByTestId('leave-early-timer-btn').click();

    await expect(page.getByTestId('early-exit-modal')).toBeVisible();
    await page.getByTestId('early-reason-stuck').click();
    await page.getByTestId('early-exit-note-input').fill('Need clarification on decimal rounding edge cases');
    await page.getByTestId('submit-early-exit-btn').click();

    await expect(page.getByTestId('early-exit-modal')).toBeHidden({ timeout: 15000 });
    await expect(page.getByTestId('coach-feedback-card')).toContainText(/no guilt/i);
    await expect(page.getByTestId('coach-patterns-card')).toContainText(/50% Completion/i);
    await expect(page.getByTestId('coach-floating-feedback')).toHaveCount(0);

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp3_early_exit_feedback.png'),
      fullPage: true,
    });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
