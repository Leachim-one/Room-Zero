import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('T4c: Cardio Live Tracking, Noise Filtering, Telemetry & Voice Announcements', () => {
  const artifactDir = path.resolve(
    'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/t4c'
  );
  const localDir = path.resolve('tests/screenshots/t4c_verification');

  if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });
  if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });

  const saveShot = async (page, filename) => {
    const p1 = path.join(localDir, filename);
    const p2 = path.join(artifactDir, filename);
    await page.screenshot({ path: p1, fullPage: true });
    fs.copyFileSync(p1, p2);
    console.log(`[T4c Test] Captured: ${filename}`);
  };

  test('Live Tracking: Route launch, real-time telemetry readout, progress bar, advance steps, pause/resume, voice toggle, and finish summary', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const timestamp = Date.now();
    const testUser = {
      name: `T4c Tracker ${timestamp}`,
      email: `t4c_tracker_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    // 1. Register & navigate to Cardio
    console.log('[T4c Test] Registering trainee user...');
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // Set dark theme & dismiss safety card
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('cardio_safety_dismissed', 'true');
    });

    console.log('[T4c Test] Navigating to /bodyweight/cardio...');
    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    // 2. Activate Simulated GPS & Generate Route
    await page.locator('[data-testid="cardio-simulate-btn"]').click();
    await expect(page.locator('[data-testid="simulated-badge"]')).toBeVisible();

    const generateBtn = page.locator('[data-testid="cardio-generate-route-btn"]');
    await generateBtn.click();
    await page.waitForSelector('[data-testid="route-active-badge"]', { timeout: 15000 });

    // 3. Launch Live Tracking Session
    console.log('[T4c Test] Launching Live Road Work session...');
    const startRunBtn = page.locator('[data-testid="cardio-start-run-btn"]');
    await expect(startRunBtn).toBeVisible();
    await startRunBtn.click();

    // 4. Verify Live Tracking Screen elements
    await page.waitForSelector('[data-testid="cardio-live-screen"]', { timeout: 15000 });
    await expect(page.locator('text=LIVE ROAD WORK')).toBeVisible();

    // Verify Big Distance Readout
    const distanceReadout = page.locator('[data-testid="live-distance-readout"]');
    await expect(distanceReadout).toBeVisible();
    await expect(distanceReadout).toContainText('km');

    // Verify Metrics Grid (Moving Time, Pace)
    await expect(page.locator('[data-testid="live-moving-time"]')).toBeVisible();
    await expect(page.locator('[data-testid="live-current-pace"]')).toBeVisible();
    await expect(page.locator('[data-testid="live-avg-pace"]')).toBeVisible();

    // Verify Vector Map & Live Runner presence on map
    await expect(page.locator('[data-testid="cardio-vector-map-root"]')).toBeVisible({ timeout: 15000 });

    await page.waitForTimeout(1000);
    await saveShot(page, '01_t4c_live_tracking_initial_dark.png');

    // 5. Test Step Forward Simulator (+350m advances)
    console.log('[T4c Test] Advancing trainee along road circuit...');
    const advanceBtn = page.locator('[data-testid="sim-step-forward-btn"]');
    await advanceBtn.click();
    await page.waitForTimeout(600);
    await advanceBtn.click();
    await page.waitForTimeout(600);
    await advanceBtn.click();
    await page.waitForTimeout(1000);

    // Verify distance updated
    await expect(distanceReadout).not.toContainText('0.00 km');
    await saveShot(page, '02_t4c_live_tracking_in_motion.png');

    // 6. Test Pause and Resume Controls
    console.log('[T4c Test] Testing Pause and Resume...');
    const pauseBtn = page.locator('[data-testid="pause-run-btn"]');
    await pauseBtn.click();
    await expect(page.locator('text=WORKOUT PAUSED')).toBeVisible();
    await saveShot(page, '03_t4c_live_paused_state.png');

    const resumeBtn = page.locator('[data-testid="resume-run-btn"]');
    await resumeBtn.click();
    await expect(page.locator('text=LIVE ROAD WORK')).toBeVisible();

    // 7. Test Voice Guidance Toggle
    console.log('[T4c Test] Testing Voice Guidance toggle...');
    const voiceBtn = page.locator('[data-testid="toggle-voice-btn"]');
    await expect(voiceBtn).toContainText('Voice ON');
    await voiceBtn.click();
    await expect(voiceBtn).toContainText('Voice MUTED');
    await voiceBtn.click();
    await expect(voiceBtn).toContainText('Voice ON');

    // 8. Test Light Theme in Live Screen
    console.log('[T4c Test] Testing Live Screen in Light Theme...');
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    });
    await page.waitForTimeout(800);
    await saveShot(page, '04_t4c_live_screen_light_theme.png');

    // Revert to dark theme
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    });

    // 9. Advance past milestones to reach target
    console.log('[T4c Test] Advancing further towards goal...');
    for (let i = 0; i < 6; i++) {
      await advanceBtn.click();
      await page.waitForTimeout(300);
    }
    await page.waitForTimeout(800);
    await saveShot(page, '05_t4c_near_finish_progress.png');

    // 10. Finish Run & Verify Celebration Summary
    console.log('[T4c Test] Finishing run session...');
    const finishBtn = page.locator('[data-testid="finish-run-btn"]');
    await finishBtn.click();

    // Verify return to shell with celebration summary card
    await page.waitForSelector('[data-testid="completed-run-celebration"]', { timeout: 15000 });
    await expect(page.locator('text=Road Work Session Recorded!')).toBeVisible();
    await expect(page.locator('[data-testid="summary-distance"]')).toBeVisible();
    await expect(page.locator('[data-testid="summary-time"]')).toBeVisible();
    await expect(page.locator('[data-testid="summary-pace"]')).toBeVisible();

    await saveShot(page, '06_t4c_run_completed_celebration.png');
  });
});
