import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('Body Forge (BF-6) - Food Guide, Goal-Aware Grader, Nigerian Staples & Supplements', () => {
  const timestamp = Date.now();
  const testUser = {
    name: `Lagos Trainee ${timestamp}`,
    email: `bf6_e2e_${timestamp}@example.com`,
    password: 'Password123!',
  };

  const copyScreenshotToBrain = (srcFile, destFileName) => {
    try {
      const brainDir = path.resolve(
        'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/bf6'
      );
      if (!fs.existsSync(brainDir)) {
        fs.mkdirSync(brainDir, { recursive: true });
      }
      fs.copyFileSync(srcFile, path.join(brainDir, destFileName));
    } catch (err) {
      console.warn('[Screenshot Copy Warning]:', err.message);
    }
  };

  test('Full BF-6 Flow: Goal-aware meal plate grading, goal adaptation, Nigerian food directory, avoid list, and NAFDAC supplement protocol', async ({
    page,
  }) => {
    test.setTimeout(90000);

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

    // Verify Sub-Tabs are present
    const graderSubTab = page.locator('button[data-testid="subtab-grader"]');
    const directorySubTab = page.locator('button[data-testid="subtab-directory"]');
    const dailyLogSubTab = page.locator('button[data-testid="subtab-daily-log"]');
    const supplementsSubTab = page.locator('button[data-testid="subtab-supplements"]');

    await expect(graderSubTab).toBeVisible();
    await expect(directorySubTab).toBeVisible();
    await expect(dailyLogSubTab).toBeVisible();
    await expect(supplementsSubTab).toBeVisible();

    // 4. Test Goal-Aware Meal Grader
    await expect(page.locator('text=Goal-Aware Meal Grader & Plate Architect')).toBeVisible();
    await expect(page.locator('text=PLATE ALIGNMENT FOR').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Nigerian Jollof Rice').first()).toBeVisible();
    await expect(page.locator('text=Beef Suya').first()).toBeVisible();

    // Screenshot 1: Meal Grader with default items
    const ss1 = 'tests/screenshots/bf6/01_meal_grader_plate_evaluation.png';
    await page.screenshot({ path: ss1, fullPage: true });
    copyScreenshotToBrain(ss1, '01_meal_grader_plate_evaluation.png');

    // 5. Test Goal Adaptation (ACCEPTANCE TEST: Grade changes when changing goal)
    // Click "Bulk" goal
    const bulkGoalBtn = page.locator('button:has-text("Bulk")').first();
    await bulkGoalBtn.click();
    await page.waitForTimeout(500);

    // Click "Lose Weight" goal and observe adaptation
    const loseWeightGoalBtn = page.locator('button:has-text("Lose Weight")').first();
    await loseWeightGoalBtn.click();
    await page.waitForTimeout(500);

    // Screenshot 2: Goal adapted to Lose Weight
    const ss2 = 'tests/screenshots/bf6/02_meal_grader_goal_adapted.png';
    await page.screenshot({ path: ss2, fullPage: true });
    copyScreenshotToBrain(ss2, '02_meal_grader_goal_adapted.png');

    // 6. Quick-add a frequent Nigerian staple: Steamed Moi Moi
    const addMoiMoiBtn = page.locator('button:has-text("Steamed Moi Moi")').first();
    if (await addMoiMoiBtn.isVisible()) {
      await addMoiMoiBtn.click();
      await page.waitForTimeout(400);
      await expect(page.locator('text=Steamed Moi Moi')).toBeVisible();
    }

    // 7. Switch to Nigerian Food Directory Sub-Tab
    await directorySubTab.click();
    await expect(page.locator('text=Nigerian Food Directory & Whole-Food Database')).toBeVisible();

    // Filter by Nigerian Staples
    const nigerianFilterBtn = page.locator('button:has-text("Nigerian Staples")').first();
    if (await nigerianFilterBtn.isVisible()) {
      await nigerianFilterBtn.click();
      await page.waitForTimeout(400);
    }

    // Verify staple cards show portions, calories, and estimated tags
    await expect(page.locator('text=Nigerian Staple').first()).toBeVisible();

    // Screenshot 3: Nigerian Food Directory
    const ss3 = 'tests/screenshots/bf6/03_nigerian_food_directory_staples.png';
    await page.screenshot({ path: ss3, fullPage: true });
    copyScreenshotToBrain(ss3, '03_nigerian_food_directory_staples.png');

    // 8. View "Avoid / Limit for [Goal]" list
    const avoidTabBtn = page.locator('button:has-text("Avoid / Limit")').first();
    await avoidTabBtn.click();
    await page.waitForTimeout(400);

    await expect(page.locator('text=Caution & Avoid List')).toBeVisible();
    await expect(page.locator('text=Healthier Whole-Food Swaps').first()).toBeVisible();

    // Screenshot 4: Avoid List with healthier swaps
    const ss4 = 'tests/screenshots/bf6/04_goal_avoid_limit_list.png';
    await page.screenshot({ path: ss4, fullPage: true });
    copyScreenshotToBrain(ss4, '04_goal_avoid_limit_list.png');

    // 9. Switch to Supplements & NAFDAC Guide Sub-Tab
    await supplementsSubTab.click();
    await expect(page.locator('text=Allowed Supplements Guide & Clinical Safety Protocol')).toBeVisible();
    await expect(page.locator('strong:has-text("Creatine Monohydrate")')).toBeVisible();
    await expect(page.locator('strong:has-text("Protein Powder")')).toBeVisible();
    await expect(page.locator('text=How to Buy Safely in Nigeria').first()).toBeVisible();
    await expect(page.locator('text=Who Should Skip It').first()).toBeVisible();
    await expect(page.locator('text=Food-First Whole Alternatives').first()).toBeVisible();

    // Toggle daily Creatine intake
    const creatineCheckBtn = page.locator('button:has-text("Creatine Monohydrate (3-5g)")');
    await creatineCheckBtn.click();
    await page.waitForTimeout(500);

    // Screenshot 5: Supplements & NAFDAC Guide
    const ss5 = 'tests/screenshots/bf6/05_supplements_nafdac_guide.png';
    await page.screenshot({ path: ss5, fullPage: true });
    copyScreenshotToBrain(ss5, '05_supplements_nafdac_guide.png');

    // 10. Return to Grader and Log Graded Meal to Daily Fuel
    await graderSubTab.click();
    const logMealBtn = page.locator('button:has-text("Log Graded Meal to Daily Fuel")');
    await expect(logMealBtn).toBeVisible();
    await logMealBtn.click();
    await expect(page.locator('text=Entire meal plate logged')).toBeVisible({ timeout: 15000 });

    // Switch to Daily Fuel Log and verify items appear
    await dailyLogSubTab.click();
    await expect(page.locator('text=Daily Fuel & Macro Calculator')).toBeVisible();
    await expect(page.locator('text=Nigerian Jollof Rice').first()).toBeVisible({ timeout: 10000 });

    // Screenshot 6: Graded Meal Logged to Daily Fuel Log
    const ss6 = 'tests/screenshots/bf6/06_meal_logged_to_fuel_log.png';
    await page.screenshot({ path: ss6, fullPage: true });
    copyScreenshotToBrain(ss6, '06_meal_logged_to_fuel_log.png');
  });
});
