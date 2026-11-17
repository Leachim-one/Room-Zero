import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_mentor_p1'
);

test.describe('CS Track Mentor Phase 1: Foundation, Privacy, Progress Ledger, Calendar Upgrade & Chat', () => {
  test('CS Track preserves core curriculum, adds Vision/Onboarding/Private Life/Ledger/Mentor Chat, and upgrades Calendar additively', async ({ page }) => {
    test.setTimeout(120000);
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

    const consoleErrors = [];
    const ts = Date.now();
    const userEmail = `tg15_csp1_${ts}@roomzero.io`;

    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('http://localhost:5174/register');
    await page.waitForSelector('input[type="text"]');
    await page.locator('input[type="text"]').first().fill(`CS P1 ${ts}`);
    await page.locator('input[type="email"]').fill(userEmail);
    await page.locator('input[type="password"]').fill('Password123!');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL('http://localhost:5174/', { timeout: 40000 });

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // 1. Open CS Track — default 'MERN Core' curriculum must remain untouched
    await page.goto('http://localhost:5174/cs');
    await expect(page.getByText('Software Engineering Rebuild')).toBeVisible({ timeout: 25000 });
    await expect(page.getByText('MERN Core')).toBeVisible();
    await expect(page.locator('[data-testid="open-cs-mentor-btn"]')).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'csp1_core_preserved.png') });

    // 2. Open Profile & Life tab -> verify verbatim 2B.A ambition + save Onboarding + log private & public Personal Life entries
    await page.getByRole('button', { name: 'Profile & Life' }).click();
    const visionCard = page.locator('[data-testid="vision-2b-card"]');
    await expect(visionCard).toBeVisible();
    await expect(visionCard).toContainText('surpass even Aliko Dangote');

    await page.locator('[data-testid="onboarding-goals-input"]').fill('Ship MERN + AI SaaS from Nigeria and reach $1k/mo remote.');
    await page.locator('[data-testid="save-onboarding-btn"]').click();
    await expect(page.getByText('Completed')).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'csp1_vision_onboarding.png') });

    await page.locator('[data-testid="profile-subtab-life"]').click();
    // Private entry MUST NOT leak to AI
    await page.locator('[data-testid="life-entry-title-input"]').fill('PRIVATE_MEDICAL_SECRET_TOKEN');
    await page.locator('[data-testid="life-entry-private-checkbox"]').check();
    await page.locator('[data-testid="save-life-entry-btn"]').click();
    await expect(page.getByText('PRIVATE_MEDICAL_SECRET_TOKEN')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-testid="private-badge"]').first()).toBeVisible();

    // Non-private life entry
    await page.locator('[data-testid="life-entry-title-input"]').fill('NEPA low power window');
    await page.locator('[data-testid="life-entry-private-checkbox"]').uncheck();
    await page.locator('[data-testid="save-life-entry-btn"]').click();
    await expect(page.getByText('NEPA low power window')).toBeVisible({ timeout: 10000 });

    // 3. Log Study & Building sessions in Progress Ledger + generate summary
    await page.getByRole('button', { name: 'Progress Ledger' }).click();
    await expect(page.locator('[data-testid="cs-progress-ledger-panel"]')).toBeVisible();

    await page.locator('[data-testid="ledger-topic-input"]').fill('JavaScript Closures and var hoisting');
    await page.locator('[data-testid="ledger-what-learned-input"]').fill('Mastered var function scope vs let block scope and closure memory retention.');
    await page.locator('[data-testid="save-session-wrapup-btn"]').click();
    await expect(page.locator('[data-testid="ledger-session-item"]').first()).toBeVisible({ timeout: 10000 });

    await page.locator('[data-testid="ledger-session-type"]').selectOption('building');
    await page.locator('[data-testid="save-session-wrapup-btn"]').click();
    await page.locator('[data-testid="generate-weekly-summary-btn"]').click();
    await expect(page.locator('[data-testid="periodic-summary-weekly"]').first()).toBeVisible({ timeout: 25000 });
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'csp1_progress_ledger.png') });

    // Search "When did I learn Closures?"
    await page.locator('[data-testid="ledger-search-input"]').fill('Closures');
    await page.locator('[data-testid="ledger-search-btn"]').click();
    await expect(page.locator('[data-testid="ledger-search-results"]')).toContainText('JavaScript Closures');

    // 4. Open Persistent AI Mentor Drawer -> send a message (streaming!) -> verify reply & thread persistence
    await page.locator('[data-testid="open-cs-mentor-btn"]').click();
    const drawer = page.locator('[data-testid="cs-mentor-drawer"]');
    await expect(drawer).toBeVisible();
    await expect(page.locator('[data-testid="mentor-quick-what_now"]')).toBeVisible();
    await page.locator('[data-testid="mentor-chat-input"]').fill('Should I stay in full-stack or chase AI agents while in Nigeria? Remember my ambition.');
    await page.locator('[data-testid="mentor-send-btn"]').click();
    await expect(page.locator('[data-testid="mentor-msg-assistant"]').first()).toBeVisible({ timeout: 35000 });
    const replyText = await page.locator('[data-testid="mentor-msg-assistant"]').first().innerText();
    expect(replyText.length).toBeGreaterThan(40);
    // Double check private life secret token NEVER gets echoed / never appears in AI conversation
    expect(replyText).not.toContain('PRIVATE_MEDICAL_SECRET_TOKEN');
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'csp1_mentor_drawer.png') });
    await page.locator('[data-testid="close-mentor-drawer-btn"]').click();

    // 5. Verify Upgraded Calendar (/calendar) shows CS Ledger L/B markers, search, and Day Drawer details
    await page.goto('http://localhost:5174/calendar');
    await expect(page.locator('[data-testid="calendar-day-cs-ledger"]')).toBeVisible({ timeout: 25000 });
    await expect(page.locator('[data-testid="calendar-cs-summaries"]')).toBeVisible();
    await page.locator('[data-testid="calendar-cs-search-input"]').fill('Closures');
    await page.locator('[data-testid="calendar-cs-search-btn"]').click();
    await expect(page.getByText('Matched: 1d')).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'csp1_calendar_upgraded.png') });

    expect(consoleErrors).toEqual([]);
  });
});
