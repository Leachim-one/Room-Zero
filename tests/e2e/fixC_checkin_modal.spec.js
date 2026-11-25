import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('FIX-C: Daily Biometric & Wellbeing Check-In Modal Viewport Sizing & Accessibility', () => {
  let authCookie = null;

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage();
    const timestamp = Date.now();
    await page.goto('/register');
    await page.fill('input[type="text"]', `FixC Trainee ${timestamp}`);
    await page.fill('input[type="email"]', `fixc_${timestamp}@example.com`);
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');
    await page.waitForURL('/');
    authCookie = await page.context().cookies();
    await page.close();
  });

  test.beforeEach(async ({ context }) => {
    if (authCookie) {
      await context.addCookies(authCookie);
    }
  });

  const viewportsToTest = [
    { name: '1920x1080', width: 1920, height: 1080, dsf: 1 },
    { name: '1366x657', width: 1366, height: 657, dsf: 1 },
    { name: '1280x720_100', width: 1280, height: 720, dsf: 1 },
    { name: '1280x720_125', width: Math.round(1280 / 1.25), height: Math.round(720 / 1.25), dsf: 1.25 },
    { name: '1280x720_150', width: Math.round(1280 / 1.5), height: Math.round(720 / 1.5), dsf: 1.5 },
    { name: '1280x720_175', width: Math.round(1280 / 1.75), height: Math.round(720 / 1.75), dsf: 1.75 },
    { name: '1024x768', width: 1024, height: 768, dsf: 1 },
    { name: '768x1024', width: 768, height: 1024, dsf: 1 },
    { name: '390x844', width: 390, height: 844, dsf: 1 },
    { name: '844x390', width: 844, height: 390, dsf: 1 },
  ];

  for (const vp of viewportsToTest) {
    test(`Modal fits viewport without clipping at ${vp.name}`, async ({ browser }) => {
      const subContext = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: vp.dsf,
      });
      await subContext.addCookies(authCookie);
      const page = await subContext.newPage();

      await page.goto('/bodyweight');
      await page.waitForLoadState('networkidle');

      // Open modal
      await page.click('button[data-testid="daily-checkin-btn"]');
      await page.waitForTimeout(300);

      const metrics = await page.evaluate((vpHeight) => {
        const dialog = document.querySelector('div[role="dialog"]');
        const header = document.querySelector('header');
        const submitBtn = document.querySelector('button[data-testid="submit-checkin-btn"]');
        const closeBtn = document.querySelector('button[aria-label="Close Check-In Modal"]');
        const skipBtn = Array.from(document.querySelectorAll('button')).find((b) =>
          b.textContent.includes('Skip for Now')
        );
        const bodyOverflow = window.getComputedStyle(document.body).overflow;

        const headerRect = header ? header.getBoundingClientRect() : null;
        const submitRect = submitBtn ? submitBtn.getBoundingClientRect() : null;
        const dialogRect = dialog ? dialog.getBoundingClientRect() : null;

        return {
          vpHeight,
          headerTop: headerRect ? headerRect.top : -1,
          headerBottom: headerRect ? headerRect.bottom : -1,
          submitTop: submitRect ? submitRect.top : -1,
          submitBottom: submitRect ? submitRect.bottom : 9999,
          dialogTop: dialogRect ? dialogRect.top : -1,
          dialogBottom: dialogRect ? dialogRect.bottom : 9999,
          bodyOverflow,
          hasCloseBtn: !!closeBtn,
          hasSkipBtn: !!skipBtn,
          hasSubmitBtn: !!submitBtn,
        };
      }, vp.height);

      // Header is visible and within viewport
      expect(metrics.headerTop).toBeGreaterThanOrEqual(0);
      expect(metrics.dialogTop).toBeGreaterThanOrEqual(0);

      // Footer buttons are visible and within viewport
      expect(metrics.submitBottom).toBeLessThanOrEqual(vp.height);
      expect(metrics.dialogBottom).toBeLessThanOrEqual(vp.height);

      // Background scroll is locked
      expect(metrics.bodyOverflow).toBe('hidden');

      // Buttons are clickable
      expect(metrics.hasCloseBtn).toBe(true);
      expect(metrics.hasSkipBtn).toBe(true);
      expect(metrics.hasSubmitBtn).toBe(true);

      await subContext.close();
    });
  }

  test('Escape key closes modal and restores focus', async ({ page }) => {
    await page.goto('/bodyweight');
    await page.waitForLoadState('networkidle');

    const openBtn = page.locator('button[data-testid="daily-checkin-btn"]');
    await openBtn.click();
    await expect(page.locator('div[role="dialog"]')).toBeVisible();

    // Verify background scroll locked
    const overflowWhileOpen = await page.evaluate(() => window.getComputedStyle(document.body).overflow);
    expect(overflowWhileOpen).toBe('hidden');

    // Press Escape
    await page.keyboard.press('Escape');
    await expect(page.locator('div[role="dialog"]')).toHaveCount(0);

    // Verify background scroll restored
    const overflowAfterClose = await page.evaluate(() => window.getComputedStyle(document.body).overflow);
    expect(overflowAfterClose).toBe('visible');
  });

  test('Tab key traps focus within modal without escaping', async ({ page }) => {
    await page.goto('/bodyweight');
    await page.waitForLoadState('networkidle');

    await page.click('button[data-testid="daily-checkin-btn"]');
    await expect(page.locator('div[role="dialog"]')).toBeVisible();
    await page.waitForTimeout(100);

    // Repeatedly tab and assert active element is always inside dialog
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab');
      const isInsideDialog = await page.evaluate(() => {
        const dialog = document.querySelector('div[role="dialog"]');
        return dialog && dialog.contains(document.activeElement);
      });
      expect(isInsideDialog).toBe(true);
    }
  });

  test('Submitting check-in calibrates training and updates state', async ({ page }) => {
    await page.goto('/bodyweight');
    await page.waitForLoadState('networkidle');

    await page.click('button[data-testid="daily-checkin-btn"]');
    await expect(page.locator('div[role="dialog"]')).toBeVisible();
    await page.waitForTimeout(100);

    // Select Energy: 2, Mood: 2 (triggers volume reduction & DI muting)
    await page.click('button[data-testid="mood-btn-2"]');
    await page.click('button[data-testid="energy-btn-2"]');
    await page.click('button[data-testid="submit-checkin-btn"]');

    // Modal closes on successful submission
    await expect(page.locator('div[role="dialog"]')).toHaveCount(0);

    // Verify Wellbeing Calibration Banner is displayed
    await expect(page.locator('div[data-testid="wellbeing-calibration-banner"]')).toBeVisible();
    await expect(page.locator('text=Drill Instructor Muted')).toBeVisible();
  });

  test('Visual regression screenshots in light and dark mode at 1366x657 and 390x844', async ({ page }) => {
    const screenshotDir = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/fixC';
    fs.mkdirSync(screenshotDir, { recursive: true });

    const cases = [
      { width: 1366, height: 657, name: '1366x657' },
      { width: 390, height: 844, name: '390x844' },
    ];

    for (const c of cases) {
      await page.setViewportSize({ width: c.width, height: c.height });
      await page.goto('/bodyweight');
      await page.waitForLoadState('networkidle');

      // Light mode
      await page.evaluate(() => document.documentElement.classList.remove('dark'));
      await page.click('button[data-testid="daily-checkin-btn"]');
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(screenshotDir, `modal_light_${c.name}.png`) });
      await page.keyboard.press('Escape');

      // Dark mode
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await page.click('button[data-testid="daily-checkin-btn"]');
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(screenshotDir, `modal_dark_${c.name}.png`) });
      await page.keyboard.press('Escape');
    }
  });
});
