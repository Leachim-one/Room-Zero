import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const SCREENSHOT_DIR =
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_c7';

const API_BASE = 'http://localhost:5000/api/v1';

test.describe('Phase C7 Proactive Nudges, Controls & Mobile Badge E2E', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('C7-E2E: Preferences Controls + Preview Nudge + App Badges + Snooze/Start/Mute + Sleeping Gate + 390px Mobile', async ({
    page,
  }) => {
    test.setTimeout(150000);

    const pageErrors = [];
    const consoleErrors = [];
    let capturing = false;
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (capturing && msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Register fresh learner
    const email = `c7_e2e_${Date.now()}@roomzero.test`;
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('C7 Explorer');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/register'), { timeout: 15000 });

    capturing = true;
    await page.goto('/cs');
    await expect(page.getByTestId('cs-onboarding-card')).toBeVisible({ timeout: 25000 });
    await page.getByTestId('cs-onboarding-card').getByRole('button', { name: /Skip/i }).click();

    // Verify strictly 3 destinations & ZERO stray unread badge on fresh bootstrap
    await expect(page.locator('[aria-label="CS Track views"] > button')).toHaveCount(3);
    await expect(page.getByTestId('cs-unread-badge')).toHaveCount(0);
    await expect(page.getByTestId('app-cs-badge')).toHaveCount(0);

    // 2. Open Preferences, configure Sleeping Hours, Daily Cap = 2, & Per-Type Toggles, verify honest Push/Alarm note
    await page.getByTestId('cs-prefs-btn').click();
    const prefsSheet = page.getByTestId('cs-prefs-sheet');
    await expect(prefsSheet).toBeVisible();
    await expect(prefsSheet.getByTestId('cs-push-limits-note')).toContainText(/Add to Home Screen/i);
    await expect(prefsSheet.getByTestId('cs-push-limits-note')).toContainText(/native OS alarm/i);

    await prefsSheet.getByTestId('sleeping-hours-start').fill('22:30');
    await prefsSheet.getByTestId('sleeping-hours-end').fill('06:30');
    await prefsSheet.getByTestId('nudge-daily-cap').fill('2');
    await prefsSheet.getByTestId('nudge-toggle-streak_support').uncheck();
    await prefsSheet.getByTestId('nudge-toggle-streak_support').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c7_desktop_prefs_controls.png') });

    await prefsSheet.getByTestId('cs-prefs-save').click();
    await expect(prefsSheet).toHaveCount(0, { timeout: 15000 });

    // Reload and confirm DB persistence in Preferences
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('cs-page-shell')).toBeVisible({ timeout: 25000 });
    await page.getByTestId('cs-prefs-btn').click();
    await expect(page.getByTestId('nudge-daily-cap')).toHaveValue('2');
    await expect(page.getByTestId('nudge-toggle-streak_support')).not.toBeChecked();

    // 3. Trigger Preview Nudge from Preferences -> delivers inline nudge card + updates CsTodayStrip & AppHeader badges
    await page.getByTestId('cs-prefs-preview-nudge').click();
    await expect(page.getByTestId('cs-prefs-sheet')).toHaveCount(0, { timeout: 15000 });

    const nudgeCard = page.getByTestId('cs-card-nudge').last();
    await expect(nudgeCard).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('cs-unread-badge')).toContainText('1');
    await expect(page.getByTestId('app-cs-badge')).toContainText('1');

    await nudgeCard.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c7_desktop_nudge_card_and_badges.png') });

    // 4. Snooze 1h on inline card -> card reflects snoozed state & badges clear cleanly
    await nudgeCard.getByTestId('nudge-snooze-1h').click();
    await expect(nudgeCard.getByTestId('nudge-status-pill')).toContainText(/snoozed/i, {
      timeout: 15000,
    });
    await expect(page.getByTestId('cs-unread-badge')).toHaveCount(0);
    await expect(page.getByTestId('app-cs-badge')).toHaveCount(0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c7_desktop_nudge_snoozed.png') });

    // 5. Verify Sleeping Hours server gate & VAPID report via authenticated browser fetch, then trigger awake nudge
    const apiChecks = await page.evaluate(async (apiUrl) => {
      const vapidRes = await fetch(`${apiUrl}/cs-mentor/nudges/vapid-status`, {
        credentials: 'include',
      });
      const vapidJson = await vapidRes.json();

      const sleepRes = await fetch(`${apiUrl}/cs-mentor/nudges/trigger`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nudgeType: 'daily_plan',
          explicitNow: '2026-11-20T23:00:00.000Z',
        }),
      });
      const sleepJson = await sleepRes.json();

      const awakeRes = await fetch(`${apiUrl}/cs-mentor/nudges/trigger`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nudgeType: 'daily_plan',
          explicitNow: '2026-11-20T12:00:00.000Z',
        }),
      });
      const awakeJson = await awakeRes.json();

      const exportRes = await fetch(`${apiUrl}/account/export`, {
        credentials: 'include',
      });
      const exportJson = await exportRes.json();

      return {
        vapidOk: vapidRes.ok && Boolean(vapidJson?.data?.webPushStatus?.requiresHttpsInProduction),
        sleepSkip: sleepJson?.data?.skipStatus,
        awakeDelivered: Boolean(awakeJson?.data?.delivered),
        exportHasNudges: Array.isArray(exportJson?.data?.csMentor?.nudges),
      };
    }, API_BASE);

    expect(apiChecks.vapidOk).toBe(true);
    expect(apiChecks.sleepSkip).toBe('skipped_sleeping');
    expect(apiChecks.awakeDelivered).toBe(true);
    expect(apiChecks.exportHasNudges).toBe(true);

    // 6. Reload to see new awake nudge -> Start 25m Timer from card -> verify timer starts & card becomes Started
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('cs-page-shell')).toBeVisible({ timeout: 25000 });
    const awakeCard = page.getByTestId('cs-card-nudge').last();
    await expect(awakeCard).toBeVisible();
    await expect(page.getByTestId('cs-unread-badge')).toContainText('1');

    await awakeCard.getByTestId('nudge-cta-start-timer').click();
    await expect(page.getByTestId('cs-strip-active-timer')).toBeVisible({ timeout: 15000 });
    await expect(awakeCard.getByTestId('nudge-status-pill')).toContainText(/started/i, {
      timeout: 15000,
    });
    await page.getByTestId('cs-strip-active-timer').getByRole('button', { name: 'Stop timer' }).click();
    await expect(page.getByTestId('cs-strip-active-timer')).toHaveCount(0, { timeout: 15000 });

    // Deliver one more nudge (bypassCap for test) -> Mute 24h from inline card -> inspect active mute in Preferences -> Unmute
    await page.evaluate(async (apiUrl) => {
      const res = await fetch(`${apiUrl}/cs-mentor/nudges/trigger`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nudgeType: 'stage_overdue',
          explicitNow: '2026-11-20T12:00:00.000Z',
          bypassCap: true,
        }),
      });
      if (!res.ok) throw new Error('Failed trigger');
    }, API_BASE);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('cs-page-shell')).toBeVisible({ timeout: 25000 });
    const muteTargetCard = page.getByTestId('cs-card-nudge').last();
    await muteTargetCard.getByTestId('nudge-mute-24h').click();
    await expect(muteTargetCard.getByTestId('nudge-status-pill')).toContainText(/dismissed/i, {
      timeout: 15000,
    });

    await page.getByTestId('cs-prefs-btn').click();
    await expect(page.getByTestId('nudge-mute-status')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('nudge-unmute')).toBeVisible();
    await page.getByTestId('nudge-mute-status').scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'c7_desktop_timer_from_nudge_and_mute.png'),
    });

    await page.getByTestId('nudge-unmute').click();
    await expect(page.getByTestId('nudge-mute-status')).toHaveCount(0, { timeout: 15000 });
    await page.getByRole('button', { name: /Close preferences/i }).click();

    // 7. Mobile 390x844 viewport: unread badge + nudge card + zero horizontal overflow + mobile Preferences sheet
    await page.evaluate(async (apiUrl) => {
      const res = await fetch(`${apiUrl}/cs-mentor/nudges/trigger`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nudgeType: 'daily_plan',
          explicitNow: '2026-11-20T12:00:00.000Z',
          bypassCap: true,
          bypassSleepingHours: true,
        }),
      });
      if (!res.ok) throw new Error('Failed mobile trigger');
    }, API_BASE);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('cs-page-shell')).toBeVisible({ timeout: 25000 });
    await expect(page.getByTestId('mobile-cs-badge')).toContainText('1');
    await expect(page.getByTestId('cs-unread-badge')).toContainText('1');

    const mobileCard = page.getByTestId('cs-card-nudge').last();
    await expect(mobileCard).toBeVisible();
    await mobileCard.scrollIntoViewIfNeeded();

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(mobileOverflow, 'Mobile 390px nudge view has horizontal overflow').toBeTruthy();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c7_mobile_390_nudge_and_badge.png') });

    await page.getByTestId('cs-prefs-btn').click();
    await expect(page.getByTestId('cs-prefs-sheet')).toBeVisible();
    await expect(page.getByTestId('cs-push-limits-note')).toBeVisible();
    const prefsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(prefsOverflow, 'Mobile 390px Preferences sheet has horizontal overflow').toBeTruthy();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c7_mobile_390_prefs_sheet.png') });

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join('; ')}`).toEqual([]);
    expect(
      consoleErrors.filter((e) => !e.includes('favicon')),
      `Console errors: ${consoleErrors.join('; ')}`
    ).toEqual([]);
  });
});
