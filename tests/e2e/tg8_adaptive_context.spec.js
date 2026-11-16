import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg8_adaptive'
);

test.describe('TG8: Adaptive Alternatives, Session Context Bar & Quiet Hours', () => {
  test('Configures Quiet Hours in Settings, toggles Quiet Mode, and executes constraint-aware swap on 390px mobile', async ({ page }) => {
    test.setTimeout(90000);
    if (!fs.existsSync(ARTIFACT_DIR)) {
      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    }

    const consoleErrors = [];
    const ts = Date.now();
    const userEmail = `tg8_adaptive_${ts}@roomzero.io`;

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://localhost:5174/register');
    await page.waitForSelector('input[type="text"]');
    await page.locator('input[type="text"]').first().fill(`TG8 Adaptive ${ts}`);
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

    // 1. Settings -> Body Forge Quiet Hours persistence
    await page.goto('http://localhost:5174/settings');
    const quietCard = page.locator('[data-testid="settings-quiet-hours-card"]');
    await expect(quietCard).toBeVisible({ timeout: 20000 });
    const startInput = page.locator('[data-testid="quiet-hours-start-input"]');
    await startInput.fill('21:30');
    await page.reload();
    await expect(page.locator('[data-testid="quiet-hours-start-input"]')).toHaveValue('21:30', { timeout: 15000 });

    // 2. Workout Chamber -> Session Context Bar + "Can't do this right now"
    await page.goto('http://localhost:5174/bodyweight');
    await page.waitForSelector('[data-testid="workout-chamber-tab-btn"]', { timeout: 25000 });
    await page.locator('[data-testid="workout-chamber-tab-btn"]').click();

    const ctxBar = page.locator('[data-testid="session-context-bar"]');
    await expect(ctxBar).toBeVisible({ timeout: 20000 });

    // Ensure Quiet Mode ON & Compact Space
    const quietBtn = page.locator('[data-testid="context-quiet-mode-toggle"]');
    const qText = await quietBtn.innerText();
    if (qText.includes('OFF')) {
      await quietBtn.click();
    }
    await expect(quietBtn).toContainText('ON');

    await page.locator('[data-testid="context-space-select"]').selectOption('compact');

    // Open "Can't do this right now" modal
    await page.locator('[data-testid="cant-do-right-now-btn"]').click();
    const modal = page.locator('[data-testid="adaptive-swap-modal"]');
    await expect(modal).toBeVisible({ timeout: 10000 });

    await page.locator('[data-testid="swap-reason-too_noisy"]').click();
    const firstAltWhy = page.locator('[data-testid^="adaptive-alt-why-"]').first();
    await expect(firstAltWhy).toBeVisible({ timeout: 5000 });

    // Capture mobile screenshot
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'tg8_adaptive_swap_390px.png'),
    });

    // Swap in the first alternative
    const firstSwapBtn = page.locator('[data-testid^="adaptive-select-"]').first();
    await firstSwapBtn.click();
    await expect(modal).toBeHidden();

    expect(consoleErrors).toEqual([]);
  });
});
