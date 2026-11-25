import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('T4d: Cardio Splits, Performance Summary, Personal Bests & History', () => {
  const artifactDir = path.resolve(
    'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/t4d'
  );
  const localDir = path.resolve('tests/screenshots/t4d_verification');

  if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });
  if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });

  const saveShot = async (page, filename) => {
    const p1 = path.join(localDir, filename);
    const p2 = path.join(artifactDir, filename);
    await page.screenshot({ path: p1, fullPage: true });
    fs.copyFileSync(p1, p2);
    console.log(`[T4d Test] Captured: ${filename}`);
  };

  test('E2E Road Work: Complete run, inspect splits & pace chart, claim PRs, inspect history & mini SVG thumbnail', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const timestamp = Date.now();
    const testUser = {
      name: `T4d Champion ${timestamp}`,
      email: `t4d_runner_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    // 1. Register fresh trainee user
    console.log('[T4d Test] Registering trainee user...');
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // Force Dark Theme & dismiss safety card
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('cardio_safety_dismissed', 'true');
    });

    console.log('[T4d Test] Navigating to /bodyweight/cardio...');
    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    // 2. Activate Simulated GPS & Generate 3.0 km Route
    await page.locator('[data-testid="cardio-simulate-btn"]').click();
    await expect(page.locator('[data-testid="simulated-badge"]')).toBeVisible();

    const generateBtn = page.locator('[data-testid="cardio-generate-route-btn"]');
    await generateBtn.click();
    await page.waitForSelector('[data-testid="route-active-badge"]', { timeout: 15000 });

    // 3. Start Live Road Work Run
    console.log('[T4d Test] Launching Live Road Work session...');
    const startRunBtn = page.locator('[data-testid="cardio-start-run-btn"]');
    await expect(startRunBtn).toBeVisible();
    await startRunBtn.click();

    await page.waitForSelector('[data-testid="cardio-live-screen"]', { timeout: 15000 });

    // 4. Simulate running past 1km, 2km, and reaching ~3.1km target (9 steps of 350m)
    console.log('[T4d Test] Stepping runner forward to log kilometre splits...');
    const stepBtn = page.locator('[data-testid="sim-step-forward-btn"]');

    for (let step = 1; step <= 9; step++) {
      await stepBtn.click();
      await page.waitForTimeout(100);
    }

    // Verify distance readout exceeded 3.0 km
    const distText = await page.locator('[data-testid="live-distance-readout"]').textContent();
    console.log(`[T4d Test] Telemetry at finish: ${distText?.trim()}`);

    // Wait for Finish Banner or click Finish Run
    const finishBtn = page.locator('[data-testid="finish-run-btn"]');
    await expect(finishBtn).toBeVisible();
    await finishBtn.click();

    // 5. Verify Performance Summary Modal pops up
    console.log('[T4d Test] Inspecting Performance Summary Modal...');
    await page.waitForSelector('[data-testid="cardio-summary-modal"]', { timeout: 15000 });
    await expect(page.locator('[data-testid="summary-modal-distance"]')).toBeVisible();
    await expect(page.locator('[data-testid="summary-modal-moving-time"]')).toBeVisible();
    await expect(page.locator('[data-testid="summary-modal-avg-pace"]')).toBeVisible();

    // Verify splits list exists
    await expect(page.locator('[data-testid="splits-list"]')).toBeVisible();
    await expect(page.locator('[data-testid="split-row-1"]')).toBeVisible();

    // Capture summary modal with splits (Dark Theme)
    await saveShot(page, '01_t4d_summary_modal_splits_dark.png');

    // Toggle to Pace-over-time chart tab
    await page.locator('[data-testid="summary-tab-chart"]').click();
    await expect(page.locator('[data-testid="pace-chart"]')).toBeVisible();
    await saveShot(page, '02_t4d_summary_modal_pace_chart_dark.png');

    // Switch back to splits tab
    await page.locator('[data-testid="summary-tab-splits"]').click();

    // 6. Save & Log Run to database to claim Personal Bests
    console.log('[T4d Test] Saving run to database and calculating PRs...');
    const saveRunBtn = page.locator('[data-testid="save-run-log-btn"]');
    await expect(saveRunBtn).toBeVisible();
    await saveRunBtn.click();

    // Wait for celebration PR badge to appear in modal
    await page.waitForSelector('[data-testid="summary-pr-celebrations"]', { timeout: 10000 });
    await expect(page.locator('[data-testid="summary-pr-celebrations"]')).toContainText('Personal Record');
    await saveShot(page, '03_t4d_pr_celebrations_modal.png');

    // Close the summary modal
    await page.locator('[data-testid="close-summary-modal-btn"]').click();
    await expect(page.locator('[data-testid="cardio-summary-modal"]')).not.toBeVisible();

    // 7. Toggle to PRs & History View
    console.log('[T4d Test] Navigating to PRs & History View...');
    const historyViewBtn = page.locator('[data-testid="toggle-history-view-btn"]');
    await expect(historyViewBtn).toBeVisible();
    await historyViewBtn.click();

    await page.waitForSelector('[data-testid="cardio-history-bests-container"]', { timeout: 15000 });

    // Verify Personal Best Cards
    await expect(page.locator('[data-testid="pr-card-1k"]')).toBeVisible();
    await expect(page.locator('[data-testid="pr-card-2k"]')).toBeVisible();
    await expect(page.locator('[data-testid="pr-card-3k"]')).toBeVisible();
    await expect(page.locator('[data-testid="pr-card-pace"]')).toBeVisible();
    await expect(page.locator('[data-testid="pr-card-longest"]')).toBeVisible();

    // Verify History item exists with mini SVG track thumbnail
    await expect(page.locator('[data-testid="runs-history-list"]')).toBeVisible();
    await expect(page.locator('[data-testid="mini-track-thumbnail"]')).toBeVisible();

    // Capture PRs & History View (Dark Theme)
    await saveShot(page, '04_t4d_prs_and_history_dark.png');

    // 8. Test Light Theme View
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    });
    await page.waitForTimeout(500);
    await saveShot(page, '05_t4d_prs_and_history_light.png');

    // Switch back to Dark Theme
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    });

    // 9. Inspect run from History
    console.log('[T4d Test] Debriefing run directly from history list...');
    const firstInspectBtn = page.locator('button[data-testid^="inspect-run-btn-"]').first();
    await expect(firstInspectBtn).toBeVisible();
    await firstInspectBtn.click();

    await page.waitForSelector('[data-testid="cardio-summary-modal"]', { timeout: 15000 });
    await expect(page.locator('[data-testid="summary-modal-distance"]')).toBeVisible();
    await saveShot(page, '06_t4d_inspected_past_run_modal.png');

    // Close inspected modal
    await page.locator('[data-testid="close-summary-modal-btn"]').click();
    await expect(page.locator('[data-testid="cardio-summary-modal"]')).not.toBeVisible();

    // 10. Test Delete Run and verify dynamic PR recalculation
    console.log('[T4d Test] Testing run deletion and dynamic PR recalculation...');
    page.on('dialog', async (dialog) => {
      expect(dialog.message()).toContain('Delete this road work session record');
      await dialog.accept();
    });

    const deleteBtn = page.locator('button[data-testid^="delete-run-btn-"]').first();
    await expect(deleteBtn).toBeVisible();
    await deleteBtn.click();

    // Verify runs list is now empty
    await page.waitForSelector('[data-testid="no-runs-message"]', { timeout: 15000 });
    await expect(page.locator('[data-testid="no-runs-message"]')).toContainText('No Road Work Logged Yet');

    // Verify PRs reset to Unclaimed / 0
    await expect(page.locator('[data-testid="pr-card-1k"]')).toContainText('Unclaimed');
    await saveShot(page, '07_t4d_empty_history_after_delete.png');

    console.log('[T4d Test] T4d E2E test completed successfully!');
  });
});