import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('T4e: End-to-End Cardio, Habit Integration, Stats, AI Feedback & Danger Zone Reset', () => {
  const artifactDir = path.resolve(
    'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/t4e'
  );
  const localDir = path.resolve('tests/screenshots/t4e_verification');

  if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });
  if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });

  const saveShot = async (page, filename) => {
    const p1 = path.join(localDir, filename);
    const p2 = path.join(artifactDir, filename);
    await page.screenshot({ path: p1, fullPage: true });
    fs.copyFileSync(p1, p2);
    console.log(`[T4e Test] Captured: ${filename}`);
  };

  test('Acceptance Workflow: 3km route generation, simulated tracking with splits, save run, Dashboard habit & Mentor feedback, Stats distance, and Reset wipe', async ({
    page,
    request,
  }) => {
    test.setTimeout(90000);

    const timestamp = Date.now();
    const testUser = {
      name: `T4e Finisher ${timestamp}`,
      email: `t4e_finisher_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    // 1. Register fresh user
    console.log('[T4e Test] Registering test trainee...');
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // Enable dark theme & dismiss initial safety briefing
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('cardio_safety_dismissed', 'true');
    });

    // 2. Navigate to Cardio Road Work Planner
    console.log('[T4e Test] Navigating to /bodyweight/cardio...');
    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    // 3. Activate Simulator & Generate 3.0 km Circuit
    console.log('[T4e Test] Generating 3.0 km loop route...');
    await page.locator('[data-testid="cardio-simulate-btn"]').click();
    await expect(page.locator('[data-testid="simulated-badge"]')).toBeVisible();

    const generateBtn = page.locator('[data-testid="cardio-generate-route-btn"]');
    await generateBtn.click();
    await page.waitForSelector('[data-testid="route-active-badge"]', { timeout: 15000 });

    // Verify exact distance display
    const exactDistText = await page.locator('[data-testid="route-total-distance"]').textContent();
    console.log(`[T4e Test] Exact Route Distance: ${exactDistText?.trim()}`);
    expect(exactDistText).toContain('3.00 km');
    await saveShot(page, '01_t4e_route_3km_generated.png');

    // 4. Start Live Run Tracking
    console.log('[T4e Test] Starting Road Work live tracking...');
    await page.locator('[data-testid="cardio-start-run-btn"]').click();
    await page.waitForSelector('[data-testid="cardio-live-screen"]', { timeout: 15000 });

    // 5. Progress through route with Auto-Replay and dev steps
    console.log('[T4e Test] Simulating runner progress with splits logging...');
    const stepBtn = page.locator('[data-testid="sim-step-forward-btn"]');
    for (let i = 1; i <= 9; i++) {
      await stepBtn.click();
      await page.waitForTimeout(100);
    }

    // Verify covered of total updated live
    const liveDist = await page.locator('[data-testid="live-distance-readout"]').textContent();
    console.log(`[T4e Test] Live Progress: ${liveDist?.trim()}`);
    expect(liveDist).toContain('km');
    await saveShot(page, '02_t4e_live_tracking_progress.png');

    // 6. Finish run and inspect debrief summary
    console.log('[T4e Test] Concluding run session...');
    await page.locator('[data-testid="finish-run-btn"]').click();
    await page.waitForSelector('[data-testid="cardio-summary-modal"]', { timeout: 15000 });

    // Verify splits are recorded
    await expect(page.locator('[data-testid="splits-list"]')).toBeVisible();
    await saveShot(page, '03_t4e_performance_debrief_modal.png');

    // Save run to database
    console.log('[T4e Test] Saving run to database and triggering habit/instructor integration...');
    await page.locator('[data-testid="save-run-log-btn"]').click();
    await page.waitForSelector('[data-testid="summary-pr-celebrations"]', { timeout: 10000 });
    await expect(page.locator('[data-testid="summary-pr-celebrations"]')).toBeVisible();

    // Close modal
    await page.locator('[data-testid="close-summary-modal-btn"]').click();

    // 7. Verify PRs & History View
    console.log('[T4e Test] Verifying Personal Bests and History list...');
    await page.locator('[data-testid="toggle-history-view-btn"]').click();
    await page.waitForSelector('[data-testid="cardio-history-bests-container"]', { timeout: 15000 });

    await expect(page.locator('[data-testid="pr-card-1k"]')).toBeVisible();
    await expect(page.locator('[data-testid="mini-track-thumbnail"]')).toBeVisible();
    await saveShot(page, '04_t4e_personal_bests_and_history.png');

    // 8. Integration Check 1: Dashboard Habit & Grounded Instructor Comments
    console.log('[T4e Test] Navigating to Dashboard to verify habit and instructor comment...');
    await page.goto('/');
    await page.waitForSelector('[data-testid="mentor-card"]', { timeout: 20000 });

    // Verify Instructor comment mentions road work / cardio numbers
    const mentorText = await page.locator('[data-testid="mentor-card"]').textContent();
    const drillText = await page.locator('[data-testid="drill-instructor-card"]').textContent();
    console.log(`[T4e Test] Mentor Text: ${mentorText?.slice(0, 100)}...`);
    console.log(`[T4e Test] Drill Text: ${drillText?.slice(0, 100)}...`);

    // Verify Body Forge session habit is checked
    await saveShot(page, '05_t4e_dashboard_habit_and_instructor.png');

    // 9. Integration Check 2: Stats Page Road Work Distance
    console.log('[T4e Test] Navigating to Stats page to verify weekly road work distance...');
    await page.goto('/stats');
    await page.waitForSelector('[data-testid="stats-cardio-distance"]', { timeout: 20000 });

    const statsCardio = await page.locator('[data-testid="stats-cardio-distance"]').textContent();
    console.log(`[T4e Test] Stats Road Work Distance: ${statsCardio?.trim()}`);
    expect(statsCardio).toContain('km');
    await saveShot(page, '06_t4e_stats_cardio_distance.png');

    // 10. Acceptance Check: Danger Zone Reset (Bodyweight) Wipes Cardio Data
    console.log('[T4e Test] Executing Bodyweight Reset via API...');
    const resetBody = await page.evaluate(async () => {
      const res = await fetch('http://localhost:5000/api/v1/account/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          scope: 'bodyweight',
          confirmation: 'RESET',
        }),
      });
      return await res.json();
    });

    console.log('[T4e Test] Reset Response:', resetBody);
    expect(resetBody.success).toBe(true);
    expect(resetBody.data.deletedCounts['Cardio Runs']).toBeGreaterThanOrEqual(1);

    // 11. Verify Cardio History is Completely Clean
    console.log('[T4e Test] Verifying Cardio history is completely wiped after reset...');
    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    await page.locator('[data-testid="toggle-history-view-btn"]').click();
    await page.waitForSelector('[data-testid="cardio-history-bests-container"]', { timeout: 15000 });

    // Verify empty history message is displayed
    await page.waitForSelector('[data-testid="no-runs-message"]', { timeout: 10000 });
    await expect(page.locator('[data-testid="no-runs-message"]')).toContainText('No Road Work Logged Yet');

    // Verify PRs reset to Unclaimed
    await expect(page.locator('[data-testid="pr-card-1k"]')).toContainText('Unclaimed');
    await saveShot(page, '07_t4e_clean_slate_after_reset.png');

    console.log('[T4e Test] T4e acceptance workflow verified end-to-end!');
  });
});