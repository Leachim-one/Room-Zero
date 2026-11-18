import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://localhost:5174';
const SHOT_DIR = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_mentor_p7';

test.describe('CS Track Mentor Phase 7 E2E (Wealth Ladder, Founder Library + 25% Cap, Munger Models & Live Wiring)', () => {
  test('Full Phase 7 workflow on clean registered user with zero console/page errors', async ({ page }) => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    test.setTimeout(150000);

    const ts = Date.now();
    const email = `tg16_csp7_${ts}@roomzero.io`;

    // 1. Register fresh trainee
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('Kiyotaka').fill('Kiyotaka P7');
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

    // 2. Open CS Track & navigate to Ladder, Books & Models
    await page.goto(`${BASE_URL}/cs`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'Ladder, Books & Models' })).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: 'Ladder, Books & Models' }).click();

    // 3. Wealth Ladder (3.17): Inspect Missing Steps -> Celebrate Rung 1 -> Check Command Dashboard Live Update
    await expect(page.getByTestId('wealth-ladder-summary')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('celebrate-proof-input').fill('Delivered SME Paystack webhook integration for ₦75,000');
    await page.getByTestId('celebrate-rung-btn').click();
    await expect(page.getByTestId('rung-celebration-entry').first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('cs-command-dashboard')).toContainText(/Rung 1: First Online Naira Earned/i);

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp7_wealth_ladder.png'),
      fullPage: true,
    });

    // 4. Founder Library + 25% Cap (3.18): Start Atomic Habits -> Log 10m Read + Quiz + Applied Chapter Action
    await page.getByTestId('wlm-subtab-library').click();
    await expect(page.getByTestId('reading-cap-banner')).toContainText(/25% Distraction Guardrail/i);
    await expect(page.getByTestId('library-book-zero_to_one')).toContainText(/Rung 3\+/i);

    await page.getByTestId('library-book-atomic_habits').click();
    await page.getByTestId('start-reading-book-btn').click();
    await expect(page.getByTestId('start-reading-book-btn')).toContainText(/Currently Reading/i, { timeout: 10000 });

    await page.getByTestId('book-minutes-input').fill('10');
    await page.getByTestId('book-note-input').fill('Cue-craving-response-reward loop makes good code habits automatic');
    await page.getByTestId('book-quiz-input').fill('Never miss twice means missing once by accident never becomes a two-day slump.');
    await page.getByTestId('book-apply-input').fill('Put mobile phone across room before starting 60m Learn timer.');
    await page.getByTestId('log-book-progress-btn').click();
    await expect(page.getByTestId('reading-cap-banner')).toContainText(/10m Read/i, { timeout: 15000 });

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp7_founder_library.png'),
      fullPage: true,
    });

    // 5. Munger Mental Models & Decision Journal Retrospective (3.19)
    await page.getByTestId('wlm-subtab-munger').click();
    await expect(page.getByTestId('weekly-mental-model-card')).toContainText(/Inversion/i);
    await page
      .getByTestId('mental-model-decision-input')
      .fill('Avoid stack hopping into Rust/Go until closing 2 paid MERN+Paystack client projects.');
    await page.getByTestId('apply-mental-model-btn').click();
    await expect(page.getByTestId('munger-journal-row').first()).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: 'Review Outcome' }).first().click();
    await page.getByPlaceholder('What actually happened in reality?').fill('Saved 2 weeks of distraction and delivered client build.');
    await page.getByRole('button', { name: 'Save Review' }).click();
    await expect(page.getByText(/Reviewed: 4\/5/i).first()).toBeVisible({ timeout: 15000 });

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp7_munger_journal.png'),
      fullPage: true,
    });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
