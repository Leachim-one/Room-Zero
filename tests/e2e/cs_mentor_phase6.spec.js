import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://localhost:5174';
const SHOT_DIR = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_mentor_p6';

test.describe('CS Track Mentor Phase 6 E2E (Mindset & Menace Mode, Focused Paths, Command Dashboard)', () => {
  test('Full Phase 6 workflow on clean registered user with zero console/page errors', async ({ page }) => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    test.setTimeout(150000);

    const ts = Date.now();
    const email = `tg16_csp6_${ts}@roomzero.io`;

    // 1. Register fresh trainee
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('Kiyotaka').fill('Kiyotaka P6');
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

    // 2. Open CS Track & inspect expandable 3.16 Command Strip on MERN Core
    await page.goto(`${BASE_URL}/cs`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'MERN Core' })).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('cs-command-dashboard')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('command-dashboard-toggle').click();
    await expect(page.getByTestId('command-dashboard-expanded')).toBeVisible();

    // 3. Open Command & Mindset tab -> toggle Hype mode -> verify Menace Score & Sparkline
    await page.getByRole('button', { name: 'Command & Mindset' }).click();
    await expect(page.getByTestId('menace-score-card')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('mindset-briefing-card')).toBeVisible();

    await page.getByTestId('toggle-hype-mode-btn').click();
    await expect(page.getByTestId('toggle-hype-mode-btn')).toContainText(/Tough-Love Hype: ON/i, { timeout: 25000 });

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp6_command_menace.png'),
      fullPage: true,
    });

    // 4. Entrepreneurship Incubator (3.15)
    await page.getByTestId('mp-subtab-entrepreneur').click();
    await page
      .getByTestId('idea-dump-textarea')
      .fill('1. Paystack SME Invoice & Webhook Receipt SaaS\n2. Developer Interview Drill Platform');
    await page.getByTestId('incubate-ideas-btn').click();
    await expect(page.getByTestId('entrepreneur-top-pick')).toBeVisible({ timeout: 35000 });

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp6_entrepreneur_incubator.png'),
      fullPage: true,
    });

    // 5. Investing (Stocks — Educational Only), Cloud & AI Paths
    await page.getByTestId('mp-subtab-learning_paths').click();
    await expect(page.getByTestId('focused-track-disclaimer')).toContainText(/NOT FINANCIAL ADVICE/i);
    await page.getByTestId('focused-lesson-inv_1').click();

    await page.getByTestId('focused-track-btn-cloud_zero_to_one').click();
    await expect(page.getByTestId('focused-track-view')).toContainText(/Cloud Infrastructure Zero-to-One/i);

    await page.getByTestId('focused-track-btn-ai_zero_to_one').click();
    await expect(page.getByTestId('focused-track-view')).toContainText(/Applied AI Engineering/i);
    await page.getByTestId('focused-lesson-ai_1').click();

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp6_focused_paths.png'),
      fullPage: true,
    });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
