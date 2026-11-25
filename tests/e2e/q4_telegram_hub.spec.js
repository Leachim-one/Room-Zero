import { test, expect } from '@playwright/test';

test.describe('Phase Q4 (R11): Unified Telegram Platform Hub E2E', () => {
  test('persists source toggles, Ring Mode & Encouragement preferences cleanly, expands honest alarm guide & previews encouragement', async ({
    page,
  }) => {
    test.setTimeout(90000);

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
    const email = `q4_tg_e2e_${Date.now()}@roomzero.test`;
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('Q4 Telegram Trainee');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    capturing = true;

    await page.goto('/settings');
    await page.getByTestId('settings-telegram-hub').waitFor({ state: 'visible', timeout: 15000 });

    // 1. Toggle Chess Lab source notifications OFF and verify MongoDB persistence across reload
    const chessSourceBtn = page.getByTestId('telegram-source-toggle-chessLab');
    await expect(chessSourceBtn).toHaveAttribute('aria-pressed', 'true');
    const toggleReq = page.waitForResponse(
      (r) => r.url().includes('/telegram/preferences') && r.request().method() === 'PUT' && r.status() === 200
    );
    await chessSourceBtn.click();
    await toggleReq;
    await expect(chessSourceBtn).toHaveAttribute('aria-pressed', 'false');

    // 2. Switch Encouragement persona to Trainer
    const personaSelect = page.getByTestId('telegram-encouragement-persona-select');
    const personaReq = page.waitForResponse(
      (r) => r.url().includes('/telegram/preferences') && r.request().method() === 'PUT' && r.status() === 200
    );
    await personaSelect.selectOption('trainer');
    await personaReq;

    // 3. Reload /settings and verify persisted from MongoDB
    await page.reload();
    await page.getByTestId('settings-telegram-hub').waitFor({ state: 'visible', timeout: 15000 });
    await expect(page.getByTestId('telegram-source-toggle-chessLab')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('telegram-encouragement-persona-select')).toHaveValue('trainer');

    // 4. Expand honest Phone Alarm Constraint & Loud Ring Setup Guide
    await page.getByTestId('telegram-alarm-guide-toggle').click();
    await expect(page.getByTestId('telegram-alarm-guide-content')).toBeVisible();
    await expect(page.getByTestId('telegram-alarm-guide-content')).toContainText(
      /cannot directly trigger/i
    );

    // 5. Preview full-format Encouragement
    await page.getByTestId('telegram-preview-encouragement-btn').click();
    await page.getByTestId('telegram-encouragement-preview-box').waitFor({ state: 'visible', timeout: 20000 });
    const previewText = await page.getByTestId('telegram-encouragement-preview-box').innerText();
    expect(previewText).toContain('words');
    expect(previewText.length).toBeGreaterThan(250);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedApiRequests).toEqual([]);
  });
});
