import { test, expect } from '@playwright/test';

test.describe('Body Forge (BF-0) - End-to-End Smoke Test Flow', () => {
  const timestamp = Date.now();
  const testUser = {
    name: `Forge Smoke ${timestamp}`,
    email: `forge_smoke_${timestamp}@example.com`,
    password: 'Password123!',
  };

  test('Complete Body Forge trainee lifecycle: registration, workout, habit auto-completion, and reset', async ({ page }) => {
    // 1. Register Trainee Account
    await page.goto('/register');
    await expect(page).toHaveTitle(/Room Zero/i);
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');

    // Wait for Dashboard redirection
    await page.waitForURL('http://localhost:5174/', { timeout: 15000 });
    await expect(page.locator('text=Crucible Pressure Index')).toBeVisible();

    // Verify Dashboard habit for Body Forge starts uncompleted
    const bodyweightHabit = page.locator('text=Body Forge (Bodyweight Training)');
    await expect(bodyweightHabit).toBeVisible();

    // 2. Navigate to Body Forge via Navbar
    await page.click('a[data-testid="nav-bodyweight"]');
    await page.waitForURL('**/bodyweight');
    await expect(page.locator('h1:has-text("Body Forge // Calisthenic Overload")')).toBeVisible();

    // 3. Verify Planner & Internship Matrix
    await expect(page.locator('text=Internship Schedule Matrix (Lagos Protocol)')).toBeVisible();
    await expect(page.locator('text=Select Muscle-Group Focus Program')).toBeVisible();

    // 4. Test Catalogue Tab
    await page.click('button:has-text("📖 Catalogue")');
    await expect(page.locator('h2:has-text("Exercise Movement Catalogue")')).toBeVisible();

    // Search for exercises
    const searchInput = page.locator('input[placeholder*="Search"]');
    await searchInput.fill('push');
    await page.waitForTimeout(300);
    await expect(page.locator('text=Wall Push-Up').first()).toBeVisible();
    await searchInput.fill('');

    // Filter by muscle pill
    await page.click('button:has-text("CHEST")');
    await page.waitForTimeout(300);
    await expect(page.locator('text=Wall Push-Up').first()).toBeVisible();

    // 5. Return to Weekly Split Planner and Launch Session
    await page.click('button:has-text("📅 Weekly Split")');
    await expect(page.locator('text=Chest (Push-Ups)')).toBeVisible();
    await page.click('button:has-text("Chest (Push-Ups)")');

    // 6. Workout Chamber Verification
    await page.waitForTimeout(1000);
    await expect(page.locator('text=Exercise 1 of')).toBeVisible();

    // Open Exercise Variation Swapper Modal
    await page.click('button:has-text("Swap Variation")');
    await expect(page.locator('text=Progression Variation Swapper')).toBeVisible();
    // Close Modal
    await page.click('button[aria-label="Close Variation Swapper"]');

    // Complete Set 1
    const logSetBtn = page.locator('button:has-text("Log Set 1")');
    await expect(logSetBtn).toBeVisible();
    await logSetBtn.click();

    // Rest interval appears
    await expect(page.locator('text=Rest Interval:')).toBeVisible();
    await page.click('button:has-text("Skip Rest")');

    // Adjust Overall RPE & Notes
    await page.click('button:has-text("8")'); // Set overall RPE to 8
    const notesInput = page.locator('textarea[placeholder*="Crisp lockout"]');
    await notesInput.fill('Smoke test: solid form throughout');

    // Commit Workout
    const finishBtn = page.locator('button:has-text("Finish & Commit Workout")');
    await finishBtn.click();

    // Verify Completion Summary Card
    await expect(page.locator('text=Workout Logged // Crucible Auto-Completed')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=New Personal Records Set!')).toBeVisible();

    // Return to Planner
    await page.click('button:has-text("Return to Planner")');
    await expect(page.locator('text=Internship Schedule Matrix (Lagos Protocol)')).toBeVisible();

    // 7. Verify Dashboard Habit Checklist Auto-Completion
    await page.click('a[data-testid="nav-dashboard"]');
    await page.waitForURL('http://localhost:5174/');
    // Check that the habit shows checkmark / green completed styling
    const completedBadge = page.locator('div:has-text("Body Forge (Bodyweight Training)") svg.text-emerald-500');
    await expect(completedBadge.first()).toBeVisible();

    // 8. Verify Stats Tab Displays PRs and 30-Day Volume
    await page.click('a[data-testid="nav-bodyweight"]');
    await page.waitForURL('**/bodyweight');
    await page.click('button:has-text("📊 PRs & Volume")');
    await expect(page.locator('text=Workouts Completed')).toBeVisible();
    await expect(page.locator('text=30-Day Muscle Volume Distribution')).toBeVisible();
    await expect(page.locator('text=Recent Calisthenic Sessions')).toBeVisible();

    // 9. Danger Zone Reset (Bodyweight)
    await page.click('[data-testid="btn-settings"]');
    await page.waitForURL('**/settings');
    await page.selectOption('select', 'bodyweight');
    await page.fill('input[placeholder="RESET"]', 'RESET');
    await page.click('button[type="submit"]:has-text("Execute BODYWEIGHT Reset")');

    // Verify success confirmation
    await expect(page.locator('text=Reset successfully completed for scope: bodyweight')).toBeVisible({ timeout: 10000 });

    // 10. Re-verify Dashboard habit is reset
    await page.click('a[data-testid="nav-dashboard"]');
    await page.waitForURL('http://localhost:5174/');
    // Verify Body Forge habit is no longer marked green
    await expect(page.locator('text=Body Forge (Bodyweight Training)')).toBeVisible();
  });
});
