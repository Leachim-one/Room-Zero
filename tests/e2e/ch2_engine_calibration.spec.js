import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('CH-2: Engine Calibration & Steady Strength Verification', () => {
  test('Validates steady fixed engine strength default, no debug lines/sandbox, takebacks in unrated only', async ({ page }) => {
    test.setTimeout(120000);

    const timestamp = Date.now();
    const testUser = {
      name: `CH2 Trainee ${timestamp}`,
      email: `ch2_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/ch2_verification');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/ch2'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      await page.screenshot({ path: p1, fullPage: true });
      fs.copyFileSync(p1, p2);
      console.log(`[CH-2 Verification] Saved ${name}`);
    };

    // 1. Register & Authenticate fresh user
    console.log('[CH-2 Verification] Registering user:', testUser.email);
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

    // 3. Verify D4: Steady fixed engine strength by default
    const adaptiveCheckbox = page.locator('label.chess-adaptive-row:has-text("Adaptive opponent") input[type="checkbox"]');
    await expect(adaptiveCheckbox).not.toBeChecked();

    const strengthSlider = page.locator('input.chess-strength-slider');
    await expect(strengthSlider).toBeEnabled();
    await expect(strengthSlider).toHaveValue('1');

    // Verify strength label & opponent bar show Level 1 (~400 Elo)
    const strengthLabel = page.locator('[data-testid="engine-strength-label"]');
    await expect(strengthLabel).toHaveText('Level 1 (~400 Elo)');

    // 4. Verify D5: No raw debug telemetry line in standard UI
    const debugLine = page.locator('[data-testid="engine-debug-line"]');
    await expect(debugLine).toHaveCount(0);

    // 5. Verify D7: No Promotion Sandbox DEV cards in standard UI
    const devSandbox = page.locator('[data-testid="dev-promotion-sandbox"]');
    const devSandboxSetup = page.locator('[data-testid="dev-promotion-sandbox-setup"]');
    await expect(devSandbox).toHaveCount(0);
    await expect(devSandboxSetup).toHaveCount(0);

    // 6. Verify D6 Part 1: No pass-and-play rotate checkbox in engine match setup
    const rotateRow = page.locator('label.chess-adaptive-row:has-text("Rotate board every move")');
    await expect(rotateRow).toHaveCount(0);

    // 7. Verify D6 Part 2: Takebacks disabled in rated time control (10+0 Rapid)
    const takebackCheckbox = page.locator('label.chess-adaptive-row:has-text("Allow takebacks") input[type="checkbox"]');
    await expect(takebackCheckbox).toBeDisabled();
    const takebackRow = page.locator('label.chess-adaptive-row:has-text("Allow takebacks")');
    await expect(takebackRow).toContainText('Disabled in rated matches');

    await saveScreenshot('01_engine_setup_clean_steady.png');

    // 8. Select "Unlimited" (unrated match) and verify takebacks become enabled
    console.log('[CH-2 Verification] Switching to Unlimited time control...');
    const unlimitedBtn = page.locator('button.chess-tc-btn:has-text("unlimited")');
    await unlimitedBtn.click();
    await page.waitForTimeout(300);

    await expect(takebackCheckbox).toBeEnabled();
    await expect(takebackRow).toContainText('Unrated only');
    await saveScreenshot('02_unrated_takebacks_enabled.png');

    // Switch back to 10+0 Rapid
    const rapidBtn = page.locator('button.chess-tc-btn:has-text("10+0")');
    await rapidBtn.click();
    await page.waitForTimeout(300);
    await expect(takebackCheckbox).toBeDisabled();

    // 9. Adjust engine slider to Level 5 (~800 Elo) and verify steady persistence
    console.log('[CH-2 Verification] Changing slider to Level 5...');
    await strengthSlider.fill('5');
    await page.waitForTimeout(300);
    await expect(strengthLabel).toHaveText('Level 5 (~800 Elo)');
    await saveScreenshot('03_steady_strength_slider_level5.png');

    // 10. Opt in to Adaptive mode explicitly
    console.log('[CH-2 Verification] Opting in to Adaptive mode...');
    await adaptiveCheckbox.check();
    await page.waitForTimeout(300);
    await expect(adaptiveCheckbox).toBeChecked();
    await expect(strengthSlider).toBeDisabled();
    // In adaptive mode, it matches active rating (400 Elo -> Level 1) with Adaptive badge
    const adaptiveBadge = page.locator('.chess-adaptive-badge');
    await expect(adaptiveBadge).toBeVisible();
    await expect(adaptiveBadge).toHaveText(/adaptive/i);
    await saveScreenshot('04_adaptive_mode_opt_in.png');

    // 11. Toggle Adaptive mode OFF and verify Level 5 is restored and steady
    console.log('[CH-2 Verification] Toggling Adaptive mode OFF...');
    await adaptiveCheckbox.uncheck();
    await page.waitForTimeout(300);
    await expect(strengthSlider).toBeEnabled();
    await expect(strengthSlider).toHaveValue('5');
    await expect(strengthLabel).toHaveText('Level 5 (~800 Elo)');
    await saveScreenshot('05_steady_strength_restored.png');

    // 12. Start Crucible Match in rated 10+0 and verify Takeback button is NOT rendered
    console.log('[CH-2 Verification] Starting Crucible Match...');
    await page.locator('button:has-text("Start Crucible Match")').click();
    await page.waitForSelector('.chess-board-wrap', { timeout: 10000 });
    await page.waitForTimeout(500);

    // Verify Takeback button is absent in rated game
    const takebackButton = page.locator('button[title*="Takeback"]');
    await expect(takebackButton).toHaveCount(0);
    await saveScreenshot('06_match_playing_no_takebacks.png');

    // 13. Resign match cleanly
    console.log('[CH-2 Verification] Resigning match...');
    await page.locator('button[title="Resign"]').first().click();
    await page.waitForSelector('button:has-text("Yes, Resign")', { timeout: 5000 });
    await page.locator('button:has-text("Yes, Resign")').click();
    await page.waitForTimeout(1000);

    await saveScreenshot('07_match_resigned_clean.png');
    console.log('[CH-2 Verification] All verifications passed successfully!');
  });
});
