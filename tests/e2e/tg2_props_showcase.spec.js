import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg2_props'
);

test.describe('TG2: Prop Library 1:1 Studio Scale Showcase', () => {
  test('Renders all 11 canonical props beside 175 cm shared character without errors', async ({ page }) => {
    test.setTimeout(60000);
    if (!fs.existsSync(ARTIFACT_DIR)) {
      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    }

    const consoleErrors = [];
    const ts = Date.now();
    const userEmail = `tg2_props_${ts}@roomzero.io`;

    await page.goto('http://localhost:5174/register');
    await page.waitForSelector('input[type="text"]');
    await page.locator('input[type="text"]').first().fill(`TG2 Props ${ts}`);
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

    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.goto('http://localhost:5174/dev/animation-qa');
    await page.waitForSelector('[data-testid="qa-filter-props"]', { timeout: 25000 });
    await page.locator('[data-testid="qa-filter-props"]').click();

    const showcase = page.locator('[data-testid="qa-prop-showcase"]');
    await expect(showcase).toBeVisible({ timeout: 10000 });
    await expect(showcase.locator('[data-prop-showcase-card]')).toHaveCount(11);

    await showcase.screenshot({
      path: path.join(ARTIFACT_DIR, 'tg2_prop_library_showcase.png'),
    });

    expect(consoleErrors).toEqual([]);
  });
});
