import { test, expect } from '@playwright/test';

test.describe('Phase P2 Telegram Preferences UI & Badge Sync E2E', () => {
  test('renders Telegram status, Open bot link, Find my Chat ID, Send test message feedback, persistence & Mark Read clearing', async ({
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

    // Mock only /api/v1/telegram/* network routes cleanly so CI/E2E never spams real Telegram
    let detectedMock = {
      ok: true,
      code: 'found',
      chatId: '7097312951',
      chatType: 'private',
      message: 'Found Chat ID 7097312951 (private).',
    };
    let testMode = 'success';
    let lastStatus = {
      configured: true,
      tokenValid: true,
      botUsername: 'Onwubiko_bot',
      botName: 'RoomZero_bot',
      botUrl: 'https://t.me/Onwubiko_bot',
      webhookActive: false,
      telegramEnabled: false,
      chatId: '',
      chatIdValid: false,
      chatLinked: false,
      lastSuccessAt: null,
      lastError: '',
      lastErrorCode: '',
    };

    await page.route('**/api/v1/telegram/status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: lastStatus }),
      });
    });

    await page.route('**/api/v1/telegram/detect-chat-id', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: detectedMock }),
      });
    });

    await page.route('**/api/v1/telegram/test', async (route) => {
      const reqBody = route.request().postDataJSON?.() || {};
      if (testMode === 'not_started') {
        lastStatus = {
          ...lastStatus,
          chatId: reqBody.chatId || '7097312951',
          telegramEnabled: true,
          chatIdValid: true,
          chatLinked: true,
          lastError: 'Open your Telegram bot and press Start first.',
          lastErrorCode: 'chat_not_found',
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              ok: false,
              code: 'chat_not_found',
              message: 'Open your bot and press Start first — Telegram returned chat not found.',
              status: lastStatus,
            },
          }),
        });
        return;
      }

      lastStatus = {
        ...lastStatus,
        chatId: reqBody.chatId || '7097312951',
        telegramEnabled: true,
        chatIdValid: true,
        chatLinked: true,
        lastSuccessAt: new Date().toISOString(),
        lastMessageId: '888',
        lastError: '',
        lastErrorCode: '',
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            ok: true,
            code: 'sent',
            message: 'Sent to Telegram (message #888)',
            messageIds: ['888'],
            status: lastStatus,
          },
        }),
      });
    });

    const uniqueEmail = `p2_tg_ui_${Date.now()}@roomzero.test`;
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('P2 Tester');
    await page.getByPlaceholder('trainee@roomzero.org').fill(uniqueEmail);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 20000 });

    capturing = true;
    await page.goto('/cs');
    await expect(page.getByTestId('cs-page-shell')).toBeVisible({ timeout: 20000 });

    // Open Preferences -> verify @Onwubiko_bot link & Find my Chat ID helper
    await page.getByTestId('cs-prefs-btn').click();
    const sheet = page.getByTestId('cs-prefs-sheet');
    await expect(sheet).toBeVisible();

    const openBotLink = sheet.getByTestId('telegram-open-bot-link');
    await expect(openBotLink).toBeVisible();
    await expect(openBotLink).toHaveAttribute('href', 'https://t.me/Onwubiko_bot');

    await sheet.getByTestId('telegram-find-chat-id-btn').click();
    await expect(sheet.getByTestId('telegram-chat-id-input')).toHaveValue('7097312951');
    await expect(sheet.getByTestId('telegram-enabled-checkbox')).toBeChecked();

    // Test plain-English failure message when user hasn't pressed Start
    testMode = 'not_started';
    await sheet.getByTestId('telegram-send-test-btn').click();
    await expect(sheet.getByTestId('telegram-test-result')).toContainText(/Press Start first/i);
    await expect(sheet.getByTestId('telegram-status-badge')).toContainText(/Press Start first/i);

    // Test success delivery banner
    testMode = 'success';
    await sheet.getByTestId('telegram-send-test-btn').click();
    await expect(sheet.getByTestId('telegram-test-result')).toContainText(/Sent to Telegram/i);
    await expect(sheet.getByTestId('telegram-status-badge')).toContainText(/Connected/i);

    // Save preferences -> reload -> confirm chat ID persisted in real MongoDB server
    await sheet.getByTestId('cs-prefs-save').click();
    await expect(sheet).toHaveCount(0, { timeout: 15000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('cs-page-shell')).toBeVisible({ timeout: 20000 });
    await page.getByTestId('cs-prefs-btn').click();
    await expect(page.getByTestId('telegram-chat-id-input')).toHaveValue('7097312951');
    await expect(page.getByTestId('telegram-enabled-checkbox')).toBeChecked();

    // Uncheck external Telegram for this synthetic test account before testing real DB Preview Nudge + Mark Read
    await page.getByTestId('telegram-enabled-checkbox').uncheck();
    await page.getByTestId('cs-prefs-save').click();
    await expect(sheet).toHaveCount(0, { timeout: 15000 });
    await page.getByTestId('cs-prefs-btn').click();

    // Trigger Preview Nudge -> verify unread badge & "Mark read" button clears both CS & AppHeader badges
    await page.getByTestId('cs-prefs-preview-nudge').click();
    await expect(page.getByTestId('cs-prefs-sheet')).toHaveCount(0, { timeout: 15000 });
    await expect(page.getByTestId('cs-unread-badge')).toContainText('1');
    await expect(page.getByTestId('app-cs-badge')).toContainText('1');

    await page.getByTestId('cs-mark-all-read').click();
    await expect(page.getByTestId('cs-unread-badge')).toHaveCount(0);
    await expect(page.getByTestId('app-cs-badge')).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedApiRequests).toEqual([]);
  });
});
