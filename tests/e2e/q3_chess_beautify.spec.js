import { test, expect } from '@playwright/test';

test.describe('Phase Q3 (R9): Chess Lab Beautify, Board Themes & Expanded Masters E2E', () => {
  test('verifies slate_blue default, board theme switch + MongoDB persistence, Learn isolation, 15 Masters + cartoon SVGs, and clean console', async ({ page }) => {
    test.setTimeout(120000);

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

    await page.setViewportSize({ width: 1280, height: 900 });
    const email = `q3_chess_e2e_${Date.now()}@roomzero.test`;
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('Q3 Chess Trainee');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    capturing = true;

    await page.goto('/chess');
    await page.locator('[data-testid="board-theme-picker"]').waitFor({ state: 'visible', timeout: 15000 });

    // 1. Default board theme must be Slate Blue (#cbd5e1 light / #475569 dark)
    await expect(page.getByTestId('active-board-theme-name')).toHaveText('Slate Blue');
    await expect(page.getByTestId('board-theme-slate_blue')).toHaveAttribute('aria-pressed', 'true');
    const slateColors = await page.evaluate(() => ({
      a1: getComputedStyle(document.querySelector('[data-square="a1"]')).backgroundColor,
      h1: getComputedStyle(document.querySelector('[data-square="h1"]')).backgroundColor,
    }));
    expect(slateColors.a1).toBe('rgb(71, 85, 105)');
    expect(slateColors.h1).toBe('rgb(203, 213, 225)');

    // 2. Switch to Tournament Green (classic_green) & verify immediate board update + reload persistence
    const settingsPutPromise = page.waitForResponse(
      (r) => r.url().includes('/chess/settings') && r.request().method() === 'PUT' && r.status() === 200
    );
    await page.getByTestId('board-theme-classic_green').click();
    await settingsPutPromise;
    await expect(page.getByTestId('active-board-theme-name')).toHaveText('Tournament Green');
    const greenColors = await page.evaluate(() => ({
      a1: getComputedStyle(document.querySelector('[data-square="a1"]')).backgroundColor,
      h1: getComputedStyle(document.querySelector('[data-square="h1"]')).backgroundColor,
    }));
    expect(greenColors.a1).toBe('rgb(118, 150, 86)');
    expect(greenColors.h1).toBe('rgb(238, 238, 210)');

    // Reload from MongoDB + localStorage and verify green theme stayed active
    await page.reload();
    await page.locator('[data-testid="board-theme-picker"]').waitFor({ state: 'visible', timeout: 15000 });
    await expect(page.getByTestId('board-theme-classic_green')).toHaveAttribute('aria-pressed', 'true');

    // 3. Puzzles inherits active theme (classic_green), and dev debug panel starts collapsed
    await page.locator('button.chess-tab-btn:has-text("Puzzles")').click();
    await page.locator('[data-testid="puzzle-header-card"]').waitFor({ state: 'visible', timeout: 15000 });
    await page.locator('[data-square="a1"]').first().waitFor({ state: 'visible', timeout: 10000 });
    const puzzleColors = await page.evaluate(() => ({
      a1: getComputedStyle(document.querySelector('[data-square="a1"]')).backgroundColor,
      h1: getComputedStyle(document.querySelector('[data-square="h1"]')).backgroundColor,
    }));
    expect(puzzleColors.a1).toBe('rgb(118, 150, 86)');
    expect(puzzleColors.h1).toBe('rgb(238, 238, 210)');
    await expect(page.locator('button:has-text("Expand")')).toBeVisible();

    // 4. Learn stays untouched on Slate Blue when Apply-to-Learn toggle is OFF
    await page.locator('button.chess-tab-btn:has-text("Learn")').click();
    await page.locator('[data-testid="lesson-player"]').waitFor({ state: 'visible', timeout: 15000 });
    await page.locator('[data-testid="lesson-player"] [data-square="a1"]').first().waitFor({ state: 'visible', timeout: 10000 });
    const learnColors = await page.evaluate(() => ({
      a1: getComputedStyle(document.querySelector('[data-testid="lesson-player"] [data-square="a1"]')).backgroundColor,
      h1: getComputedStyle(document.querySelector('[data-testid="lesson-player"] [data-square="h1"]')).backgroundColor,
    }));
    expect(learnColors.a1).toBe('rgb(71, 85, 105)');
    expect(learnColors.h1).toBe('rgb(203, 213, 225)');

    // 5. Masters Roster shows all 15 Masters with cartoon SVG avatars & working category filter
    await page.locator('[data-testid="tab-masters"]').click();
    await page.locator('[data-testid="chess-masters-roster"]').waitFor({ state: 'visible', timeout: 10000 });
    await expect(page.locator('[data-testid^="character-card-"]')).toHaveCount(15);
    await expect(page.locator('[data-testid="master-avatar-carlsen"]')).toBeVisible();
    await expect(page.locator('[data-testid="master-avatar-tal"]')).toBeVisible();

    await page.getByTestId('masters-filter-legends').click();
    await expect(page.locator('[data-testid^="character-card-"]')).toHaveCount(5);
    await expect(page.getByTestId('character-card-tal')).toBeVisible();
    await expect(page.getByTestId('character-card-polgar')).toBeVisible();

    await page.getByTestId('open-char-tal').click();
    await page.getByTestId('character-page-tal').waitFor({ state: 'visible', timeout: 10000 });
    await expect(page.locator('[data-testid="character-page-tal"] [data-testid="master-avatar-tal"]')).toBeVisible();

    // 6. History, Your Leaks, My Style, Profile (dynamic / 43 lesson count)
    await page.locator('button.chess-tab-btn:has-text("History")').click();
    await page.locator('text=/Recent Games|No games yet/i').first().waitFor({ state: 'visible', timeout: 10000 });

    await page.locator('button.chess-tab-btn:has-text("Your Leaks")').click();
    await page.locator('text=/Primary Tactical Leaks|No mistakes detected yet/i').first().waitFor({ state: 'visible', timeout: 10000 });

    await page.locator('button.chess-tab-btn:has-text("My Style")').click();
    await page.locator('text=/Crucible Stylistic Fingerprint|No style data available/i').first().waitFor({ state: 'visible', timeout: 10000 });

    await page.locator('button.chess-tab-btn:has-text("Profile")').click();
    await page.getByTestId('profile-overview-card').waitFor({ state: 'visible', timeout: 10000 });
    await expect(page.getByTestId('profile-lessons-mastered')).toHaveText('0 / 43');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedApiRequests).toEqual([]);
  });
});
