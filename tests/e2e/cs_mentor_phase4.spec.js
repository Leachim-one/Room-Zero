import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://localhost:5174';
const SHOT_DIR = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_mentor_p4';

// 1x1 PNG buffer for real multipart upload testing
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

test.describe('CS Track Mentor Phase 4 E2E (Breakdown Engine, Rich Projects, Honest Build Verifier, Quests)', () => {
  test('Full Phase 4 workflow on clean registered user with zero console/page errors', async ({ page }) => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    test.setTimeout(180000);

    const ts = Date.now();
    const email = `tg16_csp4_${ts}@roomzero.io`;

    // 1. Register fresh trainee
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('Kiyotaka').fill('Kiyotaka P4');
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

    // 2. Open /cs and trigger Topic Breakdown Drawer directly from MERN Core topic row
    await page.goto(`${BASE_URL}/cs`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'MERN Core' })).toBeVisible({ timeout: 15000 });
    const explainBtn = page.locator('[data-testid^="explain-topic-"]').first();
    await expect(explainBtn).toBeVisible({ timeout: 10000 });
    await explainBtn.click();

    const drawer = page.getByTestId('cs-topic-breakdown-drawer');
    await expect(drawer).toBeVisible({ timeout: 20000 });
    await expect(drawer.getByTestId('breakdown-to-project-btn')).toBeVisible({ timeout: 45000 });
    await expect(drawer.getByText('When To Use', { exact: true })).toBeVisible();
    await expect(drawer.getByText('When NOT To Use', { exact: true })).toBeVisible();

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp4_topic_breakdown.png'),
      fullPage: true,
    });

    // 3. Jump from Breakdown Drawer -> Detailed Project Generator (3.8)
    await page.getByTestId('breakdown-to-project-btn').click();
    await expect(page.getByTestId('cs-builds-quests-panel')).toBeVisible();
    await expect(page.getByTestId('project-topic-input')).not.toHaveValue('');

    await page.getByTestId('generate-project-btn').click();
    await expect(page.getByTestId('rich-project-detail')).toBeVisible({ timeout: 45000 });
    await page.getByTestId('project-status-select').selectOption('in_progress');
    await expect(page.getByTestId('rich-project-detail')).toContainText(/Acceptance Criteria/i);

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp4_rich_project.png'),
      fullPage: true,
    });

    // 4. Open Build Verifier (3.9) -> submit inaccessible/404 repo + real uploaded PNG -> assert honest verdict + limitations
    await page.getByTestId('bq-subtab-verify').click();
    await page.getByTestId('verify-title-input').fill('Scope Validator Verification Test');
    await page.getByTestId('verify-github-input').fill('https://github.com/roomzero-nonexistent-org-99/private-repo-404');
    await page.getByTestId('verify-notes-input').fill('Testing transparent build verifier behavior');

    const tmpPng = path.join(SHOT_DIR, 'tmp_ui_shot.png');
    fs.writeFileSync(tmpPng, Buffer.from(TINY_PNG_BASE64, 'base64'));
    await page.getByTestId('verify-screenshots-input').setInputFiles(tmpPng);

    await page.getByTestId('verify-build-btn').click();
    await expect(page.getByTestId('build-review-card').first()).toBeVisible({ timeout: 45000 });
    await expect(page.getByTestId('verify-build-btn')).toBeEnabled({ timeout: 15000 });
    await expect(page.getByTestId('build-review-status').first()).toContainText(/needs work/i);
    await expect(page.getByTestId('build-review-limitations').first()).toBeVisible();

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp4_build_verifier.png'),
      fullPage: true,
    });

    try {
      fs.unlinkSync(tmpPng);
    } catch {
      // ignore
    }

    // 5. Open Daily & Weekly Quests (3.10) -> verify Portfolio/CV/Selling quests -> complete one
    await page.getByTestId('bq-subtab-quests').click();
    const activeQuests = page.getByTestId('quest-card-active');
    await expect(activeQuests.first()).toBeVisible({ timeout: 15000 });
    expect(await activeQuests.count()).toBeGreaterThanOrEqual(5);

    await page.locator('[data-testid^="help-quest-"]').first().click();
    await page.locator('[data-testid^="complete-quest-"]').first().click();
    await expect(page.getByTestId('quest-card-completed').first()).toBeVisible({ timeout: 15000 });

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp4_quests.png'),
      fullPage: true,
    });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
