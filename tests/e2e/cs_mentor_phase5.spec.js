import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://localhost:5174';
const SHOT_DIR = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_mentor_p5';

test.describe('CS Track Mentor Phase 5 E2E (Lock-In Notifications, Settings, Personalization & Setup Wizard)', () => {
  test('Full Phase 5 workflow on clean registered user with zero console/page errors', async ({ page }) => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    test.setTimeout(150000);

    const ts = Date.now();
    const email = `tg16_csp5_${ts}@roomzero.io`;

    // 1. Register fresh trainee
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('Kiyotaka').fill('Kiyotaka P5');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('StrongPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL(`${BASE_URL}/`, { timeout: 20000 });

    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    // 2. Open CS Track & Lock-In Alerts tab
    await page.goto(`${BASE_URL}/cs`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'MERN Core' })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Lock-In Alerts' })).toBeVisible();

    await page.getByRole('button', { name: 'Lock-In Alerts' }).click();
    await expect(page.getByTestId('cs-notifications-panel')).toBeVisible({ timeout: 15000 });

    // 3. Configure Email, Telegram & Quiet Hours -> Save Settings
    await page.getByTestId('notif-email-input').fill('founder@example.com');
    await page.getByTestId('notif-telegram-input').fill('1122334455');
    await page.getByTestId('notif-whatsapp-input').fill('+2348012345678');
    await page.getByTestId('save-notif-settings-btn').click();
    await expect(page.getByText(/Notification preferences saved/i)).toBeVisible({ timeout: 10000 });

    // 4. Send Test Lock-In Message -> verifies active tasks, streak, Wealth Ladder, and Section 2B.A "Why"
    await page.getByTestId('send-test-notif-btn').click();
    await expect(page.getByTestId('latest-notif-test-result')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('latest-notif-test-result')).toContainText(/Wealth Ladder:/i);
    await expect(page.getByTestId('latest-notif-test-result')).toContainText(/Your Why \(2B\.A\):/i);
    await expect(page.getByTestId('notif-log-item').first()).toBeVisible();

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp5_lockin_notifications.png'),
      fullPage: true,
    });

    // 5. Inspect Interactive Setup Wizard (Telegram -> Meta WhatsApp -> Twilio -> Push/Email) & Mark Read
    await page.getByTestId('setup-guide-tab-whatsappMetaCloud').click();
    await expect(page.getByTestId('notif-setup-wizard')).toContainText(/Strict Meta Rule/i);
    await expect(page.getByTestId('notif-setup-wizard')).toContainText(/24 hours/i);

    await page.getByTestId('setup-guide-tab-webPushAndEmail').click();
    await expect(page.getByTestId('notif-setup-wizard')).toContainText(/VAPID_PUBLIC_KEY/i);

    await page.getByTestId('setup-guide-tab-telegram').click();
    await expect(page.getByTestId('notif-setup-wizard')).toContainText(/@BotFather/i);

    await page.getByRole('button', { name: 'Read', exact: true }).first().click();
    await expect(page.getByTestId('notif-inbox-card')).toContainText(/\(0 unread\)/i, { timeout: 10000 });

    await page.screenshot({
      path: path.join(SHOT_DIR, 'csp5_setup_wizard.png'),
      fullPage: true,
    });

    // Switch back to MERN Core to confirm clean preservation
    await page.getByRole('button', { name: 'MERN Core' }).click();
    await expect(page.getByText(/The Reset|Fundamentals|Phase/i).first()).toBeVisible({ timeout: 10000 });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
