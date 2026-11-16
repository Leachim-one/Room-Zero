import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg6_reps'
);

test.describe('TG6: Workout Chamber Independent Target vs Actual Reps & Undo', () => {
  test('Logs 17 reps vs target without snapping back, supports steppers & undo, and persists after reload on 390px mobile', async ({ page }) => {
    test.setTimeout(90000);
    if (!fs.existsSync(ARTIFACT_DIR)) {
      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    }

    const consoleErrors = [];
    const ts = Date.now();
    const userEmail = `tg6_reps_${ts}@roomzero.io`;

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://localhost:5174/register');
    await page.waitForSelector('input[type="text"]');
    await page.locator('input[type="text"]').first().fill(`TG6 Reps ${ts}`);
    await page.locator('input[type="email"]').fill(userEmail);
    await page.locator('input[type="password"]').fill('Password123!');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL('http://localhost:5174/', { timeout: 25000 });

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await page.goto('http://localhost:5174/bodyweight');
    await page.waitForSelector('[data-testid="workout-chamber-tab-btn"]', { timeout: 25000 });
    await page.locator('[data-testid="workout-chamber-tab-btn"]').click();

    const volInput = page.locator('[data-testid="set-volume-input"]');
    await expect(volInput).toBeVisible({ timeout: 20000 });

    // Set 16 via fill, then +1 stepper -> 17 (verifies both input & stepper)
    await volInput.fill('16');
    await page.locator('[data-testid="chamber-reps-plus-btn"]').click();
    await expect(volInput).toHaveValue('17');

    // Test validation against invalid negative / float
    await volInput.fill('-2');
    await expect(page.locator('[data-testid="chamber-set-error"]')).toBeVisible();
    await volInput.fill('17');
    await expect(page.locator('[data-testid="chamber-set-error"]')).toHaveCount(0);

    // Log Set 1 -> pill must show Logged 17 (never snap back to target)
    await page.locator('[data-testid="log-set-btn"]').click();
    const set1Pill = page.locator('[data-testid="logged-set-pill-0"]');
    await expect(set1Pill).toContainText('Logged 17');

    // Capture mobile screenshot showing independent Target vs Logged 17 + stepper + undo
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'tg6_reps_logging_390px.png'),
    });

    // Test Undo Last Set restores input to 17 and marks Set 1 Pending
    await page.locator('[data-testid="chamber-undo-set-btn"]').click();
    await expect(set1Pill).toContainText('Pending');
    await expect(volInput).toHaveValue('17');

    // Re-log Set 1 at 17 and commit session
    await page.locator('[data-testid="log-set-btn"]').click();
    await expect(set1Pill).toContainText('Logged 17');

    const submitPromise = page.waitForResponse(
      (res) => res.url().includes('/bodyweight/session/submit') && res.status() === 200,
      { timeout: 15000 }
    );
    await page.getByRole('button', { name: /Finish & Commit Workout/i }).click();
    await submitPromise;

    // Reload directly into PRs & Volume tab and verify persisted session set summary contains 17/
    await page.goto('http://localhost:5174/bodyweight/progress');
    const summaryEl = page.locator('[data-testid^="session-sets-summary-"]').first();
    await expect(summaryEl).toBeVisible({ timeout: 20000 });
    await expect(summaryEl).toContainText('17/');

    expect(consoleErrors).toEqual([]);
  });
});
