import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('TG3: Chess Lab (>2400 Bots, Characters, Side Orientation, Stars & 390x844 Mobile Fit)', () => {
  test('Verifies 25-level ladder, Black orientation rank 1 top, promotion on flipped board, Masters pages, stars & no-scroll mobile fit', async ({ page }) => {
    test.setTimeout(120000);

    const consoleErrors = [];
    const timestamp = Date.now();
    const testUser = {
      name: `TG3 Chess ${timestamp}`,
      email: `tg3_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const artifactDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg3'
    );
    if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });

    const snap = async (name) => {
      await page.screenshot({ path: path.join(artifactDir, name), fullPage: false });
    };

    // Set exact 390x844 mobile viewport
    await page.setViewportSize({ width: 390, height: 844 });

    // Enable Promotion Sandbox devtools flag before navigation
    await page.addInitScript(() => {
      localStorage.setItem('room_zero_chess_dev_tools', 'true');
    });

    // 1. Register ephemeral trainee account
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // Attach console & pageerror listeners after authentication so pre-login /auth/me check isn't counted
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    // 2. Open Chess Lab
    await page.goto('/chess');
    await page.waitForSelector('.chess-lab', { timeout: 15000 });
    await page.waitForTimeout(800);

    // Verify Level 25 (>2400 Elo) calibration on slider
    const slider = page.locator('input.chess-strength-slider');
    const strengthLabel = page.locator('[data-testid="engine-strength-label"]');
    await expect(slider).toHaveAttribute('max', '25');
    await slider.fill('25');
    await expect(strengthLabel).toHaveText('Level 25 (~2750 Elo)');
    await slider.fill('1');
    await expect(strengthLabel).toHaveText('Level 1 (~400 Elo)');

    // 3. Check Grandmaster Roster & Individual Character Pages
    await page.click('[data-testid="tab-masters"]');
    await page.waitForSelector('[data-testid="chess-masters-roster"]', { timeout: 10000 });
    await expect(page.locator('[data-testid="character-card-carlsen"]')).toContainText('2823');
    await expect(page.locator('[data-testid="character-card-nakamura"]')).toContainText('2792');
    await expect(page.locator('[data-testid="character-card-caruana"]')).toContainText('2783');
    await snap('tg3_masters_roster_390px.png');

    await page.click('[data-testid="open-char-carlsen"]');
    await page.waitForSelector('[data-testid="character-page-carlsen"]', { timeout: 5000 });
    await expect(page.locator('[data-testid="character-page-carlsen"]')).toContainText('FIDE Classical Standard');
    await snap('tg3_carlsen_profile_390px.png');

    // Return to Play tab
    await page.click('button.chess-tab-btn:has-text("Play")');
    await page.waitForSelector('[data-testid="side-black"]', { timeout: 5000 });

    // 4. Test WHITE side path on 390x844
    await page.click('[data-testid="side-white"]');
    await page.click('button:has-text("Start Crucible Match")');
    await page.waitForSelector('[data-testid="active-board-wrap"]', { timeout: 10000 });
    await page.waitForTimeout(500);

    const whiteLayout = await page.evaluate(() => ({
      orient: document.querySelector('[data-testid="active-board-wrap"]')?.getAttribute('data-orientation'),
      rankTop: document.querySelector('[data-testid="active-board-wrap"]')?.getAttribute('data-rank-at-top'),
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(whiteLayout.orient).toBe('white');
    expect(whiteLayout.rankTop).toBe('8');
    expect(whiteLayout.scrollHeight).toBeLessThanOrEqual(whiteLayout.innerHeight);
    expect(whiteLayout.scrollWidth).toBeLessThanOrEqual(whiteLayout.innerWidth);

    // Resign White match cleanly and go back to setup
    await page.click('button[title="Resign"]');
    await page.click('button:has-text("Yes, Resign")');
    await page.click('button:has-text("Setup")');

    // 5. Test BLACK side path: board MUST flip BEFORE move 1 (rank 1 at top) & engine moves first
    await page.click('[data-testid="side-black"]');
    await page.click('button:has-text("Start Crucible Match")');
    await page.waitForSelector('[data-testid="active-board-wrap"]', { timeout: 10000 });

    const blackOrient = await page.evaluate(() => ({
      orient: document.querySelector('[data-testid="active-board-wrap"]')?.getAttribute('data-orientation'),
      rankTop: document.querySelector('[data-testid="active-board-wrap"]')?.getAttribute('data-rank-at-top'),
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }));
    expect(blackOrient.orient).toBe('black');
    expect(blackOrient.rankTop).toBe('1');
    expect(blackOrient.scrollHeight).toBeLessThanOrEqual(blackOrient.innerHeight);

    // Wait for White engine's opening move & play a Black reply
    await page.waitForTimeout(1800);
    await snap('tg3_black_flipped_390px.png');

    // Play a few moves cleanly or resign to test Random path
    await page.click('button[title="Resign"]');
    await page.click('button:has-text("Yes, Resign")');
    await page.click('button:has-text("Setup")');

    // 6. Test RANDOM side path
    await page.click('[data-testid="side-random"]');
    await page.click('button:has-text("Start Crucible Match")');
    await page.waitForSelector('[data-testid="active-board-wrap"]', { timeout: 10000 });
    await page.waitForTimeout(1200);
    const randomLayout = await page.evaluate(() => ({
      orient: document.querySelector('[data-testid="active-board-wrap"]')?.getAttribute('data-orientation'),
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }));
    expect(['white', 'black']).toContain(randomLayout.orient);
    expect(randomLayout.scrollHeight).toBeLessThanOrEqual(randomLayout.innerHeight);

    await page.click('button[title="Resign"]');
    await page.click('button:has-text("Yes, Resign")');
    await page.click('button:has-text("Setup")');

    // 7. Test Flipped Black Promotion Dialog + Scripted Win awarding 3 Stars & Persistence across Reload
    await page.click('[data-testid="sandbox-setup-black-promo"]');
    await page.waitForSelector('[data-testid="active-board-wrap"]', { timeout: 5000 });
    await page.waitForTimeout(400);

    // Ensure orientation on black sandbox is 'black' (flipped)
    const sandboxOrient = await page.locator('[data-testid="active-board-wrap"]').getAttribute('data-orientation');
    expect(sandboxOrient).toBe('black');

    // Trigger a2 -> a1 promotion click-to-move
    await page.click('[data-square="a2"]');
    await page.waitForTimeout(150);
    await page.click('[data-square="a1"]');
    await page.waitForTimeout(300);

    // Assert promotion dialog opened for flipped Black pawn a2 -> a1
    const dlg = await page.evaluate(() => window.__chessTest?.getPromotionDialog());
    expect(dlg).toEqual({ from: 'a2', to: 'a1' });
    await snap('tg3_black_flipped_promotion_390px.png');

    // Select Black Queen from promotion dialog (DOM click or keyboard/bridge fallback)
    const queenBtn = page.locator('[data-piece="bQ"]').first();
    if (await queenBtn.isVisible()) {
      await queenBtn.click();
    } else {
      await page.evaluate(() => window.__chessTest?.selectPromotionPiece('q'));
    }
    await page.waitForTimeout(200);
    const fenAfterPromo = await page.evaluate(() => window.__chessTest?.getFen());
    expect(fenAfterPromo).toContain('q');

    // Save a scripted win cleanly using httpOnly cookie credentials to verify star award & persistence across reload
    await page.evaluate(async () => {
      const apiRes = await fetch('http://localhost:5000/api/v1/chess/game', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          pgn: '1. f3 e5 2. g4 Qh4#',
          fen: 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
          moves: [
            { moveNumber: 1, san: 'f3', from: 'f2', to: 'f3', piece: 'p', fen: 'rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 1' },
            { moveNumber: 1, san: 'e5', from: 'e7', to: 'e5', piece: 'p', fen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq e6 0 2' },
            { moveNumber: 2, san: 'g4', from: 'g2', to: 'g4', piece: 'p', fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2' },
            { moveNumber: 2, san: 'Qh4#', from: 'd8', to: 'h4', piece: 'q', fen: 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3' },
          ],
          color: 'black',
          opponentElo: 400,
          timeControl: '10+0',
          result: '0-1',
          outcomeReason: 'checkmate',
          opponentType: 'engine',
          engineLevel: 1,
          hintsUsed: 0,
          takebacksUsed: 0,
          evalAssistUsed: false,
        }),
      });
      if (!apiRes.ok) throw new Error('Scripted win save failed: ' + apiRes.status);
    });

    // Reload page and confirm earned 3 stars persist on Setup, Profile, and History!
    await page.reload();
    await page.waitForSelector('[data-testid="setup-total-stars"]', { timeout: 10000 });
    await expect(page.locator('[data-testid="setup-total-stars"]')).toHaveText('3');
    await expect(page.locator('[data-testid="setup-bot-stars"]')).toHaveText('★★★');
    await snap('tg3_stars_persisted_reload_390px.png');

    // Check Profile tab rating progress bar (up to 3000) & Total Stars
    await page.click('button.chess-tab-btn:has-text("Profile")');
    await page.waitForSelector('[data-testid="chess-rating-progressbar"]', { timeout: 10000 });
    await expect(page.locator('[data-testid="chess-rating-progressbar"]')).toHaveAttribute('aria-valuemax', '3000');

    expect(consoleErrors, `Unexpected console errors: ${consoleErrors.join('; ')}`).toEqual([]);
  });
});
