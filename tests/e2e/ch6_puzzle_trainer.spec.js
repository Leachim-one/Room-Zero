import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('CH-6: Interactive Puzzle Trainer & Spaced Repetition Verification', () => {
  test('Resolves D16: First viewport contains Hint, Skip, Solution, Streak, and Rating-Change panel', async ({ page }) => {
    test.setTimeout(120000);

    const timestamp = Date.now();
    const testUser = {
      name: `CH6 Trainee ${timestamp}`,
      email: `ch6_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/ch6_verification');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/ch6'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      await page.screenshot({ path: p1, fullPage: true });
      fs.copyFileSync(p1, p2);
      console.log(`[CH-6 Verification] Saved ${name}`);
    };

    // 1. Register & Authenticate at 1920x1080 Desktop
    await page.setViewportSize({ width: 1920, height: 1080 });
    console.log('[CH-6 Verification] Registering user:', testUser.email);
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // 2. Navigate to /chess
    await page.goto('/chess');
    await page.waitForSelector('.chess-lab', { timeout: 15000 });
    await page.waitForTimeout(1000);

    // 3. Switch to Puzzles Tab
    console.log('[CH-6 Verification] Switching to Puzzles tab...');
    await page.locator('button:has-text("Puzzles")').click();
    await page.waitForSelector('[data-testid="puzzle-status-line"]', { timeout: 20000 });
    await page.waitForTimeout(1000);

    // 4. D16 Verification Part A: Confirm all 5 elements exist and are visible in the FIRST VIEWPORT
    console.log('[CH-6 Verification] Verifying first viewport elements for D16...');
    const headerCard = page.locator('[data-testid="puzzle-header-card"]');
    const streakCounter = page.locator('[data-testid="puzzle-streak-counter"]');
    const ratingChangePanel = page.locator('[data-testid="puzzle-rating-change-panel"]');
    const hintBtn = page.locator('[data-testid="puzzle-hint-btn"]');
    const skipBtn = page.locator('[data-testid="puzzle-skip-btn"]');
    const solutionBtn = page.locator('[data-testid="puzzle-solution-btn"]');

    await expect(headerCard).toBeVisible();
    await expect(streakCounter).toBeVisible();
    await expect(ratingChangePanel).toBeVisible();
    await expect(hintBtn).toBeVisible();
    await expect(skipBtn).toBeVisible();
    await expect(solutionBtn).toBeVisible();

    // Verify element bounding boxes are within the 1080px viewport height (zero scrolling needed)
    const hintBox = await hintBtn.boundingBox();
    const streakBox = await streakCounter.boundingBox();
    const ratingPanelBox = await ratingChangePanel.boundingBox();

    console.log('[CH-6 Verification] Viewport BBoxes:', {
      streakTop: streakBox?.y,
      ratingPanelTop: ratingPanelBox?.y,
      hintBtnTop: hintBox?.y,
    });

    expect(hintBox?.y).toBeLessThan(1080);
    expect(streakBox?.y).toBeLessThan(1080);
    expect(ratingPanelBox?.y).toBeLessThan(1080);

    const initialStreak = await streakCounter.innerText();
    console.log(`[CH-6 Verification] Initial Streak Counter: "${initialStreak}"`);
    expect(initialStreak).toContain('0');

    await saveScreenshot('01_puzzles_first_viewport_controls_and_streak.png');

    // 5. Test Hint Button (Stage 1: Piece highlight, Stage 2: Arrow target)
    console.log('[CH-6 Verification] Testing Hint button stage 1...');
    await hintBtn.click();
    await page.waitForTimeout(400);

    const hintBanner = page.locator('[data-testid="puzzle-hint-banner"]');
    await expect(hintBanner).toBeVisible();
    const hintText1 = await hintBanner.innerText();
    console.log(`[CH-6 Verification] Hint stage 1 text: "${hintText1}"`);
    expect(hintText1.toLowerCase()).toContain('hint');

    console.log('[CH-6 Verification] Testing Hint button stage 2 (target arrow)...');
    await hintBtn.click();
    await page.waitForTimeout(400);
    const hintText2 = await hintBanner.innerText();
    console.log(`[CH-6 Verification] Hint stage 2 text: "${hintText2}"`);
    expect(hintText2.toLowerCase()).toContain('target');

    await saveScreenshot('02_puzzles_hint_piece_and_arrow_highlight.png');

    // 6. Test Solving & Streak Increment (+1)
    console.log('[CH-6 Verification] Solving puzzle via test hook...');
    const puzzleData = await page.evaluate(() => window.__puzzleTest.getPuzzle());
    const solutionMoves = puzzleData.solutionMoves;
    console.log('[CH-6 Verification] Solution moves:', solutionMoves);

    // Play all trainee moves in the solution line
    for (let i = 0; i < solutionMoves.length; i += 2) {
      const uci = solutionMoves[i];
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promo = uci[4] || undefined;
      console.log(`[CH-6 Verification] Playing trainee move ${from}-${to}...`);
      await page.evaluate(({ f, t, p }) => window.__puzzleTest.playMove(f, t, p), { f: from, t: to, p: promo });
      await page.waitForTimeout(600);
    }

    // Wait for solved card
    await page.waitForSelector('[data-testid="puzzle-solved-card"]', { timeout: 15000 });
    console.log('[CH-6 Verification] Puzzle Solved card appeared.');

    // Assert Streak incremented to 1
    await expect(page.locator('[data-testid="puzzle-streak-counter"]')).toContainText('1 in a row');
    console.log('[CH-6 Verification] Streak counter confirmed at 1 in a row.');

    // Assert Rating Change panel displays positive delta
    await expect(page.locator('[data-testid="puzzle-rating-change-panel"]')).toContainText('+');
    const ratingDeltaText = await page.locator('[data-testid="puzzle-rating-change-panel"]').innerText();
    console.log(`[CH-6 Verification] Rating Change panel text: "${ratingDeltaText}"`);

    await saveScreenshot('03_puzzles_solved_rating_delta_and_streak_increment.png');

    // 7. Test Next Puzzle & Surrender/Solution (Resets Streak to 0)
    console.log('[CH-6 Verification] Loading Next Puzzle...');
    await page.locator('[data-testid="puzzle-next-btn"]').click();
    await page.waitForSelector('[data-testid="puzzle-hint-btn"]:not([disabled])', { timeout: 15000 });
    await page.waitForTimeout(800);

    console.log('[CH-6 Verification] Surrendering new puzzle by clicking Solution...');
    await page.locator('[data-testid="puzzle-solution-btn"]').click();
    await page.waitForSelector('[data-testid="puzzle-failed-card"]', { timeout: 15000 });
    console.log('[CH-6 Verification] Failed / Surrendered card appeared.');

    // Assert Streak reset to 0
    await expect(page.locator('[data-testid="puzzle-streak-counter"]')).toContainText('0 in a row');
    console.log('[CH-6 Verification] Streak counter confirmed at 0 in a row upon surrender.');

    // Assert Rating Change panel displays negative delta
    await expect(page.locator('[data-testid="puzzle-rating-change-panel"]')).toContainText('-');
    const surrenderedDelta = await page.locator('[data-testid="puzzle-rating-change-panel"]').innerText();
    console.log(`[CH-6 Verification] Surrendered Delta panel: "${surrenderedDelta}"`);

    await saveScreenshot('04_puzzles_surrender_solution_revealed.png');

    // 8. Test Skip Button
    console.log('[CH-6 Verification] Testing Skip button on fresh puzzle...');
    await page.locator('button:has-text("Next")').click();
    await page.waitForSelector('[data-testid="puzzle-skip-btn"]:not([disabled])', { timeout: 15000 });
    await page.waitForTimeout(600);

    const puzzleBeforeSkip = await page.evaluate(() => window.__puzzleTest.getPuzzle().puzzleId);
    console.log(`[CH-6 Verification] Clicking Skip on puzzle ${puzzleBeforeSkip}...`);
    await page.locator('[data-testid="puzzle-skip-btn"]').click();
    await page.waitForFunction(
      (prevId) => {
        const p = window.__puzzleTest?.getPuzzle();
        return p && p.puzzleId && p.puzzleId !== prevId;
      },
      puzzleBeforeSkip,
      { timeout: 15000 }
    );
    const puzzleAfterSkip = await page.evaluate(() => window.__puzzleTest.getPuzzle().puzzleId);

    console.log(`[CH-6 Verification] Puzzle ID before skip: ${puzzleBeforeSkip}, after skip: ${puzzleAfterSkip}`);
    expect(puzzleAfterSkip).not.toBe(puzzleBeforeSkip);

    console.log('[CH-6 Verification] All Phase CH-6 verifications successfully passed!');
  });
});
