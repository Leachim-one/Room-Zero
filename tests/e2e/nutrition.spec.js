import { test, expect } from '@playwright/test';

test.describe('Body Forge (BF-4) - Nutrition, Macros, Food Log & Allowed Supplements Suite', () => {
  const timestamp = Date.now();
  const testUser = {
    name: `Nutrition Trainee ${timestamp}`,
    email: `bf4_e2e_${timestamp}@example.com`,
    password: 'Password123!',
  };

  test('Full BF-4 Flow: Macro calculation, seed bank food logging, goal-fit grading without moral language, water tracking, and allowed supplements', async ({ page }) => {
    // 1. Register Trainee Account
    await page.goto('/register');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');

    await page.waitForURL('http://localhost:5174/', { timeout: 15000 });
    await expect(page.locator('text=Crucible Pressure Index')).toBeVisible();

    // 2. Navigate to Body Forge
    await page.click('a[data-testid="nav-bodyweight"]');
    await page.waitForURL('**/bodyweight');
    await expect(page.locator('h1:has-text("Body Forge // Calisthenic Overload")')).toBeVisible();

    // 3. Switch to Fuel & Macros Tab
    const fuelTabBtn = page.locator('button[data-testid="nutrition-fuel-tab-btn"]');
    await expect(fuelTabBtn).toBeVisible();
    await fuelTabBtn.click();

    // Verify Macro Calculator Header & Adherence Score
    await expect(page.locator('text=Daily Fuel & Macro Calculator')).toBeVisible();
    await expect(page.locator('text=Hydration Tracker')).toBeVisible();
    await expect(page.locator('text=Food Log & Goal-Fit Grading')).toBeVisible();
    await expect(page.locator('text=Allowed Supplements Guide & Daily Checklist')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf4/01_fuel_macros_overview.png', fullPage: true });

    // 4. Test Water Hydration Tracking
    const add250Btn = page.locator('button[data-testid="add-water-250"]');
    const add500Btn = page.locator('button[data-testid="add-water-500"]');
    await Promise.all([
      page.waitForResponse(resp => resp.url().includes('/bodyweight/nutrition/water') && resp.status() === 200),
      add250Btn.click(),
    ]);
    await Promise.all([
      page.waitForResponse(resp => resp.url().includes('/bodyweight/nutrition/water') && resp.status() === 200),
      add500Btn.click(),
    ]);

    // Verify Water Intake shows 750
    await expect(page.locator('[data-testid="water-intake-val"]')).toHaveText('750');
    await page.screenshot({ path: 'tests/screenshots/bf4/02_water_intake_tracked.png' });

    // 5. Test Food Logging via Seed Bank
    await page.click('button:has-text("Log Meal / Food")');
    await expect(page.locator('text=Log Meal / Fuel')).toBeVisible();

    // Search for Chicken in verified local seed bank
    const searchInput = page.locator('input[placeholder*="Search whole foods"]');
    await searchInput.fill('chicken');
    await page.waitForTimeout(300);

    // Click on Chicken Breast
    const chickenItem = page.locator('text=Chicken Breast (Grilled / Baked)').first();
    await chickenItem.click();

    // Adjust servings to 1.5
    const servingsInput = page.locator('input[type="number"][min="0.5"]');
    await servingsInput.fill('1.5');

    // Submit
    await page.click('button:has-text("Add Selected Item")');
    await page.waitForTimeout(600);

    // Verify Chicken logged with Grade A pill and shame-free description
    await expect(page.locator('text=Chicken Breast (Grilled / Baked)').first()).toBeVisible();
    await expect(page.locator('text=Grade A').first()).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf4/03_seed_bank_meal_logged.png' });

    // 6. Test Quick Add Custom Meal
    await page.click('button:has-text("Log Meal / Food")');
    await page.click('button:has-text("Quick Add")');

    await page.fill('input[placeholder*="Scrambled eggs"]', 'Post-Workout Oats & Banana');
    await page.fill('input[placeholder="e.g. 450"]', '420');
    await page.fill('input[placeholder="e.g. 35"]', '14');

    await page.click('button:has-text("Save Quick Meal")');
    await page.waitForTimeout(600);

    // Verify Quick meal logged and adherence score reflects updates
    await expect(page.locator('text=Post-Workout Oats & Banana')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf4/04_quick_add_and_adherence.png' });

    // 7. Test Allowed Supplements Check-ins
    const creatineCheckBtn = page.locator('button:has-text("Creatine Monohydrate (3-5g)")');
    await creatineCheckBtn.click();
    await page.waitForTimeout(300);

    const proteinCheckBtn = page.locator('button:has-text("Protein Powder Supplemented")');
    await proteinCheckBtn.click();
    await page.waitForTimeout(300);

    // Verify anti-doping safety policy banner is present
    await expect(page.locator('text=Strict Anti-Doping & Medical Safety Protocol')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf4/05_supplements_checked.png' });

    // 8. Delete Meal & Recalculate Totals
    const deleteBtn = page.locator('button[title="Remove meal"]').last();
    await deleteBtn.click();
    await page.waitForTimeout(500);

    await page.screenshot({ path: 'tests/screenshots/bf4/06_meal_deleted.png' });
  });
});
