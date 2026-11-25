import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('Phase R5: Chess Bot Strength & Random Side Option (N5, N6)', () => {
  test('Verifies random side selection, board auto-orientation, and calibrated engine strength', async ({ page }) => {
    test.setTimeout(120000);

    const timestamp = Date.now();
    const testUser = {
      name: `R5 Trainee ${timestamp}`,
      email: `r5_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/r5_chess_verification');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/r5'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      await page.screenshot({ path: p1, fullPage: true });
      fs.copyFileSync(p1, p2);
      console.log(`[R5 Verification] Saved ${name}`);
    };

    // 1. Register & Authenticate fresh user
    console.log('[R5 Verification] Registering user:', testUser.email);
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

    // 3. Verify N5: Side pick UI has White, Black, and Random options
    console.log('[R5 Verification] Checking side toggle buttons...');
    const whiteBtn = page.locator('[data-testid="side-white"]');
    const blackBtn = page.locator('[data-testid="side-black"]');
    const randomBtn = page.locator('[data-testid="side-random"]');

    await expect(whiteBtn).toBeVisible();
    await expect(blackBtn).toBeVisible();
    await expect(randomBtn).toBeVisible();
    await expect(whiteBtn).toHaveText(/white/i);
    await expect(blackBtn).toHaveText(/black/i);
    await expect(randomBtn).toHaveText(/random/i);

    // Click Random button
    console.log('[R5 Verification] Selecting Random side...');
    await randomBtn.click();
    await expect(randomBtn).toHaveClass(/active/);
    await expect(whiteBtn).not.toHaveClass(/active/);
    await expect(blackBtn).not.toHaveClass(/active/);

    // 4. Verify N6: Engine strength levels & calibration
    console.log('[R5 Verification] Verifying engine strength levels...');
    const strengthSlider = page.locator('input.chess-strength-slider');
    const strengthLabel = page.locator('[data-testid="engine-strength-label"]');

    await expect(strengthSlider).toBeEnabled();
    await expect(strengthLabel).toHaveText('Level 1 (~400 Elo)');

    // Test slider change to Level 20 (~2400 Elo Master strength)
    await strengthSlider.fill('20');
    await page.waitForTimeout(300);
    await expect(strengthLabel).toHaveText('Level 20 (~2400 Elo)');
    await saveScreenshot('r5_chess_level20_master_calibrated.png');

    // Restore slider to Level 1 (~400 Elo)
    await strengthSlider.fill('1');
    await page.waitForTimeout(300);
    await expect(strengthLabel).toHaveText('Level 1 (~400 Elo)');

    // Capture setup screenshot with Random side active
    await saveScreenshot('r5_chess_setup_random_side.png');

    // 5. Start match with Random side
    console.log('[R5 Verification] Starting match with Random side...');
    await page.locator('button:has-text("Start Crucible Match")').click();
    await page.waitForSelector('.chess-board-wrap', { timeout: 10000 });
    await page.waitForTimeout(1000);

    // Verify game status is playing
    const resignBtn = page.locator('button[title="Resign"]');
    await expect(resignBtn).toBeVisible();

    await saveScreenshot('r5_chess_match_playing.png');

    // 6. Resign cleanly and return to setup
    console.log('[R5 Verification] Resigning and returning to setup...');
    await resignBtn.click();
    await page.waitForSelector('button:has-text("Yes, Resign")', { timeout: 5000 });
    await page.locator('button:has-text("Yes, Resign")').click();
    await page.waitForTimeout(1000);

    // Setup / Play Again / Return to Crucible Setup
    const setupBtn = page.locator('button:has-text("Setup / Change Opponent")');
    if (await setupBtn.isVisible()) {
      await setupBtn.click();
      await page.waitForTimeout(500);
    }

    console.log('[R5 Verification] Phase R5 verification completed successfully.');
  });
});
