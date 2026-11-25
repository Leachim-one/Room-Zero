import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const SCREENSHOT_DIR =
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_c1';

function getLagosTimeCandidates() {
  const now = new Date();
  const candidates = [];
  for (const offsetSec of [-60, 0, 60]) {
    const dt = new Date(now.getTime() + offsetSec * 1000);
    const hhmm24 = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Lagos',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(dt);
    const h12 = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Lagos',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
    candidates.push(hhmm24, h12, h12.replace(/\s?(AM|PM)/i, ''));
  }
  return candidates;
}

test.describe('Phase C1 CS Track Desktop & Mobile Verification', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('C1-E2E: 3-Destination Shell, Time Truth, Timer Reload, Stage Gate, Prefs & 390px Mobile', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const pageErrors = [];
    const consoleErrors = [];
    let capturingCsConsole = false;
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (capturingCsConsole && msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Fresh registration flow
    const uniqueEmail = `c1_e2e_${Date.now()}@roomzero.test`;
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('C1 Beginner');
    await page.getByPlaceholder('trainee@roomzero.org').fill(uniqueEmail);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/register'), { timeout: 15000 });

    // 2. Navigate to /cs -> Verify ONLY 3 destinations & Mentor default
    capturingCsConsole = true;
    await page.goto('/cs');
    await page.waitForSelector('[data-testid="cs-page-shell"]', { timeout: 25000 });

    const navButtons = page.locator('[aria-label="CS Track views"] > button');
    await expect(navButtons).toHaveCount(3);
    await expect(page.getByTestId('cs-nav-mentor')).toBeVisible();
    await expect(page.getByTestId('cs-nav-roadmap')).toBeVisible();
    await expect(page.getByTestId('cs-nav-build')).toBeVisible();

    await expect(page.getByTestId('cs-mentor-chat-home')).toBeVisible();
    await expect(page.getByTestId('cs-today-strip')).toContainText('Stage 1');
    await expect(page.getByTestId('cs-today-strip')).toContainText('JavaScript Basics I');
    await expect(page.getByTestId('cs-authoritative-clock')).toBeVisible();
    await expect(page.getByTestId('cs-card-plan').first()).toBeVisible();

    // 3. Ask "What time is it?" -> must match Africa/Lagos authoritative server clock
    const initialCount = await page.getByTestId('cs-msg-assistant').count();
    await page.getByTestId('cs-chat-input').fill('What time is it?');
    await page.getByTestId('cs-chat-send').click();

    await expect(page.getByTestId('cs-msg-assistant')).toHaveCount(initialCount + 1, {
      timeout: 30000,
    });
    await expect(page.getByTestId('cs-msg-streaming')).toHaveCount(0, { timeout: 30000 });

    const timeReplyText = await page.getByTestId('cs-msg-assistant').last().innerText();
    const validCandidates = getLagosTimeCandidates();
    const matchedClock = validCandidates.some((c) => timeReplyText.toLowerCase().includes(c.toLowerCase()));
    expect(matchedClock, `Expected authoritative Lagos time (${validCandidates.join(' | ')}) in reply: ${timeReplyText}`).toBeTruthy();

    // 4. Start 25m timer via chat & verify persistence across hard reload
    const countBeforeTimer = await page.getByTestId('cs-msg-assistant').count();
    await page.getByTestId('cs-chat-input').fill('Start a 25 minute timer');
    await page.getByTestId('cs-chat-send').click();

    await expect(page.getByTestId('cs-msg-assistant')).toHaveCount(countBeforeTimer + 1, {
      timeout: 30000,
    });
    await expect(page.getByTestId('cs-strip-active-timer')).toBeVisible({ timeout: 10000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('cs-strip-active-timer')).toBeVisible({ timeout: 15000 });

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c1_desktop_mentor.png') });

    // 5. Switch to Roadmap -> Stage 1 JS Variables first & expanded
    await page.getByTestId('cs-nav-roadmap').click();
    await expect(page.getByTestId('cs-roadmap-view')).toBeVisible();
    const firstStage = page.locator('[data-testid^="roadmap-stage-"]').first();
    await expect(firstStage).toHaveAttribute('data-testid', 'roadmap-stage-s1_js_vars');
    await expect(firstStage).toContainText('JavaScript Basics I: Variables, Types & Strings');
    await expect(firstStage.getByRole('button', { name: /Explain Simply/i }).first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c1_desktop_roadmap.png') });

    // 6. Switch to Build -> Portfolio Primer + Stage 1 Gate Lock on l0:p:0
    await page.getByTestId('cs-nav-build').click();
    await expect(page.getByTestId('cs-build-view')).toBeVisible();
    await expect(page.getByTestId('cs-portfolio-primer')).toContainText('4 Core Builds');
    const lockedCalc = page.getByTestId('build-project-l0:p:0');
    await expect(lockedCalc).toBeVisible();
    await expect(lockedCalc).toHaveAttribute('data-locked', 'true');
    await expect(lockedCalc).toContainText(/Stage 3/i);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c1_desktop_build.png') });

    // 7. Open Preferences Sheet -> Voice, Sleeping Hours (22:00 - 06:30), Telegram/Email
    await page.getByTestId('cs-prefs-btn').click();
    const prefsSheet = page.getByTestId('cs-prefs-sheet');
    await expect(prefsSheet).toBeVisible();
    await expect(page.getByTestId('sleeping-hours-start')).toHaveValue('22:00');
    await expect(page.getByTestId('sleeping-hours-end')).toHaveValue('06:30');
    await expect(prefsSheet).toContainText('Drill Instructor');
    await expect(prefsSheet).toContainText('Optional Telegram Bot');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c1_desktop_prefs.png') });
    await page.getByRole('button', { name: 'Close preferences' }).click();

    // Stop timer cleanly
    await page.getByRole('button', { name: 'Stop timer' }).click();
    await expect(page.getByTestId('cs-strip-start-timer')).toBeVisible({ timeout: 10000 });

    // 8. Mobile 390x844 Walkthrough (zero horizontal overflow)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/cs');
    await expect(page.getByTestId('cs-mentor-chat-home')).toBeVisible({ timeout: 15000 });
    const mobileOverflowMentor = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(mobileOverflowMentor, 'Mobile Mentor view has horizontal overflow').toBeTruthy();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c1_mobile_390_mentor.png') });

    await page.getByTestId('cs-nav-roadmap').click();
    await expect(page.getByTestId('cs-roadmap-view')).toBeVisible();
    const mobileOverflowRoadmap = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(mobileOverflowRoadmap, 'Mobile Roadmap view has horizontal overflow').toBeTruthy();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c1_mobile_390_roadmap.png') });

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join('; ')}`).toEqual([]);
    expect(
      consoleErrors.filter((e) => !e.includes('favicon')),
      `Console errors: ${consoleErrors.join('; ')}`
    ).toEqual([]);
  });
});
