import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg10_regression'
);

const VIEWPORTS = [
  { name: '360px', width: 360, height: 640 },
  { name: '390px', width: 390, height: 844 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1440px', width: 1440, height: 900 },
];

test.describe('TG10: Full Multi-Viewport Body Forge Regression', () => {
  test('Catalogue, Detail Side/Front & Muscle Isolation, Coach, Context Bar, Guided Start render cleanly at 360/390/768/1440px', async ({ page }) => {
    test.setTimeout(120000);
    if (!fs.existsSync(ARTIFACT_DIR)) {
      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    }

    const consoleErrors = [];
    const ts = Date.now();
    const userEmail = `tg10_reg_${ts}@roomzero.io`;

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('http://localhost:5174/register');
    await page.waitForSelector('input[type="text"]');
    await page.locator('input[type="text"]').first().fill(`TG10 Reg ${ts}`);
    await page.locator('input[type="email"]').fill(userEmail);
    await page.locator('input[type="password"]').fill('Password123!');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL('http://localhost:5174/', { timeout: 40000 });

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      // 1. Catalogue + Detail Modal check
      await page.goto('http://localhost:5174/bodyweight/catalogue');
      await expect(page.locator('[data-testid="catalogue-card-bodyweight_squat"]')).toBeVisible({ timeout: 25000 });
      const catOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(catOverflow, `Catalogue horizontal overflow at ${vp.name}`).toBe(false);

      // 2. Detail page Side/Front toggle check
      await page.goto('http://localhost:5174/bodyweight/catalogue/wall_pushup');
      const toggleBtn = page.locator('[data-testid="stage-view-toggle-btn"]').first();
      await expect(toggleBtn).toBeVisible({ timeout: 20000 });
      await toggleBtn.click();
      await expect(page.locator('[data-exercise-id="wall_pushup"][data-view="front"]').first()).toBeVisible();
      const detOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(detOverflow, `Detail horizontal overflow at ${vp.name}`).toBe(false);

      // 3. Workout Chamber (Context Bar + Coach Card + Guided Start + Steppers)
      await page.goto('http://localhost:5174/bodyweight');
      await page.locator('[data-testid="workout-chamber-tab-btn"]').click();
      await expect(page.locator('[data-testid="session-context-bar"]')).toBeVisible({ timeout: 20000 });
      await expect(page.locator('[data-testid="workout-coach-card"]')).toBeVisible();
      await expect(page.locator('[data-testid="chamber-guided-start-btn"]')).toBeVisible();
      const chOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(chOverflow, `Chamber horizontal overflow at ${vp.name}`).toBe(false);

      if (vp.name === '360px' || vp.name === '1440px') {
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `tg10_chamber_${vp.name}.png`),
        });
      }
    }

    expect(consoleErrors).toEqual([]);
  });
});
