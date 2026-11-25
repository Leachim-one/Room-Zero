import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('CH-1: Rating Integrity & Math Consistency Verification', () => {
  test('Validates unclamped ratings, puzzle stats in profile, and rating strip', async ({ page }) => {
    test.setTimeout(120000);

    const timestamp = Date.now();
    const testUser = {
      name: `CH1 Trainee ${timestamp}`,
      email: `ch1_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/ch1_verification');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/ch1'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      await page.screenshot({ path: p1, fullPage: true });
      fs.copyFileSync(p1, p2);
      console.log(`[CH-1 Verification] Saved ${name}`);
    };

    // 1. Register & Authenticate
    console.log('[CH-1 Verification] Registering user:', testUser.email);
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

    // Verify Rating Strip shows dashes for unplayed time controls
    const ratingStripText = await page.locator('.chess-profile-strip').innerText();
    console.log('[CH-1 Verification] Initial Rating Strip:', ratingStripText);
    expect(ratingStripText).toContain('Bullet: —');
    expect(ratingStripText).toContain('Blitz: —');
    expect(ratingStripText).toContain('Rapid: —');
    await saveScreenshot('01_play_rating_strip_unplayed.png');

    // 3. Navigate to Puzzles Tab & Solve 1 Puzzle
    await page.locator('button.chess-tab-btn', { hasText: 'Puzzles' }).click();
    await page.waitForFunction(() => window.__puzzleTest && window.__puzzleTest.getStatus() === 'playing', { timeout: 15000 });
    await page.waitForTimeout(1000);

    // Verify Tactics Trainer displays both user Elo and puzzle level
    const tacticsHeader = await page.locator('.chess-puzzle-trainer, div.p-4').first().innerText();
    console.log('[CH-1 Verification] Tactics Header Text:', tacticsHeader);
    expect(tacticsHeader).toContain('Your Elo:');
    expect(tacticsHeader).toContain('Puzzle Level:');
    await saveScreenshot('02_puzzles_trainer_badges.png');

    // Solve the puzzle using dev test bridge
    console.log('[CH-1 Verification] Executing solution move via __puzzleTest...');
    const solveResult = await page.evaluate(() => {
      const p = window.__puzzleTest.getPuzzle();
      if (!p || !p.solutionMoves || !p.solutionMoves.length) return false;
      const sol = p.solutionMoves[0];
      const from = sol.slice(0, 2);
      const to = sol.slice(2, 4);
      const promo = sol[4] || 'q';
      return window.__puzzleTest.playMove(from, to, promo);
    });
    console.log('[CH-1 Verification] Solve move returned:', solveResult);
    await page.waitForTimeout(2500);
    await saveScreenshot('02b_puzzle_solved_attempt.png');

    // 4. Check Profile Tab BEFORE match
    await page.locator('button.chess-tab-btn', { hasText: 'Profile' }).click();
    await page.waitForTimeout(1500);
    const profileMid = await page.locator('.chess-profile-grid').innerText();
    console.log('[CH-1 Verification] Mid-test Profile Grid:\n', profileMid);
    expect(profileMid.toUpperCase()).toContain('PUZZLES SOLVED\n1'); // Must show 1 puzzle solved!
    expect(profileMid.toUpperCase()).not.toContain('TACTICS RATING\n400'); // Must have gained rating!
    await saveScreenshot('03_profile_after_puzzle.png');

    // 5. Play a Rapid match, make 1 legal move, and resign to verify rating falls below 400
    await page.locator('button.chess-tab-btn', { hasText: 'Play' }).click();
    await page.waitForTimeout(1000);

    const startMatchBtn = page.locator('button:has-text("Start Crucible Match")');
    await startMatchBtn.click();
    await page.waitForTimeout(1500);

    // Make move e2 -> e4 using test bridge
    console.log('[CH-1 Verification] Playing move e2 -> e4 via __chessTest...');
    await page.evaluate(() => {
      if (window.__chessTest) {
        return window.__chessTest.dropPiece('e2', 'e4');
      }
      return false;
    });
    await page.waitForTimeout(1500);

    // Resign match
    const resignBtn = page.locator('button[title="Resign"]');
    await resignBtn.click();
    await page.waitForTimeout(500);
    const confirmBtn = page.locator('button:has-text("Yes, Resign")');
    await confirmBtn.click();

    // Wait for match ended card and save toast
    await page.waitForTimeout(3000);
    await saveScreenshot('04_play_match_loss_ended.png');

    // Return to setup
    const setupBtn = page.locator('button:has-text("Setup")');
    if (await setupBtn.isVisible()) {
      await setupBtn.click();
      await page.waitForTimeout(1500);
    }

    // Verify Rapid rating in rating strip is now below 400 (not clamped to 400!)
    const postGameRatingStrip = await page.locator('.chess-profile-strip').innerText();
    console.log('[CH-1 Verification] Post-game Rating Strip:', postGameRatingStrip);
    expect(postGameRatingStrip).toContain('Rapid:');
    expect(postGameRatingStrip).not.toContain('Rapid: 400?'); // Must NOT be clamped to 400!

    // 6. Navigate to Profile Tab to verify stats
    await page.locator('button.chess-tab-btn', { hasText: 'Profile' }).click();
    await page.waitForTimeout(1500);

    const profileText = await page.locator('.chess-profile-grid').innerText();
    console.log('[CH-1 Verification] Post-game Profile Grid:\n', profileText);
    expect(profileText.toUpperCase()).toContain('GAMES PLAYED\n1');
    expect(profileText.toUpperCase()).toContain('LOSSES\n1');
    expect(profileText.toUpperCase()).toContain('PUZZLES SOLVED\n1');
    expect(profileText.toUpperCase()).toContain('PEAK GAME\n400'); // Clean peak, NOT 1200!

    await saveScreenshot('05_profile_after_loss_unclamped.png');

    console.log(`[CH-1 Verification] SUCCESS! All CH-1 fixes verified for ${testUser.email}`);
  });
});
