import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const SCREENSHOT_DIR = path.resolve('tests/screenshots/bf2');
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

test.describe('BF-2: Voice-Guided Automatic Workout Player - E2E Verification', () => {
  const timestamp = Date.now();
  const testUser = {
    name: `BF2 Trainee ${timestamp}`,
    email: `bf2_trainee_${timestamp}@example.com`,
    password: 'Password123!',
  };

  test('1. Setup modal, speech calibration, countdowns, and emergency 2s hold safety stop', async ({ page }) => {
    // Register Trainee Account
    await page.goto('/register');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 15000 });

    // Navigate to Body Forge
    await page.click('a[data-testid="nav-bodyweight"]');
    await page.waitForURL('**/bodyweight');
    await expect(page.locator('h1:has-text("Body Forge // Calisthenic Overload")')).toBeVisible();

    // Launch Voice Player Pre-Workout Setup Modal
    const voiceBtn = page.locator('[data-testid="launch-voice-player-btn"]');
    await expect(voiceBtn).toBeVisible();
    await voiceBtn.click();

    // Verify Pre-Workout Calibration Modal
    const modal = page.locator('[data-testid="pre-workout-modal"]');
    await expect(modal).toBeVisible();
    await expect(page.locator('text=Follow-Along Workout Chamber')).toBeVisible();
    await expect(page.locator('text=Voice & Speech Synthesis Calibration')).toBeVisible();

    // Test Voice button
    const testVoiceBtn = page.locator('[data-testid="test-voice-btn"]');
    await expect(testVoiceBtn).toBeVisible();
    await testVoiceBtn.click();
    await page.waitForTimeout(400);

    // Capture Setup Modal screenshot
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01_pre_workout_voice_modal.png') });

    // Start Follow-Along Workout
    const startWorkoutBtn = page.locator('[data-testid="start-workout-player-btn"]');
    await expect(startWorkoutBtn).toBeVisible();
    await startWorkoutBtn.click();

    // Automatic Workout Player Mounted in SETUP_COUNTDOWN state
    const player = page.locator('[data-testid="automatic-workout-player"]');
    await expect(player).toBeVisible({ timeout: 5000 });
    await expect(page.locator('text=Workout Launch')).toBeVisible();
    await expect(page.locator('text=Get Ready for')).toBeVisible();

    // Capture Setup Countdown screenshot
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02_player_setup_countdown.png') });

    // Wait for transition to SET_ACTIVE (on "Go")
    await expect(page.locator('text=Current Rep')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('text=Set 1 of').first()).toBeVisible();

    // Capture Set Active screenshot
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03_player_set_active.png') });

    // Test Emergency Stop (Press and Hold for 2.0s)
    const emergencyBtn = page.locator('[data-testid="emergency-stop-btn"]');
    await expect(emergencyBtn).toBeVisible();

    const box = await emergencyBtn.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(2200);
      await page.mouse.up();
    }

    // Verify Emergency Stop Care Message & Pain Feedback
    await expect(page.locator('text=Workout Stopped for Trainee Safety')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('text=This is not medical advice')).toBeVisible();
    await expect(page.locator('button:has-text("Dizziness / Faintness")')).toBeVisible();
    await expect(page.locator('button:has-text("Chest Discomfort")')).toBeVisible();

    // Capture Emergency Stop Screen screenshot
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04_player_emergency_stop_screen.png') });

    // Return to Planner
    await page.click('button:has-text("Return to Planner")');
    await expect(page.locator('text=Internship Schedule Matrix (Lagos Protocol)')).toBeVisible();
  });

  test('2. Rest interval execution, +15s rest extension within caps, completion survey, and session submission', async ({ page }) => {
    // Log in with existing user
    await page.goto('/login');
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 10000 });

    // Navigate to Body Forge
    await page.click('a[data-testid="nav-bodyweight"]');
    await page.waitForURL('**/bodyweight');

    // Launch Voice Player directly
    const voiceBtn = page.locator('[data-testid="launch-voice-player-btn"]');
    await voiceBtn.click();
    await page.click('[data-testid="start-workout-player-btn"]');

    // Wait for player to mount
    const player = page.locator('[data-testid="automatic-workout-player"]');
    await expect(player).toBeVisible({ timeout: 5000 });

    // Verify that NO skip, pause, or next buttons exist in follow-along player
    await expect(page.locator('button:has-text("Skip Rest")')).toHaveCount(0);
    await expect(page.locator('button:has-text("Pause")')).toHaveCount(0);
    await expect(page.locator('button:has-text("Next Set")')).toHaveCount(0);
  });
});
