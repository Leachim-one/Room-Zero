import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('CH-3: Focus Mode & Board Layout Optimization Verification', () => {
  test('Validates starting FEN on preview board, prominent board sizing, and zero-scroll in focus mode', async ({ page }) => {
    test.setTimeout(120000);

    const timestamp = Date.now();
    const testUser = {
      name: `CH3 Trainee ${timestamp}`,
      email: `ch3_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/ch3_verification');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/ch3'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      await page.screenshot({ path: p1, fullPage: true });
      fs.copyFileSync(p1, p2);
      console.log(`[CH-3 Verification] Saved ${name}`);
    };

    // 1. Register & Authenticate at 1920x1080 Desktop
    await page.setViewportSize({ width: 1920, height: 1080 });
    console.log('[CH-3 Verification] Registering user at 1920x1080:', testUser.email);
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

    // 3. Verify D8: Initial Preview Board displays Starting Position (White pawn on e2, Black pawn on d7)
    console.log('[CH-3 Verification] Checking initial setup board FEN & sizing...');
    const previewBoardWrap = page.locator('.chess-board-col .chess-board-wrap');
    const previewBox = await previewBoardWrap.boundingBox();
    console.log(`[CH-3 Verification] Desktop Setup Preview Board size: ${previewBox.width}x${previewBox.height}`);
    expect(previewBox.width).toBeGreaterThanOrEqual(500); // 540px calibrated, NOT tiny 420px!

    // Verify pieces on e2 and d7 (standard starting position)
    const e2Piece = page.locator('[data-square="e2"] [data-piece]');
    const e4Piece = page.locator('[data-square="e4"] [data-piece]');
    await expect(e2Piece).toBeVisible();
    await expect(e4Piece).toHaveCount(0); // e4 is empty!
    await saveScreenshot('01_desktop_setup_starting_position_540px.png');

    // 4. Verify D15 Part 2: In-Game Focus Mode on Desktop (1920x1080)
    console.log('[CH-3 Verification] Starting match in Focus Mode at 1920x1080...');
    await page.locator('button:has-text("Start Crucible Match")').click();
    await page.waitForSelector('.chess-board-wrap', { timeout: 10000 });
    await page.waitForTimeout(600);

    // In focus mode, board container expands to largest square fitting viewport
    const gameBoardWrap = page.locator('.chess-focused-board-col .chess-board-wrap');
    const gameBox = await gameBoardWrap.boundingBox();
    console.log(`[CH-3 Verification] Focus Mode Board size at 1920x1080: ${gameBox.width}x${gameBox.height}`);
    expect(gameBox.width).toBeGreaterThanOrEqual(700);

    // Check zero page scrollbar in focus mode
    const scrollInfo = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight,
    }));
    console.log('[CH-3 Verification] Focus Mode scroll info (1920x1080):', scrollInfo);
    expect(scrollInfo.scrollWidth).toBeLessThanOrEqual(scrollInfo.clientWidth + 2);
    expect(scrollInfo.scrollHeight).toBeLessThanOrEqual(scrollInfo.clientHeight + 2);
    await saveScreenshot('02_desktop_focus_mode_large_board.png');

    // 5. Play moves e2->e4 and d7->d6 to simulate a mid-game position, then resign and return to Setup
    console.log('[CH-3 Verification] Making moves e2-e4 to test stale state prevention...');
    await page.evaluate(() => {
      window.__chessTest.dropPiece('e2', 'e4');
    });
    await page.waitForTimeout(1000);

    // Resign match
    await page.locator('button[title="Resign"]').first().click();
    await page.waitForSelector('button:has-text("Yes, Resign")', { timeout: 5000 });
    await page.locator('button:has-text("Yes, Resign")').click();
    await page.waitForTimeout(800);
    await saveScreenshot('03_match_ended_midgame_result.png');

    // Click "Setup" to return to pre-game screen
    console.log('[CH-3 Verification] Returning to Setup to verify FEN reset...');
    await page.locator('button:has-text("Setup")').first().click();
    await page.waitForSelector('button:has-text("Start Crucible Match")', { timeout: 5000 });
    await page.waitForTimeout(500);

    // CRITICAL D8 ASSERTION: Preview board MUST show starting position (e2 filled, e4 empty!)
    const e2AfterSetup = page.locator('[data-square="e2"] [data-piece]');
    const e4AfterSetup = page.locator('[data-square="e4"] [data-piece]');
    await expect(e2AfterSetup).toBeVisible();
    await expect(e4AfterSetup).toHaveCount(0); // e4 is NOT left over!
    await saveScreenshot('04_desktop_setup_reset_to_start_fen.png');

    // 6. Test Tablet Viewport (768x1024)
    console.log('[CH-3 Verification] Testing Tablet layout (768x1024)...');
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(500);
    const tabletBox = await page.locator('.chess-board-col .chess-board-wrap').boundingBox();
    console.log(`[CH-3 Verification] Tablet Setup Board size: ${tabletBox.width}x${tabletBox.height}`);
    expect(tabletBox.width).toBeGreaterThanOrEqual(440);
    await saveScreenshot('05_tablet_setup_768x1024.png');

    // 7. Test Mobile Viewport (390x844)
    console.log('[CH-3 Verification] Testing Mobile layout (390x844)...');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    const mobileBox = await page.locator('.chess-board-col .chess-board-wrap').boundingBox();
    console.log(`[CH-3 Verification] Mobile Setup Board size: ${mobileBox.width}x${mobileBox.height}`);
    expect(mobileBox.width).toBeGreaterThanOrEqual(320);
    await saveScreenshot('06_mobile_setup_390x844.png');

    // Start match on Mobile to test Mobile Focus Mode & Drawer
    console.log('[CH-3 Verification] Starting Mobile match...');
    await page.locator('button:has-text("Start Crucible Match")').click();
    await page.waitForSelector('.chess-focused-portrait', { timeout: 10000 });
    await page.waitForTimeout(600);

    // Verify zero scroll on mobile in focus mode
    const mobileScrollInfo = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight,
    }));
    console.log('[CH-3 Verification] Mobile Focus Mode scroll info:', mobileScrollInfo);
    expect(mobileScrollInfo.scrollWidth).toBeLessThanOrEqual(mobileScrollInfo.clientWidth + 2);
    expect(mobileScrollInfo.scrollHeight).toBeLessThanOrEqual(mobileScrollInfo.clientHeight + 2);
    await saveScreenshot('07_mobile_focus_mode_playing.png');

    // Toggle Moves Drawer on Mobile
    console.log('[CH-3 Verification] Toggling Mobile Moves drawer...');
    const movesDrawerBtn = page.locator('button:has-text("Moves")');
    await movesDrawerBtn.click();
    await page.waitForSelector('.chess-drawer-content', { timeout: 5000 });
    await saveScreenshot('08_mobile_moves_drawer_open.png');

    // Resign mobile match
    await page.locator('.chess-drawer-content button:has(svg)').first().click(); // close drawer
    await page.locator('button[title="Resign"]').first().click();
    await page.waitForSelector('button:has-text("Yes, Resign")', { timeout: 5000 });
    await page.locator('button:has-text("Yes, Resign")').click();
    await page.waitForTimeout(800);

    console.log('[CH-3 Verification] All CH-3 layout and FEN verifications passed successfully!');
  });
});
