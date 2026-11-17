import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://localhost:5174';
const SHOT_DIR = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_mentor_p2';

test.describe('CS Track Mentor Phase 2 E2E (Direction & 3 Horizons, Non-Destructive Audit, Opportunity Gatekeeper)', () => {
  test('Full Phase 2 workflow on clean registered user with zero console/page errors', async ({ page }) => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    test.setTimeout(180000);

    const ts = Date.now();
    const email = `tg16_csp2_${ts}@roomzero.io`;

    // 1. Register fresh trainee
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('Kiyotaka').fill('Kiyotaka P2');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('StrongPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL(`${BASE_URL}/`, { timeout: 20000 });

    // Attach listeners cleanly after auth redirect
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

    // 2. Open CS Track & confirm MERN Core default remains intact
    await page.goto(`${BASE_URL}/cs`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'MERN Core' })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Direction & Audit' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gatekeeper' })).toBeVisible();

    // 3. Direction Finder + Three Horizons + Quarterly Review
    await page.getByRole('button', { name: 'Direction & Audit' }).click();
    await expect(page.getByTestId('generate-direction-btn')).toBeVisible();
    await page.getByTestId('generate-direction-btn').click();

    await expect(page.getByTestId('direction-plan-view')).toBeVisible({ timeout: 60000 });
    await expect(page.getByTestId('ai-agents-answer-card')).toBeVisible();
    await expect(page.getByTestId('horizon1Earn')).toBeVisible();
    await expect(page.getByTestId('horizon2Own')).toBeVisible();
    await expect(page.getByTestId('horizon3Scale')).toBeVisible();

    await page.getByTestId('confirm-direction-btn').click();
    await expect(page.getByText(/Confirmed Active/i)).toBeVisible({ timeout: 15000 });

    await page.getByTestId('run-quarterly-review-btn').click();
    await expect(page.getByTestId('quarterly-review-card').first()).toBeVisible({ timeout: 45000 });

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp2_direction_horizons.png'),
      fullPage: true,
    });

    // 4. Non-Destructive Curriculum Audit & Explicit Accept / Reject
    await page.getByTestId('dir-subtab-audit').click();
    await expect(page.getByTestId('run-curriculum-audit-btn')).toBeVisible();
    await page.getByTestId('run-curriculum-audit-btn').click();

    await expect(page.getByTestId('curriculum-audit-summary')).toBeVisible({ timeout: 60000 });
    const pendingSuggestions = page.getByTestId('curriculum-suggestion-pending');
    await expect(pendingSuggestions.first()).toBeVisible({ timeout: 10000 });
    const pendingCount = await pendingSuggestions.count();
    expect(pendingCount).toBeGreaterThanOrEqual(2);

    // Explicitly accept the first suggestion & reject the second
    await page.locator('[data-testid^="accept-suggestion-"]').first().click();
    await expect(page.getByTestId('curriculum-suggestion-accepted').first()).toBeVisible({ timeout: 15000 });

    await page.locator('[data-testid^="reject-suggestion-"]').first().click();
    await expect(page.getByTestId('curriculum-suggestion-rejected').first()).toBeVisible({ timeout: 15000 });

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp2_curriculum_audit.png'),
      fullPage: true,
    });

    // Verify existing MERN Core curriculum renders cleanly after per-user override applied
    await page.getByRole('button', { name: 'MERN Core' }).click();
    await expect(page.getByText(/The Reset|Fundamentals|Phase/i).first()).toBeVisible({ timeout: 10000 });

    // 5. Opportunity Gatekeeper (Auto-Drop Scam -> Repeat-Drop Reminder -> Normal Evaluation -> Decision Journal)
    await page.getByRole('button', { name: 'Gatekeeper' }).click();
    await expect(page.getByTestId('cs-gatekeeper-panel')).toBeVisible();

    // 5a. First Ponzi submission -> Auto-DROPPED
    await page.getByTestId('gatekeeper-title-input').fill('Guaranteed 20% daily crypto ROI VIP Ponzi');
    await page.getByTestId('gatekeeper-income-input').fill('$1,000/day guaranteed');
    await page.getByTestId('gatekeeper-desc-input').fill('Double your money overnight with zero effort');
    await page.getByTestId('evaluate-opportunity-btn').click();

    await expect(page.getByTestId('latest-opportunity-verdict')).toBeVisible({ timeout: 25000 });
    await expect(page.getByTestId('latest-verdict-badge')).toContainText(/dropped/i);

    // 5b. Repeat matching Ponzi idea -> triggers Previously Dropped Reminder
    await page.getByTestId('gatekeeper-title-input').fill('Guaranteed 20% daily crypto ROI VIP Ponzi v2');
    await page.getByTestId('gatekeeper-income-input').fill('$900/day');
    await page.getByTestId('gatekeeper-desc-input').fill('Guaranteed daily return group');
    await page.getByTestId('evaluate-opportunity-btn').click();

    await expect(page.getByTestId('latest-opportunity-verdict')).toContainText(/Guaranteed 20% daily crypto ROI VIP Ponzi v2/i, { timeout: 25000 });
    await expect(page.getByTestId('prior-drop-reminder')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('latest-verdict-badge')).toContainText(/dropped/i);

    // 5c. Shiny-object / distraction pitch -> gets Standby or Dropped verdict & logs Decision Journal
    await page.getByTestId('gatekeeper-title-input').fill('Learn Rust now instead of finishing MERN');
    await page.getByTestId('gatekeeper-income-input').fill('Future maybe');
    await page.getByTestId('gatekeeper-desc-input').fill('Switch stacks immediately before deploying any full-stack product');
    await page.getByTestId('evaluate-opportunity-btn').click();

    await expect(page.getByTestId('latest-opportunity-verdict')).toContainText(/Learn Rust now instead of finishing MERN/i, { timeout: 45000 });
    await expect(page.getByTestId('evaluate-opportunity-btn')).toBeEnabled({ timeout: 20000 });
    await expect(page.getByTestId('gatekeeper-col-dropped')).toContainText(/Ponzi/i);
    expect(await page.getByTestId('decision-journal-entry').count()).toBeGreaterThanOrEqual(4);

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp2_gatekeeper.png'),
      fullPage: true,
    });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
