import { test, expect } from '@playwright/test';

test.describe('Phase P5 Chess Lab Learn Redesign (Watch -> Read -> Do -> Review) E2E', () => {
  test('delivers 4-step teaching loop, reduced motion, CC0 opening book, Boden’s Mate vs Stockfish, hint credit, mastery persistence & toggle', async ({
    page,
    browser,
  }) => {
    test.setTimeout(150000);

    const consoleErrors = [];
    const pageErrors = [];
    const failedApiRequests = [];
    let capturing = false;

    page.on('console', (msg) => {
      if (capturing && msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      if (capturing) pageErrors.push(err.message);
    });
    page.on('response', (resp) => {
      if (capturing && resp.url().includes('localhost:5000') && resp.status() >= 400) {
        failedApiRequests.push(`${resp.status()} ${resp.url()}`);
      }
    });

    const uniqueEmail = `p5_e2e_${Date.now()}@roomzero.test`;
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('P5 Chess Trainee');
    await page.getByPlaceholder('trainee@roomzero.org').fill(uniqueEmail);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 20000 });
    capturing = true;

    // 1. Open Chess Lab -> Learn tab
    await page.goto('/chess');
    await expect(page.locator('button.chess-tab-btn', { hasText: /Learn/i })).toBeVisible({ timeout: 15000 });
    await page.locator('button.chess-tab-btn', { hasText: /Learn/i }).click();
    await expect(page.getByTestId('lesson-player')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('curriculum-mastered-count')).toContainText('0 / 43 Mastered');

    // 2. Verify Watch autoplay advances without manual clicks + playback controls work
    const initialWatch = await page.evaluate(() => window.__lessonTest?.getState());
    expect(initialWatch.lessonId).toBe('rules_board_geometry');
    expect(initialWatch.step).toBe('watch');

    await page.waitForFunction(
      (startIdx) => (window.__lessonTest?.getState()?.demoIndex || 0) > startIdx,
      initialWatch.demoIndex,
      { timeout: 6000 }
    );
    await page.getByTestId('watch-step-back').click();
    const afterBack = await page.evaluate(() => window.__lessonTest?.getState()?.demoIndex);
    await page.getByTestId('watch-step-forward').click();
    const afterFwd = await page.evaluate(() => window.__lessonTest?.getState()?.demoIndex);
    expect(afterFwd).toBeGreaterThan(afterBack);

    // 3. Read step <= 120 words & strict Review gating before solving Do
    await page.getByTestId('watch-continue-read').click();
    await expect(page.getByTestId('lesson-step-read')).toBeVisible();
    const summaryText = await page.getByTestId('read-summary').innerText();
    expect(summaryText.trim().split(/\s+/).length).toBeLessThanOrEqual(120);
    await expect(page.getByTestId('lesson-step-tab-review')).toBeDisabled();

    // 4. Do coordinate task on rules_board_geometry (wait for API challenge load, click all 3 target squares -> Review unlocks)
    await page.getByTestId('read-start-do').click();
    await expect(page.getByTestId('lesson-step-do')).toBeVisible();
    await expect(page.getByTestId('lesson-step-do')).toContainText('Task 1/3', { timeout: 10000 });
    await page.locator('[data-square="e4"]').first().click();
    await expect(page.getByTestId('lesson-step-do')).toContainText('Task 2/3', { timeout: 10000 });
    await page.locator('[data-square="f3"]').first().click();
    await expect(page.getByTestId('lesson-step-do')).toContainText('Task 3/3', { timeout: 10000 });
    await page.locator('[data-square="d5"]').first().click();

    await expect(page.getByTestId('do-open-review')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('do-open-review').click();
    await expect(page.getByTestId('lesson-step-review')).toBeVisible();
    await expect(page.getByTestId('review-efficiency-score')).toContainText('100 / 100');

    // Practice New Variant loads distinct set B tasks
    await page.getByTestId('review-practice-another').click();
    await expect(page.getByTestId('lesson-step-do')).toBeVisible();
    await expect(page.getByTestId('lesson-step-do')).toContainText('c4', { timeout: 10000 });

    // 5. Select Lesson #43 Boden's Mate, wait for challenge FEN & Stockfish worker ready, solve Variant A & B + hint credit test
    await page.getByTestId('lesson-item-mate_bodens_mate').click();
    await expect(page.getByTestId('lesson-step-watch')).toBeVisible();
    await page.getByTestId('watch-continue-read').click();
    await page.getByTestId('read-start-do').click();
    await page.waitForFunction(
      () => {
        const st = window.__lessonTest?.getState();
        return st?.engineReady === true && st?.lessonId === 'mate_bodens_mate' && st?.challengeGoal === 'checkmate' && st?.fen?.startsWith('2kr4');
      },
      { timeout: 20000 }
    );

    // Play 1. Qxc6+ (e4 -> c6); Black's forced sole legal reply is bxc6
    await page.evaluate(() => window.__lessonTest.playMove('e4', 'c6'));
    await page.waitForFunction(
      () => {
        const st = window.__lessonTest?.getState();
        return st && !st.engineThinking && st.fen.includes('p2npppp');
      },
      { timeout: 15000 }
    );
    // Finish with 2. Ba6#
    await page.evaluate(() => window.__lessonTest.playMove('f1', 'a6'));
    await expect(page.getByTestId('do-open-review')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('do-open-review').click();
    await expect(page.getByTestId('review-mastery-status')).toContainText('1 / 2');

    // Variant B with 2+ hints -> reduced 0.5x credit => 1.5 / 2 (not yet mastered!)
    await page.getByTestId('review-practice-another').click();
    await page.waitForFunction(
      () => {
        const st = window.__lessonTest?.getState();
        return st?.lessonId === 'mate_bodens_mate' && st?.challengeGoal === 'checkmate' && st?.fen?.startsWith('2kr4/p2npppp/2p5');
      },
      { timeout: 10000 }
    );
    await page.getByTestId('do-hint-btn').click();
    await page.getByTestId('do-hint-btn').click();
    await expect(page.getByTestId('lesson-step-do')).toContainText('Reduced mastery credit');
    await page.evaluate(() => window.__lessonTest.playMove('f1', 'a6'));
    await expect(page.getByTestId('do-open-review')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('do-open-review').click();
    await expect(page.getByTestId('review-mastery-status')).toContainText('1.5 / 2');

    // Third clean pass completes mastery >= 2 => MASTERED!
    await page.getByTestId('review-practice-another').click();
    await page.waitForFunction(
      () => {
        const st = window.__lessonTest?.getState();
        return st?.lessonId === 'mate_bodens_mate' && st?.fen?.startsWith('2kr4/pp1npppp/2n5');
      },
      { timeout: 10000 }
    );
    await page.evaluate(() => window.__lessonTest.playMove('e4', 'c6'));
    await page.waitForFunction(
      () => {
        const st = window.__lessonTest?.getState();
        return st && !st.engineThinking && st.fen.includes('p2npppp');
      },
      { timeout: 15000 }
    );
    await page.evaluate(() => window.__lessonTest.playMove('f1', 'a6'));
    await expect(page.getByTestId('do-open-review')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('do-open-review').click();
    await expect(page.getByTestId('review-mastery-status')).toContainText('LESSON MASTERED!');
    await expect(page.getByTestId('curriculum-mastered-count')).toContainText('1 / 43 Mastered');

    // 6. Test CC0 Opening Book reply in Italian Game
    await page.getByTestId('lesson-item-opening_italian_game').click();
    await page.getByTestId('watch-continue-read').click();
    await page.getByTestId('read-start-do').click();
    await page.waitForFunction(
      () => {
        const st = window.__lessonTest?.getState();
        return st?.lessonId === 'opening_italian_game' && st?.challengeGoal === 'opening_line' && st?.fen?.startsWith('r1bqkbnr/pppp1ppp/2n5');
      },
      { timeout: 10000 }
    );
    await page.evaluate(() => window.__lessonTest.playMove('f1', 'c4'));
    await expect(page.getByTestId('do-feedback')).toContainText(/Opponent replies from book/i, { timeout: 10000 });

    // Reload and confirm mastery persisted from server DB
    await page.reload();
    await page.locator('button.chess-tab-btn', { hasText: /Learn/i }).click();
    await expect(page.getByTestId('curriculum-mastered-count')).toContainText('1 / 43 Mastered', { timeout: 15000 });

    // 7. Verify reduced-motion respects prefers-reduced-motion: reduce
    const storageState = await page.context().storageState();
    const rmContext = await browser.newContext({ storageState, viewport: { width: 1280, height: 800 } });
    await rmContext.addInitScript(() => {
      const orig = window.matchMedia;
      window.matchMedia = (q) => {
        if (q === '(prefers-reduced-motion: reduce)') {
          return { matches: true, media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false };
        }
        return orig(q);
      };
    });
    const rmPage = await rmContext.newPage();
    await rmPage.goto('http://localhost:5174/chess');
    await rmPage.locator('button.chess-tab-btn', { hasText: /Learn/i }).click();
    await expect(rmPage.getByTestId('lesson-player')).toBeVisible({ timeout: 15000 });
    const rmState = await rmPage.evaluate(() => window.__lessonTest?.getState());
    expect(rmState.isAutoPlaying).toBe(false);
    await rmContext.close();

    // 8. Toggle chess.learn OFF then ON in Settings and verify restoration
    await page.goto('/settings');
    await page.getByTestId('feature-toggle-chess.learn').click();
    await expect(page.getByTestId('feature-toggle-chess.learn')).toHaveAttribute('aria-checked', 'false', { timeout: 10000 });
    await page.goto('/chess');
    await expect(page.locator('button.chess-tab-btn', { hasText: /Learn/i })).toHaveCount(0);

    await page.goto('/settings');
    await page.getByTestId('feature-toggle-chess.learn').click();
    await expect(page.getByTestId('feature-toggle-chess.learn')).toHaveAttribute('aria-checked', 'true', { timeout: 10000 });
    await page.goto('/chess');
    await expect(page.locator('button.chess-tab-btn', { hasText: /Learn/i })).toBeVisible({ timeout: 15000 });
    await page.locator('button.chess-tab-btn', { hasText: /Learn/i }).click();
    await expect(page.getByTestId('curriculum-mastered-count')).toContainText('1 / 43 Mastered', { timeout: 15000 });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedApiRequests).toEqual([]);
  });
});
