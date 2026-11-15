import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('TG7: Nigerian OSM Pedestrian Routing & Polyline Scrubbing', () => {
  test('Generates Cardio loop route, renders distance scrub slider, updates tooltip, and fits mobile 390px', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const consoleErrors = [];
    const timestamp = Date.now();
    const testUser = {
      name: `TG7 Verify ${timestamp}`,
      email: `tg7_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const artifactDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg7'
    );
    if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });

    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('cardio_safety_dismissed', 'true');
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    await page.locator('[data-testid="cardio-simulate-btn"]').click();
    await expect(page.locator('[data-testid="simulated-badge"]')).toBeVisible();

    const generateBtn = page.locator('[data-testid="cardio-generate-route-btn"]');
    await expect(generateBtn).toBeEnabled();
    await generateBtn.click();

    await page.waitForSelector('[data-testid="route-active-badge"]', { timeout: 25000 });
    await expect(page.locator('[data-testid="route-total-distance"]')).toContainText('km');

    const scrubBar = page.locator('[data-testid="cardio-route-scrub-bar"]');
    await expect(scrubBar).toBeVisible({ timeout: 10000 });

    const slider = scrubBar.locator('input[type="range"]');
    const maxVal = await slider.getAttribute('max');
    const midMeters = String(Math.round(Number(maxVal || 3000) / 2));
    await slider.fill(midMeters);
    await slider.dispatchEvent('input');
    await expect(scrubBar).toContainText('Est.');
    await expect(scrubBar).toContainText('km');

    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(artifactDir, 'tg7_cardio_scrub_desktop.png') });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    await scrubBar.scrollIntoViewIfNeeded();
    await expect(scrubBar).toBeVisible();
    await page.screenshot({ path: path.join(artifactDir, 'tg7_cardio_scrub_mobile_390px.png') });

    expect(consoleErrors).toEqual([]);
  });
});
