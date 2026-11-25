import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('CH-8: Global Integration, Cross-Module Stats & Final Regression', () => {
  test('Verifies Dashboard habit auto-complete, cross-module stats consistency, and rating recalibration reset', async ({
    page,
  }) => {
    test.setTimeout(120000);

    const timestamp = Date.now();
    const testUser = {
      name: `CH8 Trainee ${timestamp}`,
      email: `ch8_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/ch8_verification');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/ch8'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      await page.screenshot({ path: p1, fullPage: true });
      fs.copyFileSync(p1, p2);
      console.log(`[CH-8 Verification] Saved ${name}`);
    };

    // 1. Register & Authenticate fresh user
    await page.setViewportSize({ width: 1920, height: 1080 });
    console.log('[CH-8 Verification] Registering fresh user:', testUser.email);
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // 2. Check Dashboard initial checklist status
    await page.waitForSelector('[data-testid="dashboard-checklist-chess"]', { timeout: 15000 });
    const chessChecklistBefore = page.locator('[data-testid="dashboard-checklist-chess"]');
    await expect(chessChecklistBefore).toBeVisible();

    // Verify it is NOT completed initially (should have circle icon or not have emerald highlight)
    const isCompletedInitial = await chessChecklistBefore.evaluate((el) =>
      el.classList.contains('bg-emerald-500/5')
    );
    expect(isCompletedInitial).toBe(false);

    // 3. Navigate to Chess Lab and play a quick Scholar's Mate match
    console.log('[CH-8 Verification] Navigating to Chess Lab...');
    await page.goto('/chess');
    await page.waitForSelector('.chess-lab', { timeout: 15000 });
    await page.waitForTimeout(600);

    // Start Crucible Match as White
    console.log('[CH-8 Verification] Starting Crucible Match as White...');
    await page.locator('button:has-text("Start Crucible Match")').click();
    await page.waitForSelector('.chess-board-wrap', { timeout: 10000 });
    await page.waitForTimeout(600);

    // Set up Scholar's Mate and play Qxf7#
    console.log('[CH-8 Verification] Setting up Scholar Mate and delivering checkmate...');
    await page.evaluate(() => {
      window.__chessTest.loadScholarsMate();
    });
    await page.waitForTimeout(500);

    const dropResult = await page.evaluate(() => {
      return window.__chessTest.dropPiece('h5', 'f7');
    });
    expect(dropResult).toBe(true);

    // Wait for match ended
    await page.waitForSelector('button:has-text("Review")', { timeout: 15000 });
    console.log('[CH-8 Verification] Match finished and recorded!');

    // 4. Return to Dashboard and assert habit auto-completion
    console.log('[CH-8 Verification] Navigating back to Dashboard to verify habit auto-complete...');
    await page.goto('/');
    await page.waitForSelector('[data-testid="dashboard-checklist-chess"]', { timeout: 15000 });

    // Expect the checklist item to be completed
    const chessChecklistAfter = page.locator('[data-testid="dashboard-checklist-chess"]');
    await expect(chessChecklistAfter).toHaveClass(/bg-emerald-500\/5/);
    await saveScreenshot('01_dashboard_habit_auto_completed.png');

    // 5. Navigate to Stats Page and verify cross-module consistency
    console.log('[CH-8 Verification] Navigating to Stats page (/stats)...');
    await page.goto('/stats');
    await page.waitForSelector('[data-testid="stats-chess-current-elo"]', { timeout: 20000 });

    const currentEloText = await page.locator('[data-testid="stats-chess-current-elo"]').textContent();
    const tacticsEloText = await page.locator('[data-testid="stats-chess-tactics-elo"]').textContent();
    const gamesPlayedText = await page.locator('[data-testid="stats-chess-games-played"]').textContent();
    const winRateText = await page.locator('[data-testid="stats-chess-win-rate"]').textContent();
    const masteredText = await page.locator('[data-testid="stats-chess-mastered"]').textContent();

    console.log('[CH-8 Verification] Stats Page Chess Lab Metrics:', {
      currentElo: currentEloText.trim().replace(/\s+/g, ' '),
      tacticsElo: tacticsEloText.trim().replace(/\s+/g, ' '),
      gamesPlayed: gamesPlayedText.trim().replace(/\s+/g, ' '),
      winRate: winRateText.trim().replace(/\s+/g, ' '),
      mastered: masteredText.trim().replace(/\s+/g, ' '),
    });

    // Check consistency: 1 game played, 100% win rate, tactics rating 400
    expect(gamesPlayedText).toContain('1');
    expect(winRateText).toContain('100%');
    expect(tacticsEloText).toContain('400');
    expect(masteredText).toContain('0 / 42');

    await saveScreenshot('02_stats_page_cross_module_consistency.png');

    // 6. Navigate to Chess Lab Profile tab and verify exact alignment
    console.log('[CH-8 Verification] Navigating to Chess Lab Profile tab...');
    await page.goto('/chess');
    await page.waitForSelector('.chess-lab', { timeout: 15000 });
    await page.locator('.chess-tab-btn:has-text("Profile")').click();
    await page.waitForSelector('[data-testid="profile-overview-card"]', { timeout: 15000 });

    const profileOverview = await page.locator('[data-testid="profile-overview-card"]').textContent();
    expect(profileOverview).toContain('Games Played');
    expect(profileOverview).toContain('100%');
    expect(profileOverview).toContain('0 / 42');

    await saveScreenshot('03_chess_profile_tab_numbers_aligned.png');

    // 7. Test Danger Zone Recalibration Reset
    console.log('[CH-8 Verification] Navigating to Settings to test Rating Recalibration Reset...');
    await page.goto('/settings');
    await page.waitForSelector('[data-testid="reset-chess-rating-btn"]', { timeout: 15000 });

    // Handle dialog
    page.on('dialog', async (dialog) => {
      console.log(`[CH-8 Verification] Dialog message: ${dialog.message()}`);
      await dialog.accept();
    });

    await page.locator('[data-testid="reset-chess-rating-btn"]').click();
    await page.waitForSelector('[data-testid="chess-reset-success-alert"]', { timeout: 15000 });
    await saveScreenshot('04_settings_recalibration_reset_success.png');

    // 8. Re-verify Chess Lab Profile after reset
    console.log('[CH-8 Verification] Checking Chess Lab Profile post-reset...');
    await page.goto('/chess');
    await page.waitForSelector('.chess-lab', { timeout: 15000 });
    await page.locator('.chess-tab-btn:has-text("Profile")').click();
    await page.waitForSelector('[data-testid="profile-overview-card"]', { timeout: 15000 });

    const postResetOverview = await page.locator('[data-testid="profile-overview-card"]').textContent();
    expect(postResetOverview).toContain('Games Played');
    expect(postResetOverview).toContain('0%');
    expect(postResetOverview).toContain('400');

    await saveScreenshot('05_chess_lab_clean_post_reset.png');
    console.log('[CH-8 Verification] CH-8 Global Integration & Cross-Module Stats verified completely!');
  });
});
