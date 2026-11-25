import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const SCREENSHOT_DIR =
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_c2';

test.describe('Phase C2 Stages, Timers, Onboarding, Diagnostic & Plan Card Verification', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('C2-E2E: Conversational Onboarding -> PlanCard v2 Accept -> Diagnostic -> Ready-for-Test Roadmap -> Chat Timer -> 390px Mobile', async ({
    page,
  }) => {
    test.setTimeout(150000);

    const pageErrors = [];
    const consoleErrors = [];
    let capturingCsConsole = false;
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (capturingCsConsole && msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Fresh registration
    const uniqueEmail = `c2_e2e_${Date.now()}@roomzero.test`;
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('C2 Trainee');
    await page.getByPlaceholder('trainee@roomzero.org').fill(uniqueEmail);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/register'), { timeout: 15000 });

    // Capture mobile screenshot of non-blocking Onboarding Card first before completing onboarding
    capturingCsConsole = true;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/cs');
    await expect(page.getByTestId('cs-onboarding-card')).toBeVisible({ timeout: 25000 });
    const mobileOnboardingOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(mobileOnboardingOverflow, 'Mobile 390px Onboarding view has horizontal overflow').toBeTruthy();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c2_mobile_390_onboarding.png') });

    // Switch back to Desktop 1280x860 for core workflow
    await page.setViewportSize({ width: 1280, height: 860 });
    await expect(page.getByTestId('cs-onboarding-card')).toBeVisible();

    // 2. Onboarding: pick 2h/day & Internship / Work weekdays -> Build My Starter Plan -> Accept Plan v2 -> check Plan History
    await page.getByTestId('onb-hours-2').click();
    await page.getByTestId('onb-schedule-internship-work-weekdays').click();
    await page.getByTestId('cs-onboarding-submit').click();

    await expect(page.getByTestId('cs-plan-accept-btn').first()).toBeVisible({ timeout: 15000 });
    await page.getByTestId('cs-plan-accept-btn').first().click();
    await expect(page.getByTestId('cs-plan-accept-btn')).toHaveCount(0, { timeout: 10000 });

    await expect(page.getByTestId('cs-plan-history-toggle').first()).toBeVisible();
    await expect(page.getByTestId('cs-plan-history-toggle').first()).toContainText('2 versions');
    await page.getByTestId('cs-plan-history-toggle').first().click();
    await expect(page.getByTestId('cs-plan-history-list').first()).toContainText('v2');
    await expect(page.getByTestId('cs-plan-history-list').first()).toContainText('v1');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c2_desktop_onboarding_plancard.png') });

    // 3. Optional Placement Diagnostic via Preferences Sheet -> answer Stage 1 (2/2), miss Stage 2 -> submit -> unlocks Stage 2
    await page.getByTestId('cs-prefs-btn').click();
    await expect(page.getByTestId('cs-prefs-sheet')).toBeVisible();
    await page.getByTestId('cs-prefs-diagnostic-btn').click();

    const diagModal = page.getByTestId('cs-diagnostic-modal');
    await expect(diagModal).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('diag-q-diag_s1_1')).toBeVisible({ timeout: 10000 });

    await page.getByTestId('diag-opt-diag_s1_1-2').click(); // const
    await page.getByTestId('diag-opt-diag_s1_2-2').click(); // Hi from Lagos
    await page.getByTestId('diag-opt-diag_s2_1-0').click(); // intentional wrong on Stage 2
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c2_desktop_diagnostic.png') });

    await page.getByTestId('diag-submit-btn').click();
    await expect(diagModal).toHaveCount(0, { timeout: 15000 });
    await expect(page.getByTestId('cs-today-strip')).toContainText('Stage 2', { timeout: 15000 });

    // 4. Roadmap view -> 4 grouped milestones, Stage 1 passed, Stage 2 active & expanded -> toggle all 2 topics -> Ready for Test
    await page.getByTestId('cs-nav-roadmap').click();
    await expect(page.getByTestId('cs-roadmap-view')).toBeVisible();
    await expect(page.getByTestId('roadmap-group-beginner')).toBeVisible();
    await expect(page.getByTestId('roadmap-group-core')).toBeVisible();
    await expect(page.getByTestId('stage-status-pill-s1_js_vars')).toContainText('Passed');
    await expect(page.getByTestId('stage-status-pill-s2_js_ops')).toContainText('Active Stage');

    await page.getByTestId('roadmap-toggle-l0:t:2').click();
    await page.getByTestId('roadmap-toggle-l0:t:3').click();
    await expect(page.getByTestId('stage-status-pill-s2_js_ops')).toContainText('Ready for Test', {
      timeout: 15000,
    });
    await expect(page.getByTestId('cs-strip-ready-for-test')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c2_desktop_roadmap_stages.png') });

    // Mobile 390x844 Roadmap screenshot + overflow check
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileRoadmapOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(mobileRoadmapOverflow, 'Mobile 390px Roadmap view has horizontal overflow').toBeTruthy();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c2_mobile_390_roadmap.png') });

    // 5. Return to Desktop -> Mentor -> Chat Timer + Reload persistence + Pause/Resume/Stop
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.getByTestId('cs-nav-mentor').click();
    await expect(page.getByTestId('cs-mentor-chat-home')).toBeVisible();

    const msgCountBefore = await page.getByTestId('cs-msg-assistant').count();
    await page.getByTestId('cs-chat-input').fill('Start a 25 minute timer');
    await page.getByTestId('cs-chat-send').click();

    await expect(page.getByTestId('cs-msg-assistant')).toHaveCount(msgCountBefore + 1, {
      timeout: 30000,
    });
    await expect(page.getByTestId('cs-strip-active-timer')).toBeVisible({ timeout: 10000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('cs-strip-active-timer')).toBeVisible({ timeout: 25000 });

    await page.getByRole('button', { name: 'Pause timer' }).click();
    await expect(page.getByRole('button', { name: 'Resume timer' })).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: 'Resume timer' }).click();
    await expect(page.getByRole('button', { name: 'Pause timer' })).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c2_desktop_chat_timer.png') });

    await page.getByRole('button', { name: 'Stop timer' }).click();
    await expect(page.getByTestId('cs-strip-start-timer')).toBeVisible({ timeout: 10000 });

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join('; ')}`).toEqual([]);
    expect(
      consoleErrors.filter((e) => !e.includes('favicon')),
      `Console errors: ${consoleErrors.join('; ')}`
    ).toEqual([]);
  });
});
