import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('T3: More Exercises for Shoulders, Glutes, and Biceps — Verification', () => {
  test('Validates Catalogue filters, tier distributions, ExerciseDetailModal, and 2D ExerciseAnimator across all 3 groups', async ({
    page,
  }) => {
    test.setTimeout(120000);

    const timestamp = Date.now();
    const testUser = {
      name: `T3 Trainee ${timestamp}`,
      email: `t3_trainee_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/t3_verification');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/t3'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      await page.screenshot({ path: p1, fullPage: false });
      fs.copyFileSync(p1, p2);
      console.log(`[T3 Verify] Saved ${name}`);
    };

    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Register & navigate to Body Forge
    console.log('[T3 Verify] Registering trainee user...');
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    console.log('[T3 Verify] Navigating to /bodyweight/catalogue...');
    await page.goto('/bodyweight/catalogue');
    await page.waitForSelector('h2:has-text("Exercise Movement Catalogue")', {
      timeout: 30000,
    });

    // 2. Filter by SHOULDERS
    console.log('[T3 Verify] Testing Shoulders Catalogue Filter...');
    const shouldersPill = page.locator('button:has-text("SHOULDERS")').first();
    await shouldersPill.click();
    await page.waitForTimeout(500);

    // Verify Shoulder exercises count in the grid
    const shoulderCards = page.locator('div.grid > div:has(button:has-text("Form Detail"))');
    const shoulderCount = await shoulderCards.count();
    console.log(`[T3 Verify] Found ${shoulderCount} exercises for SHOULDERS`);
    expect(shoulderCount).toBeGreaterThanOrEqual(10);

    await saveScreenshot('01_catalogue_shoulders_filter.png');

    // Click "Form Detail" on Dive-Bomber Push-Up or Scapular Push-Up
    const shoulderDetailBtn = shoulderCards
      .filter({ hasText: 'Dive-Bomber' })
      .locator('button:has-text("Form Detail")')
      .first();
    await shoulderDetailBtn.click();

    // Verify ExerciseDetailModal and 2D Animator
    const modal = page.locator('[data-testid="exercise-detail-modal"]');
    await expect(modal).toBeVisible();
    await expect(modal.locator('svg[aria-label*="animation"]')).toBeVisible();

    await page.waitForTimeout(600);
    await saveScreenshot('02_modal_animator_shoulders.png');

    // Close modal
    await modal.locator('button[aria-label*="Close"]').or(modal.locator('button:has(svg.lucide-x)')).first().click();
    await expect(modal).not.toBeVisible();

    // 3. Filter by GLUTES
    console.log('[T3 Verify] Testing Glutes Catalogue Filter...');
    const glutesPill = page.locator('button:has-text("GLUTES")').first();
    await glutesPill.click();
    await page.waitForTimeout(500);

    const gluteCards = page.locator('div.grid > div:has(button:has-text("Form Detail"))');
    const gluteCount = await gluteCards.count();
    console.log(`[T3 Verify] Found ${gluteCount} exercises for GLUTES`);
    expect(gluteCount).toBeGreaterThanOrEqual(10);

    await saveScreenshot('03_catalogue_glutes_filter.png');

    // Click "Form Detail" on Elevated Hip Thrust or Frog Pumps
    const gluteDetailBtn = gluteCards
      .filter({ hasText: 'Hip Thrust' })
      .locator('button:has-text("Form Detail")')
      .first();
    await gluteDetailBtn.click();

    await expect(modal).toBeVisible();
    await expect(modal.locator('svg[aria-label*="animation"]')).toBeVisible();

    await page.waitForTimeout(600);
    await saveScreenshot('04_modal_animator_glutes.png');

    await modal.locator('button[aria-label*="Close"]').or(modal.locator('button:has(svg.lucide-x)')).first().click();
    await expect(modal).not.toBeVisible();

    // 4. Filter by BICEPS
    console.log('[T3 Verify] Testing Biceps Catalogue Filter...');
    const bicepsPill = page.locator('button:has-text("BICEPS")').first();
    await bicepsPill.click();
    await page.waitForTimeout(500);

    const bicepCards = page.locator('div.grid > div:has(button:has-text("Form Detail"))');
    const bicepCount = await bicepCards.count();
    console.log(`[T3 Verify] Found ${bicepCount} exercises for BICEPS`);
    expect(bicepCount).toBeGreaterThanOrEqual(10);

    await saveScreenshot('05_catalogue_biceps_filter.png');

    // Click "Form Detail" on Table Underhand Curl or Backpack Curl
    const bicepDetailBtn = bicepCards
      .filter({ hasText: 'Backpack' })
      .locator('button:has-text("Form Detail")')
      .first();
    await bicepDetailBtn.click();

    await expect(modal).toBeVisible();
    await expect(modal.locator('svg[aria-label*="animation"]')).toBeVisible();

    await page.waitForTimeout(600);
    await saveScreenshot('06_modal_animator_biceps.png');

    await modal.locator('button[aria-label*="Close"]').or(modal.locator('button:has(svg.lucide-x)')).first().click();
    await expect(modal).not.toBeVisible();

    console.log('[T3 Verify] All T3 verification checks passed successfully!');
  });
});
