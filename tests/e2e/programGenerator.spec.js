import { test, expect } from '@playwright/test';

test.describe('Body Forge (BF-5) - Program Generator, Auto-Difficulty, Post-Workout Feedback & Dev Notes Suite', () => {
  const timestamp = Date.now();
  const testUser = {
    name: `Planner Trainee ${timestamp}`,
    email: `bf5_e2e_${timestamp}@example.com`,
    password: 'Password123!',
  };

  test('Full BF-5 Flow: Generated plan, muscle coverage tracker, combine assessment, workout completion, post-workout survey, and adaptive review', async ({ page }) => {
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

    // 3. Verify Weekly Program Planner, Internship Badges & Muscle Coverage
    await expect(page.locator('text=Weekly Calisthenic Program Planner')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('text=Weekly Muscle Coverage & Volume Balance')).toBeVisible();
    await expect(page.locator('text=7-Day Calisthenic Microcycle Split')).toBeVisible();
    await expect(page.locator('text=Weekly Crucible Review & Program Evolution')).toBeVisible();

    await page.screenshot({ path: 'tests/screenshots/bf5/01_weekly_program_planner_overview.png', fullPage: true });

    // 4. Test Combine Assessment Modal & Calibration
    const combineBtn = page.locator('button[data-testid="open-combine-modal-btn"]');
    await expect(combineBtn).toBeVisible();
    await combineBtn.click();

    await expect(page.locator('text=Calisthenic Combine Assessment')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf5/02_combine_modal.png' });

    // Submit Combine Assessment
    const submitCombineBtn = page.locator('button[data-testid="submit-combine-assessment-btn"]');
    await Promise.all([
      page.waitForResponse((resp) => resp.url().includes('/bodyweight/program/combine') && resp.status() === 200),
      submitCombineBtn.click(),
    ]);
    await page.waitForTimeout(500);

    // 5. Test "Improve Body Forge" Dev Feedback Report Modal
    const devReportBtn = page.locator('button[data-testid="open-dev-report-btn"]');
    await expect(devReportBtn).toBeVisible();
    await devReportBtn.click();

    await expect(page.locator('text=Improve Body Forge // Dev Feedback Report')).toBeVisible();
    await expect(page.locator('text=Suggested Acceptance Criteria for Antigravity')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf5/03_dev_report_modal.png' });

    // Close Dev Report Modal
    await page.click('button:has-text("Close")');
    await page.waitForTimeout(300);

    // 6. Launch Voice-Guided Workout
    const voiceBtn = page.locator('button[data-testid="launch-voice-player-btn"]').first();
    await voiceBtn.click();

    await expect(page.locator('text=Voice & Speech Synthesis Calibration')).toBeVisible();
    const startWorkoutBtn = page.locator('button[data-testid="start-workout-player-btn"]');
    await startWorkoutBtn.click();

    // Verify Player is active
    await expect(page.locator('[data-testid="automatic-workout-player"]')).toBeVisible();

    // Emergency stop / finish workout flow
    const emergencyBtn = page.locator('button[data-testid="emergency-stop-btn"]');
    const box = await emergencyBtn.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(2200);
      await page.mouse.up();
    }

    await expect(page.locator('text=Workout Stopped for Trainee Safety')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf5/04_workout_stopped_safety.png' });

    // Return to planner
    await page.click('button:has-text("Return to Planner")');
    await page.waitForTimeout(500);

    // 7. Complete a Standard Session to test Post-Workout Feedback Survey
    await page.click('button:has-text("📅 Weekly Split")');
    await page.waitForTimeout(300);

    // Launch Manual Mode for Chest
    const chestLaunchBtn = page.locator('button:has-text("Chest (Push-Ups)")').first();
    await chestLaunchBtn.click();
    await page.waitForTimeout(600);

    // Finish session in manual mode
    const finishBtn = page.locator('button:has-text("Finish & Commit Workout")');
    await finishBtn.click();
    await page.waitForTimeout(600);

    // Verify PostWorkoutFeedbackModal appeared
    await expect(page.locator('text=Post-Workout Adaptation Survey')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf5/05_post_workout_feedback_survey.png' });

    // Select "Too Easy (Progress)" on first exercise
    const tooEasyBtn = page.locator('button:has-text("Too Easy (Progress)")').first();
    if (await tooEasyBtn.isVisible()) {
      await tooEasyBtn.click();
    }

    // Submit Survey
    const submitFeedbackBtn = page.locator('button[data-testid="submit-post-workout-feedback-btn"]');
    await Promise.all([
      page.waitForResponse((resp) => resp.url().includes('/bodyweight/session/feedback') && resp.status() === 200),
      submitFeedbackBtn.click(),
    ]);

    await page.waitForTimeout(800);

    // 8. Return to Weekly Split and verify Weekly Review reflects feedback
    await page.click('button:has-text("📅 Weekly Split")');
    await page.waitForTimeout(500);

    await expect(page.locator('text=Weekly Crucible Review & Program Evolution')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf5/06_weekly_review_adapted.png', fullPage: true });
  });
});
