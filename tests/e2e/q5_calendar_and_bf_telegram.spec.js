import { test, expect } from '@playwright/test';

test.describe('Phase Q5 (R10 + R7): Calendar Reminders, Observances & Body Forge Telegram E2E', () => {
  test('creates multi-lead Document Expiry & Observance settings on Calendar without altering activity KPIs, verifies Send to Telegram without in-app chatbot on Body Forge, and checks Settings calendar reset scope', async ({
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
    const email = `q5_cal_bf_${Date.now()}@roomzero.test`;
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('Q5 Calendar Trainee');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    capturing = true;

    // 1. Navigate to /calendar and confirm baseline Activity KPIs remain 0
    await page.goto('/calendar');
    await page.getByTestId('calendar-page').waitFor({ state: 'visible', timeout: 15000 });
    await expect(page.getByTestId('calendar-total-events')).toHaveText('0');
    await expect(page.getByTestId('calendar-active-days')).toHaveText('0');

    // 2. Open + Event modal, pick Document Expiry template, set date & add an extra offset row, save
    await page.getByTestId('calendar-add-event-btn').click();
    await page.getByTestId('calendar-event-modal').waitFor({ state: 'visible' });
    await page.getByTestId('calendar-template-document_expiry').click();
    await page.getByTestId('calendar-event-title-input').fill('Passport Renewal Deadline');
    await page.getByTestId('calendar-event-date-input').fill('2026-11-28');
    await page.getByTestId('calendar-add-reminder-row-btn').click();
    await expect(page.getByTestId('calendar-reminder-row-4')).toBeVisible();

    const saveEvReq = page.waitForResponse(
      (r) => r.url().includes('/api/v1/calendar/events') && r.request().method() === 'POST' && r.status() === 201
    );
    await page.getByTestId('calendar-event-save-btn').click();
    await saveEvReq;

    await expect(page.getByTestId('calendar-upcoming-section')).toContainText('Passport Renewal Deadline');
    // Activity KPIs stay strictly tied to ProgressEvents (still 0!)
    await expect(page.getByTestId('calendar-total-events')).toHaveText('0');

    // Reload and confirm persistence from MongoDB + day drawer scheduled item
    await page.reload();
    await page.getByTestId('calendar-upcoming-section').waitFor({ state: 'visible', timeout: 15000 });
    await expect(page.getByTestId('calendar-upcoming-section')).toContainText('Passport Renewal Deadline');

    await page.getByTestId('calendar-day-2026-11-28').click();
    await expect(page.getByTestId('calendar-day-scheduled')).toContainText('Passport Renewal Deadline');

    // 3. Open Observances modal and verify CBCN, Muslim festivals & anti-novelty disclosure
    await page.getByTestId('calendar-observances-btn').click();
    await page.getByTestId('calendar-observances-modal').waitFor({ state: 'visible' });
    await expect(page.getByTestId('calendar-observances-modal')).toContainText('Dog Day, Cat Day');
    await page.getByTestId('obs-toggle-nigerianPublicHolidays').check();
    const saveObsReq = page.waitForResponse(
      (r) => r.url().includes('/api/v1/calendar/subscriptions') && r.request().method() === 'PUT' && r.status() === 200
    );
    await page.getByTestId('obs-save-btn').click();
    await saveObsReq;

    // 4. Body Forge Weekly Split: has Send to Telegram button and ZERO in-app chatbot
    await page.goto('/bodyweight/weekly');
    await page.getByTestId('bf-send-telegram-btn').waitFor({ state: 'visible', timeout: 15000 });
    await expect(page.locator('[data-testid*="chatbot"], [data-testid*="mentor-chat"]')).toHaveCount(0);

    const bfSendReq = page.waitForResponse(
      (r) => r.url().includes('/bodyweight/telegram/send-today') && r.request().method() === 'POST' && r.status() === 200
    );
    await page.getByTestId('bf-send-telegram-btn').click();
    await bfSendReq;
    await expect(page.getByTestId('bf-send-telegram-status')).toBeVisible();

    // 5. Settings Danger Zone has Calendar Events & Reminders reset scope option + Telegram Hub has Body Forge schedule
    await page.goto('/settings');
    await page.getByTestId('settings-telegram-hub').waitFor({ state: 'visible', timeout: 15000 });
    await expect(page.getByTestId('telegram-bf-send-now-btn')).toBeVisible();
    const calendarOptCount = await page.locator('select option[value="calendar"]').count();
    expect(calendarOptCount).toBe(1);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedApiRequests).toEqual([]);
  });
});
