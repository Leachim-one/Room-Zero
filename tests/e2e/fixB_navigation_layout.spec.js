import { test, expect } from '@playwright/test';
import fs from 'fs';

test.describe('FIX-B: Body Forge Navigation and Page Layout', () => {
  let authCookie = null;

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage();
    const timestamp = Date.now();
    await page.goto('/register');
    await page.fill('input[type="text"]', `FixB User ${timestamp}`);
    await page.fill('input[type="email"]', `fixb_${timestamp}@example.com`);
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');
    await page.waitForURL('/');
    const cookies = await page.context().cookies();
    authCookie = cookies;
    await page.close();
  });

  test.beforeEach(async ({ context }) => {
    if (authCookie) {
      await context.addCookies(authCookie);
    }
  });

  test('1. Zero Horizontal Scroll Across All Viewports (scrollWidth <= clientWidth)', async ({ page }) => {
    await page.goto('/bodyweight');
    await page.waitForLoadState('networkidle');

    const viewports = [
      { name: '1920x1080', width: 1920, height: 1080 },
      { name: '1536x730', width: 1536, height: 730 },
      { name: '1366x657', width: 1366, height: 657 },
      { name: '1280x720', width: 1280, height: 720 },
      { name: '1024x768', width: 1024, height: 768 },
      { name: '768x1024', width: 768, height: 1024 },
      { name: '390x844', width: 390, height: 844 },
    ];

    fs.mkdirSync('scratch/screenshots/fixB', { recursive: true });

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(300);

      const metrics = await page.evaluate(() => {
        return {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        };
      });

      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
      await page.screenshot({ path: `scratch/screenshots/fixB/viewport_${vp.name}.png` });
    }
  });

  test('2. Deep Links (/bodyweight/fuel, /bodyweight/wellbeing, /bodyweight/workout) Direct Navigation', async ({ page }) => {
    // Deep Link: /bodyweight/fuel
    await page.goto('/bodyweight/fuel');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/\/bodyweight\/fuel/);
    await expect(page.locator('button[data-testid="subtab-grader"]')).toBeVisible();

    // Deep Link: /bodyweight/wellbeing
    await page.goto('/bodyweight/wellbeing');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/\/bodyweight\/wellbeing/);
    await expect(page.locator('div[data-testid="wellbeing-tab-container"]')).toBeVisible();

    // Deep Link: /bodyweight/workout
    await page.goto('/bodyweight/workout');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/\/bodyweight\/workout/);
    await expect(page.locator('text=Workout Chamber Ready')).toBeVisible();

    // Deep Link: /bodyweight/catalogue
    await page.goto('/bodyweight/catalogue');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/\/bodyweight\/catalogue/);
    await expect(page.locator('text=Calisthenic Motion Bank')).toBeVisible();
  });

  test('3. Tab Switching Updates URL, Renders Content, and Supports Back/Forward', async ({ page }) => {
    await page.goto('/bodyweight');
    await page.waitForLoadState('networkidle');

    // Click Fuel & Macros
    await page.locator('button[data-testid="nutrition-fuel-tab-btn"]').click();
    await expect(page).toHaveURL(/\/bodyweight\/fuel/);
    await expect(page.locator('button[data-testid="subtab-grader"]')).toBeVisible();

    // Click Wellbeing
    await page.locator('button[data-testid="wellbeing-tab-btn"]').click();
    await expect(page).toHaveURL(/\/bodyweight\/wellbeing/);
    await expect(page.locator('div[data-testid="wellbeing-tab-container"]')).toBeVisible();

    // Click PRs & Volume
    await page.locator('button[data-testid="prs-volume-tab-btn"]').click();
    await expect(page).toHaveURL(/\/bodyweight\/progress/);
    await expect(page.locator('text=Workouts Completed')).toBeVisible();

    // Test Back Navigation
    await page.goBack();
    await expect(page).toHaveURL(/\/bodyweight\/wellbeing/);

    // Test Forward Navigation
    await page.goForward();
    await expect(page).toHaveURL(/\/bodyweight\/progress/);
  });

  test('4. Global Header Check at 1024px and 1280px', async ({ page }) => {
    for (const width of [1024, 1280]) {
      await page.setViewportSize({ width, height: 768 });
      await page.goto('/bodyweight');
      await page.waitForLoadState('networkidle');

      const isHeaderClean = await page.evaluate(() => {
        const header = document.querySelector('header');
        if (!header) return true;
        const rect = header.getBoundingClientRect();
        return rect.right <= document.documentElement.clientWidth;
      });

      expect(isHeaderClean).toBe(true);
    }
  });
});
