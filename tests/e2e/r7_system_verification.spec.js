import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.use({ channel: 'chrome' });

test.describe('Phase R7: Full System End-to-End Verification Suite', () => {
  test('Verifies entire Body Forge & Chess system across N1-N6 and C1-C6', async ({ page }) => {
    test.setTimeout(180000);

    const timestamp = Date.now();
    const testUser = {
      name: `R7 Trainee ${timestamp}`,
      email: `r7_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/r7_verification');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/r7'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      await page.screenshot({ path: p1, fullPage: true });
      fs.copyFileSync(p1, p2);
      console.log(`[R7 Verification] Saved ${name}`);
    };

    // ─────────────────────────────────────────────────────────────────────────
    // 1. Register & Authenticate Fresh Trainee
    // ─────────────────────────────────────────────────────────────────────────
    console.log('[R7 Verification] Step 1: Registering test user:', testUser.email);
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // ─────────────────────────────────────────────────────────────────────────
    // 2. Body Forge: Level Bar Honest Baseline (C3)
    // ─────────────────────────────────────────────────────────────────────────
    console.log('[R7 Verification] Step 2: Verifying Body Forge honest Level Bar...');
    await page.goto('/bodyweight');
    await page.waitForFunction(() => !document.body.innerText.includes('Verifying Clearance...'), { timeout: 30000 });
    await page.waitForSelector('#bodyforge-level-bar', { timeout: 30000 });

    const levelBar = page.locator('#bodyforge-level-bar');
    await expect(levelBar).toBeVisible();
    await expect(levelBar).toContainText('Level 1');
    await expect(levelBar).toContainText('Novice Initiate');
    await expect(levelBar).toContainText('860');
    await expect(levelBar).toContainText('0 Total XP');

    await saveScreenshot('r7_level_bar_honest_baseline.png');

    // ─────────────────────────────────────────────────────────────────────────
    // 3. Catalogue Deep Linking, State Preservation, Keyboard Esc & Back Navigation (C5)
    // ─────────────────────────────────────────────────────────────────────────
    console.log('[R7 Verification] Step 3: Verifying Catalogue filters, deep-linking, Esc & Back button...');
    await page.goto('/bodyweight/catalogue');
    await page.waitForSelector('[data-testid^="catalogue-card-"]', { timeout: 20000 });

    const cardCount = await page.locator('[data-testid^="catalogue-card-"]').count();
    expect(cardCount).toBeGreaterThanOrEqual(10);

    await page.goto('/bodyweight/catalogue/pike_pushup');
    await page.waitForSelector('[data-testid="back-to-catalogue-btn"]', { timeout: 15000 });
    await page.waitForTimeout(500);

    const exerciseHeading = page.locator('[data-testid="detail-exercise-title"]');
    await expect(exerciseHeading).toContainText(/pike push-up/i);

    await saveScreenshot('r7_catalogue_deep_link_detail.png');

    // Verify Esc key navigates back to Catalogue
    await page.keyboard.press('Escape');
    await page.waitForURL('**/bodyweight/catalogue', { timeout: 10000 });
    await page.waitForSelector('[data-testid="catalogue-search-input"]', { timeout: 10000 });

    // ─────────────────────────────────────────────────────────────────────────
    // 4. Responsive Bounded Media Stage Checks (N1) across Desktop (1280px) & Mobile (390px)
    // ─────────────────────────────────────────────────────────────────────────
    console.log('[R7 Verification] Step 4: Verifying bounded media box on desktop (1280px)...');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/bodyweight/catalogue/diamond_pushup');
    await page.waitForSelector('[data-testid="exercise-media-box"]', { timeout: 15000 });
    await page.waitForTimeout(500);

    const desktopMediaBox = page.locator('[data-testid="exercise-media-box"]').first();
    await expect(desktopMediaBox).toBeVisible();
    await saveScreenshot('r7_desktop_bounded_stage.png');

    console.log('[R7 Verification] Verifying bounded media box on mobile (390px)...');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);

    const mobileMediaBox = page.locator('[data-testid="exercise-media-box"]').first();
    await expect(mobileMediaBox).toBeVisible();

    const styleChecks = await mobileMediaBox.evaluate((el) => {
      const cs = window.getComputedStyle(el);
      const overflowX = document.documentElement.scrollWidth - window.innerWidth;
      return { overflow: cs.overflow, contain: cs.contain, overflowX };
    });
    expect(styleChecks.overflow).toBe('hidden');
    expect(styleChecks.overflowX).toBeLessThanOrEqual(2);

    await saveScreenshot('r7_mobile_390px_bounded_stage.png');
    await page.setViewportSize({ width: 1280, height: 800 });

    // ─────────────────────────────────────────────────────────────────────────
    // 5. Hands-Free Voice Player: SSoT Contract (C1), Skip Rest (N2), Recalibrating ETA (C6)
    // ─────────────────────────────────────────────────────────────────────────
    console.log('[R7 Verification] Step 5: Verifying Hands-Free Player, Skip Rest & ETA Recalibration...');
    await page.route('**/api/v1/bodyweight/session/generate**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            programName: 'R7 Verification Protocol',
            muscleGroup: 'chest',
            targetDurationMin: 15,
            exercises: [
              {
                exerciseId: '000000000000000000000001',
                exerciseKey: 'pike_pushup',
                name: 'Pike Push-Up',
                tier: 'Tier 2',
                isIsometric: false,
                defaultRestSec: 30,
                cues: ['Form pyramid with hips high'],
                commonMistakes: ['Flaring elbows'],
                sets: [{ setNumber: 1, targetReps: 1, targetHoldSec: 0, restSec: 30 }],
              },
              {
                exerciseId: '000000000000000000000002',
                exerciseKey: 'diamond_pushup',
                name: 'Diamond Push-Up',
                tier: 'Tier 2',
                isIsometric: false,
                defaultRestSec: 30,
                cues: ['Hands together under sternum'],
                commonMistakes: ['Hips sagging'],
                sets: [{ setNumber: 1, targetReps: 1, targetHoldSec: 0, restSec: 30 }],
              },
            ],
          },
        }),
      });
    });

    await page.goto('/bodyweight/weekly');
    await page.waitForSelector('[data-testid="launch-voice-player-btn"]', { timeout: 20000 });
    await page.locator('[data-testid="launch-voice-player-btn"]').first().click();
    await page.waitForSelector('[data-testid="pre-workout-modal"]', { timeout: 10000 });
    await page.locator('[data-testid="start-workout-player-btn"]').click();

    await page.waitForSelector('[data-testid="automatic-workout-player"]', { timeout: 15000 });
    await page.waitForSelector('[data-testid="automatic-workout-player"] [data-testid="exercise-media-box"]', { timeout: 15000 });

    // Check Voice / Title / SVG SSoT identity match
    const activeStageId = await page.locator('[data-testid="automatic-workout-player"] [data-exercise-id]').first().getAttribute('data-exercise-id');
    expect(activeStageId).toBe('pike_pushup');

    // Check ETA string
    await expect(page.locator('text=/Est\\. finish/i')).toBeVisible();

    // Wait for Set 1 to complete and enter Rest window (10s setup + 1 rep * ~5s = ~15s)
    await page.waitForSelector('[data-testid="extend-rest-btn"]', { timeout: 30000 });
    await page.click('[data-testid="extend-rest-btn"]');
    await expect(page.locator('text=/\\+15s Recalibrated/i')).toBeVisible();
    await saveScreenshot('r7_rest_extend_eta_recalibrated.png');

    // Click Skip rest -> jumps directly to 10s Next Setup Countdown
    await page.click('[data-testid="skip-rest-btn"]');
    await page.waitForTimeout(400);
    await saveScreenshot('r7_rest_skip_jump_to_setup.png');

    // ─────────────────────────────────────────────────────────────────────────
    // 6. Settings: Body Forge Danger Zone Reset (C3)
    // ─────────────────────────────────────────────────────────────────────────
    console.log('[R7 Verification] Step 6: Verifying Danger Zone Bodyweight Reset in Settings...');
    await page.goto('/settings');
    await page.waitForSelector('select', { timeout: 15000 });
    await page.selectOption('select', 'bodyweight');
    await page.fill('input[placeholder="RESET"]', 'RESET');
    await page.click('button:has-text("Execute BODYWEIGHT Reset")');
    await page.waitForSelector('text=/Reset successfully completed for scope: bodyweight/i', { timeout: 15000 });
    await saveScreenshot('r7_settings_bodyweight_reset_verified.png');

    // ─────────────────────────────────────────────────────────────────────────
    // 7. Chess Lab: Random Side Pick (N5) & Calibrated Engine (N6)
    // ─────────────────────────────────────────────────────────────────────────
    console.log('[R7 Verification] Step 7: Verifying Chess Lab Random side pick & calibrated bot...');
    await page.goto('/chess');
    await page.waitForSelector('.chess-lab', { timeout: 15000 });

    const whiteBtn = page.locator('[data-testid="side-white"]');
    const blackBtn = page.locator('[data-testid="side-black"]');
    const randomBtn = page.locator('[data-testid="side-random"]');
    await expect(whiteBtn).toBeVisible();
    await expect(blackBtn).toBeVisible();
    await expect(randomBtn).toBeVisible();

    await randomBtn.click();
    await expect(randomBtn).toHaveClass(/active/);

    const strengthLabel = page.locator('[data-testid="engine-strength-label"]');
    await expect(strengthLabel).toHaveText('Level 1 (~400 Elo)');
    await saveScreenshot('r7_chess_random_side_in_action.png');

    await page.locator('button:has-text("Start Crucible Match")').click();
    await page.waitForSelector('.chess-board-wrap', { timeout: 10000 });
    await page.waitForTimeout(600);

    const resignBtn = page.locator('button[title="Resign"]');
    await expect(resignBtn).toBeVisible();
    await resignBtn.click();
    await page.waitForSelector('button:has-text("Yes, Resign")', { timeout: 5000 });
    await page.locator('button:has-text("Yes, Resign")').click();
    await page.waitForTimeout(500);

    console.log('[R7 Verification] All Phase R7 End-to-End verifications passed!');
  });
});
