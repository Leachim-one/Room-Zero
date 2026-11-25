import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('CH-4: Move Classification & CAPS2 Accuracy Pipeline Verification', () => {
  test('Resolves D10 (Contradictory Engine Best on Best moves) and D11 (Mated Engine 98% accuracy & 0.0 eval)', async ({ page }) => {
    test.setTimeout(120000);

    const timestamp = Date.now();
    const testUser = {
      name: `CH4 Trainee ${timestamp}`,
      email: `ch4_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/ch4_verification');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/ch4'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      await page.screenshot({ path: p1, fullPage: true });
      fs.copyFileSync(p1, p2);
      console.log(`[CH-4 Verification] Saved ${name}`);
    };

    // 1. Register & Authenticate at 1920x1080 Desktop
    await page.setViewportSize({ width: 1920, height: 1080 });
    console.log('[CH-4 Verification] Registering user:', testUser.email);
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

    // 3. Start Crucible Match as White
    console.log('[CH-4 Verification] Starting Crucible Match as White...');
    await page.locator('button:has-text("Start Crucible Match")').click();
    await page.waitForSelector('.chess-board-wrap', { timeout: 10000 });
    await page.waitForTimeout(600);

    // 4. Set up Scholar Mate critical position via test hook
    console.log('[CH-4 Verification] Loading critical position (Scholar Mate setup)...');
    await page.evaluate(() => {
      window.__chessTest.loadScholarsMate();
    });
    await page.waitForTimeout(500);

    // 5. White plays Qxf7# (Queen from h5 to f7) delivering checkmate
    console.log('[CH-4 Verification] Playing Qxf7# delivering checkmate...');
    const dropResult = await page.evaluate(() => {
      return window.__chessTest.dropPiece('h5', 'f7');
    });
    expect(dropResult).toBe(true);

    // 6. Assert game ended in checkmate and Review button is available
    await page.waitForSelector('button:has-text("Review")', { timeout: 10000 });
    console.log('[CH-4 Verification] Checkmate confirmed. Match ended.');
    await saveScreenshot('01_match_checkmate_ended_review_ready.png');

    // 7. Click Review to launch Stockfish depth 14 analysis pipeline
    console.log('[CH-4 Verification] Launching Stockfish full game analysis...');
    await page.locator('button:has-text("Review")').click();

    // 8. Wait for analysis to complete and Review Modal to appear
    await page.waitForSelector('.chess-review-modal', { timeout: 75000 });
    console.log('[CH-4 Verification] Review modal opened. Verifying accuracy metrics...');
    await page.waitForTimeout(1000);
    await saveScreenshot('02_review_modal_accuracy_and_eval.png');

    // 9. D11 Verification: CAPS2 Honest Accuracy
    const whiteAccText = await page.locator('[data-testid="accuracy-white"]').innerText();
    const blackAccText = await page.locator('[data-testid="accuracy-black"]').innerText();
    const whiteAcc = parseFloat(whiteAccText);
    const blackAcc = parseFloat(blackAccText);

    console.log(`[CH-4 Verification] White Accuracy: ${whiteAcc}%, Black Accuracy: ${blackAcc}%`);

    // D11 Verification: CAPS2 Honest Accuracy (neither side is the fake 98% placeholder)
    expect(whiteAcc).toBeLessThan(95);
    expect(blackAcc).toBeLessThan(95);
    expect(whiteAcc).toBeGreaterThan(0);
    expect(blackAcc).toBeGreaterThan(0);
    expect(whiteAcc).not.toBe(98);
    expect(blackAcc).not.toBe(98);

    // 10. D11 Verification: Checkmate Evaluation display (NOT 0.0)
    // Navigate to the final move (move 4, step 7)
    await page.locator('button[title*="Last move"]').click();
    await page.waitForTimeout(500);

    const evalDisplay = await page.locator('[data-testid="current-eval-display"]').innerText();
    console.log(`[CH-4 Verification] Final move evaluation display: "${evalDisplay}"`);
    // Must show mate (+M1) or high winning eval, definitely NOT '0.0'
    expect(evalDisplay).not.toBe('0.0');
    expect(evalDisplay.includes('+M') || parseFloat(evalDisplay) > 50).toBe(true);
    await saveScreenshot('03_review_final_move_checkmate_eval.png');

    // 11. D10 Verification: No Contradictory "Engine Best" on "Best" moves
    // On the final move (Qxf7#), it was the engine's best move
    const bestBadge = page.locator('span:has-text("★ Best")');
    await expect(bestBadge).toBeVisible();

    // The contradictory engine best card must NOT exist when move is Best!
    const engineBestCard = page.locator('[data-testid="engine-best-card"]');
    await expect(engineBestCard).toHaveCount(0);
    console.log('[CH-4 Verification] Verified: "★ Best" move card has NO contradictory Engine Best line.');
    await saveScreenshot('04_review_best_move_no_contradiction.png');

    // 12. Step back to move 3 (Black's blunder: Nf6)
    // Navigate backwards 1 step
    await page.locator('button[title*="Previous move"]').click();
    await page.waitForTimeout(500);

    // Black's move was a blunder (or mistake)
    const blunderBadge = page.locator('span:has-text("Blunder"), span:has-text("Mistake")');
    await expect(blunderBadge).toBeVisible();

    // On a blunder, the Engine Best suggestion SHOULD appear suggesting the correct defense!
    await expect(engineBestCard).toBeVisible();
    const suggestionText = await engineBestCard.innerText();
    console.log(`[CH-4 Verification] Blunder correctly shows suggestion: ${suggestionText}`);
    await saveScreenshot('05_review_blunder_engine_suggestion.png');

    console.log('[CH-4 Verification] Phase CH-4 successfully verified! All checks passed.');
  });
});
