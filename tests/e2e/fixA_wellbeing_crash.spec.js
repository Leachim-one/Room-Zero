import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('FIX-A: Wellbeing Tab Crash Resolution & Tab Error Boundaries', () => {
  test('1. Every Body Forge Tab Walkthrough & Data States (undefined, [], partial)', async ({
    page,
  }) => {
    test.setTimeout(120000);
    const timestamp = Date.now();
    const testUser = {
      name: `FixA Trainee ${timestamp}`,
      email: `fixa_walk_${timestamp}@example.com`,
      password: 'Password123!',
    };

    const uncaughtReactErrors = [];
    page.on('pageerror', (err) => {
      uncaughtReactErrors.push(err.message);
    });

    // 1. Register User
    await page.goto('/register');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');

    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });
    await page.goto('/bodyweight');
    await page.waitForLoadState('networkidle');

    // 2. Walk through every tab - ensure NO error boundary triggers
    const tabsToTest = [
      { name: 'Weekly Split', selector: 'button:has-text("📅 Weekly Split")' },
      { name: 'Workout Chamber', selector: 'button:has-text("🏋️ Workout Chamber")' },
      { name: 'Catalogue', selector: 'button:has-text("📖 Catalogue")' },
      { name: 'PRs & Volume', selector: 'button:has-text("📊 PRs & Volume")' },
      { name: 'Profile & Goals', selector: 'button[data-testid="profile-goals-tab-btn"]' },
      { name: 'Fuel & Macros', selector: 'button[data-testid="nutrition-fuel-tab-btn"]' },
      { name: 'Wellbeing', selector: 'button[data-testid="wellbeing-tab-btn"]' },
    ];

    for (const tab of tabsToTest) {
      const tabBtn = page.locator(tab.selector);
      if (await tabBtn.isVisible()) {
        await tabBtn.click();
        await page.waitForTimeout(500);
        await expect(page.locator('div[data-testid="tab-error-boundary-fallback"]')).toHaveCount(0);
      }
    }

    // 3. Test Wellbeing Tab Error & Retry Behavior under 500/undefined response
    await page.route('**/api/v1/bodyweight/wellbeing/history*', (route) => {
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, message: 'Simulated server outage' }),
      });
    });

    // Trigger refetch by toggling days filter
    await page.locator('button[data-testid="filter-30-days-btn"]').click();
    await expect(page.locator('div[data-testid="wellbeing-error-state"]')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('button[data-testid="wellbeing-retry-btn"]')).toBeVisible();
    await expect(page.locator('div[data-testid="tab-error-boundary-fallback"]')).toHaveCount(0);

    // 4. Test Recovery with empty list []
    await page.unroute('**/api/v1/bodyweight/wellbeing/history*');
    await page.route('**/api/v1/bodyweight/wellbeing/history*', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { history: [], count: 0, averages: { avgMood: null, avgEnergy: null, avgSleep: null } },
        }),
      });
    });

    await page.locator('button[data-testid="wellbeing-retry-btn"]').click();
    await expect(page.locator('div[data-testid="wellbeing-empty-state"]')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('text=No check-ins recorded yet')).toBeVisible();
    await expect(page.locator('button[data-testid="checkin-now-btn"]')).toBeVisible();

    // 5. Test Partial Data with missing fields
    await page.unroute('**/api/v1/bodyweight/wellbeing/history*');
    await page.route('**/api/v1/bodyweight/wellbeing/history*', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            history: [
              { _id: 'mock_1', date: '2026-11-01', mood: undefined, energy: null, sleepHours: 6 },
              { _id: 'mock_2', date: '2026-11-02', mood: 4, energy: 4, sleepHours: 8 },
            ],
            count: 2,
            averages: { avgMood: 4.0, avgEnergy: 4.0, avgSleep: 7.0 },
          },
        }),
      });
    });

    await page.locator('button[data-testid="filter-14-days-btn"]').click();
    await expect(page.locator('div[data-testid="wellbeing-tab-container"]')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('div[data-testid="tab-error-boundary-fallback"]')).toHaveCount(0);

    await page.unroute('**/api/v1/bodyweight/wellbeing/history*');

    // Assert zero uncaught page errors
    expect(uncaughtReactErrors).toEqual([]);
  });

  test('2. Reset Guardrail: Wellbeing tab opens cleanly in empty state after Reset (Bodyweight)', async ({
    page,
  }) => {
    test.setTimeout(120000);
    const timestamp = Date.now();
    const testUser = {
      name: `FixA Reset Trainee ${timestamp}`,
      email: `fixa_reset_${timestamp}@example.com`,
      password: 'Password123!',
    };

    const uncaughtReactErrors = [];
    page.on('pageerror', (err) => {
      uncaughtReactErrors.push(err.message);
    });

    // Register User
    await page.goto('/register');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');

    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // Open Body Forge & Submit check-in
    await page.goto('/bodyweight');
    await page.waitForLoadState('networkidle');

    await page.locator('button[data-testid="daily-checkin-btn"]').click();
    await expect(page.locator('text=Daily Biometric & Wellbeing Check-In')).toBeVisible({ timeout: 5000 });
    await page.locator('button[data-testid="mood-btn-4"]').click();
    await page.locator('button[data-testid="submit-checkin-btn"]').click();
    await page.waitForTimeout(1000);

    // Go to Settings and perform Reset
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    page.once('dialog', async (dialog) => {
      await dialog.accept();
    });

    const scopeSelect = page.locator('select');
    await scopeSelect.selectOption('bodyweight');
    await page.fill('input[placeholder="RESET"]', 'RESET');
    await page.click('button:has-text("EXECUTE BODYWEIGHT RESET")');
    await page.waitForTimeout(2000);

    // Return to /bodyweight and open Wellbeing tab
    await page.goto('/bodyweight');
    await page.waitForLoadState('networkidle');

    await page.locator('button[data-testid="wellbeing-tab-btn"]').click();
    await page.waitForTimeout(1000);

    // Verify empty state is rendered cleanly with no crash
    await expect(page.locator('div[data-testid="wellbeing-tab-container"]')).toBeVisible();
    await expect(page.locator('text=No check-ins recorded yet')).toBeVisible();
    await expect(page.locator('div[data-testid="tab-error-boundary-fallback"]')).toHaveCount(0);

    // Capture screenshot of verified Wellbeing tab
    fs.mkdirSync('scratch', { recursive: true });
    await page.screenshot({ path: 'scratch/fixA_wellbeing_verified.png', fullPage: true });

    expect(uncaughtReactErrors).toEqual([]);
  });
});
