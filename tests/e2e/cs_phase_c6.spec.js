import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const SCREENSHOT_DIR =
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_c6';

const API_BASE = 'http://localhost:5000/api/v1';

test.describe('Phase C6 Career Counsellor in Chat & Friend Advice Evaluation E2E', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('C6-E2E: AI-Era Career Card + Pinned Plan + Adjacent Branch Plan + Friend Notes (Scam / Stage Fit / Relevant Plan) + Proactive Check-In & 390px Mobile', async ({
    browser,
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

    // 1. Register Learner A
    const emailA = `c6_e2e_${Date.now()}@roomzero.test`;
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('C6 Explorer');
    await page.getByPlaceholder('trainee@roomzero.org').fill(emailA);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/register'), { timeout: 15000 });

    capturing = true;
    await page.goto('/cs');
    await expect(page.getByTestId('cs-onboarding-card')).toBeVisible({ timeout: 25000 });
    await page.getByTestId('cs-onboarding-card').getByRole('button', { name: /Skip/i }).click();

    // Assert zero new pages or sub-navbars (still strictly 3 primary destinations)
    await expect(page.locator('[aria-label="CS Track views"] > button')).toHaveCount(3);

    // 2. Verify Pinned Plan Bar works inside chat
    const pinnedBar = page.getByTestId('cs-pinned-plan-bar');
    await expect(pinnedBar).toBeVisible();
    await expect(pinnedBar).toContainText('Pinned Plan · v1');
    await page.getByTestId('cs-pinned-plan-toggle').click();
    await expect(page.getByTestId('cs-pinned-plan-panel')).toBeVisible();
    await page.getByTestId('cs-pinned-plan-toggle').click();
    await expect(page.getByTestId('cs-pinned-plan-panel')).toHaveCount(0);

    // 3. Ask AI-era career question directly in chat -> balanced assessment card inside chat
    const msgBeforePaths = await page.getByTestId('cs-msg-assistant').count();
    await page.getByTestId('cs-chat-input').fill('Will AI replace full-stack developers?');
    await page.getByTestId('cs-chat-send').click();

    await expect(page.getByTestId('cs-msg-assistant')).toHaveCount(msgBeforePaths + 1, {
      timeout: 35000,
    });
    const pathsCard = page.getByTestId('cs-card-paths').last();
    await expect(pathsCard).toBeVisible({ timeout: 10000 });
    await expect(pathsCard.getByTestId('cs-paths-date')).toContainText(/As of \d{4}-\d{2}-\d{2}/);
    await expect(pathsCard.getByTestId('cs-paths-provenance')).toContainText(/Live Search|General Knowledge/);
    await expect(pathsCard.getByTestId('cs-paths-unknowns')).toBeVisible();
    await expect(pathsCard.getByTestId('cs-path-explore-cloud_devops')).toBeVisible();
    await expect(pathsCard.getByTestId('cs-path-explore-appsec_security')).toBeVisible();
    await expect(pathsCard.getByTestId('cs-path-explore-data_engineering')).toBeVisible();
    await expect(pathsCard.getByTestId('cs-path-explore-ai_engineering')).toBeVisible();
    await expect(pathsCard.getByTestId('cs-path-explore-qa_automation')).toBeVisible();
    await expect(pathsCard).toContainText('No income guarantees');

    await pathsCard.locator('span').first().scrollIntoViewIfNeeded();
    await page.evaluate(() => {
      const card = Array.from(document.querySelectorAll('[data-testid="cs-card-paths"]')).pop();
      const feed = document.querySelector('[data-testid="cs-chat-feed"]');
      if (card && feed) {
        feed.scrollTop = Math.max(0, card.offsetTop - 80);
      }
    });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c6_desktop_ai_paths_card.png') });

    // 4. Explore adjacent path (Cloud & DevOps) in Plan Card & accept right from Pinned Plan Bar
    await pathsCard.getByTestId('cs-path-explore-cloud_devops').click();
    await expect(page.getByTestId('cs-pinned-plan-bar')).toContainText('v2', { timeout: 15000 });
    await expect(page.getByTestId('cs-pinned-plan-bar')).toContainText('Proposed — Review');
    await expect(page.getByTestId('cs-pinned-plan-bar')).toContainText('Cloud & DevOps');

    await page.getByTestId('cs-pinned-plan-toggle').click();
    await expect(page.getByTestId('cs-pinned-plan-panel')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c6_desktop_pinned_plan_explore.png') });

    await page.getByTestId('cs-pinned-plan-accept-btn').click();
    await expect(page.getByTestId('cs-pinned-plan-bar')).toContainText('Active Plan', {
      timeout: 15000,
    });
    await page.getByTestId('cs-pinned-plan-toggle').click();

    // 5. Friend Note #1: Scam / get-rich-quick -> red_flag_scam & Plan stays v2
    await page.getByTestId('cs-chip-friend-tip').click();
    await expect(page.getByTestId('cs-chat-input')).toHaveValue('My friend told me: ');

    const msgBeforeScam = await page.getByTestId('cs-msg-assistant').count();
    await page
      .getByTestId('cs-chat-input')
      .fill('My friend told me: Join a guaranteed 50% weekly forex ROI signal group and deposit N50k today');
    await page.getByTestId('cs-chat-send').click();

    await expect(page.getByTestId('cs-msg-assistant')).toHaveCount(msgBeforeScam + 1, {
      timeout: 35000,
    });
    const scamCard = page.getByTestId('cs-card-friend-verdict').last();
    await expect(scamCard).toBeVisible();
    await expect(scamCard.getByTestId('cs-friend-verdict-badge')).toContainText(/red flag scam/i);
    await expect(scamCard).toContainText('Kept out of your active study plan');
    await expect(page.getByTestId('cs-pinned-plan-bar')).toContainText('Pinned Plan · v2');
    await scamCard.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c6_desktop_friend_scam_blocked.png') });

    // 6. Friend Note #2: Legitimate Stage 8+ freelance Paystack pitch on Stage 1 -> save_for_later & Plan stays v2
    const msgBeforeLate = await page.getByTestId('cs-msg-assistant').count();
    await page
      .getByTestId('cs-chat-input')
      .fill('My friend said start charging Lagos clinics for full-stack Paystack SaaS websites now');
    await page.getByTestId('cs-chat-send').click();

    await expect(page.getByTestId('cs-msg-assistant')).toHaveCount(msgBeforeLate + 1, {
      timeout: 35000,
    });
    const lateCard = page.getByTestId('cs-card-friend-verdict').last();
    await expect(lateCard).toBeVisible();
    await expect(lateCard.getByTestId('cs-friend-verdict-badge')).toContainText(/save for later/i);
    await expect(lateCard).toContainText('Stage 8');
    await expect(lateCard).toContainText('Kept out of your active study plan');
    await expect(page.getByTestId('cs-pinned-plan-bar')).toContainText('Pinned Plan · v2');

    // 7. Friend Note #3: Relevant Stage 1 habit (daily JS exercises + GitHub README) -> relevant_now & proposes Plan v3
    const msgBeforeFit = await page.getByTestId('cs-msg-assistant').count();
    await page
      .getByTestId('cs-chat-input')
      .fill('My friend suggested I practice JavaScript variable scripts daily and push clean READMEs on GitHub');
    await page.getByTestId('cs-chat-send').click();

    await expect(page.getByTestId('cs-msg-assistant')).toHaveCount(msgBeforeFit + 1, {
      timeout: 35000,
    });
    const fitCard = page.getByTestId('cs-card-friend-verdict').last();
    await expect(fitCard).toBeVisible();
    await expect(fitCard.getByTestId('cs-friend-verdict-badge')).toContainText(/relevant now/i);
    await expect(fitCard).toContainText('Proposed in a Plan Card below');
    await expect(page.getByTestId('cs-pinned-plan-bar')).toContainText('v3', { timeout: 15000 });
    await fitCard.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c6_desktop_friend_stage_fit_and_plan.png') });

    // 8. Mobile 390x844 layout & zero horizontal overflow check
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(mobileOverflow, 'Mobile 390px Career Chat has horizontal overflow').toBeTruthy();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c6_mobile_390_career_chat.png') });

    // 9. Fresh Learner B: AI fear in onboarding automatically triggers Proactive Career Check-In without asking
    const context2 = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page2 = await context2.newPage();
    let capturingPage2 = false;
    page2.on('pageerror', (err) => pageErrors.push(err.message));
    page2.on('console', (msg) => {
      if (capturingPage2 && msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const emailB = `c6_proactive_${Date.now()}@roomzero.test`;
    await page2.goto('/register');
    await page2.getByPlaceholder('Kiyotaka').fill('C6 Proactive');
    await page2.getByPlaceholder('trainee@roomzero.org').fill(emailB);
    await page2.locator('input[type="password"]').fill('TestPass123!');
    await page2.getByRole('button', { name: /Begin Training/i }).click();
    await page2.waitForURL((url) => !url.pathname.includes('/register'), { timeout: 15000 });

    capturingPage2 = true;
    await page2.goto('/cs');
    await expect(page2.getByTestId('cs-page-shell')).toBeVisible({ timeout: 25000 });

    await page2.evaluate(async (apiUrl) => {
      const res = await fetch(`${apiUrl}/cs-mentor/onboarding`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dailyAvailableHours: 2.5,
          goals: 'Build full-stack web skills and earn legitimately online',
          fears: 'Afraid AI improves every month and replaces beginner developers',
        }),
      });
      if (!res.ok) throw new Error(`Onboarding update failed (${res.status})`);
    }, API_BASE);

    await page2.reload({ waitUntil: 'domcontentloaded' });
    await expect(page2.getByTestId('cs-card-paths').first()).toBeVisible({ timeout: 25000 });
    await expect(page2.getByTestId('cs-card-paths').first()).toContainText('Proactive Check-In');
    await page2.evaluate(() => {
      const card = document.querySelector('[data-testid="cs-card-paths"]');
      const feed = document.querySelector('[data-testid="cs-chat-feed"]');
      if (card && feed) {
        feed.scrollTop = Math.max(0, card.offsetTop - 90);
      }
    });
    await page2.screenshot({
      path: path.join(SCREENSHOT_DIR, 'c6_desktop_proactive_career_checkin.png'),
    });
    await context2.close();

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join('; ')}`).toEqual([]);
    expect(
      consoleErrors.filter((e) => !e.includes('favicon')),
      `Console errors: ${consoleErrors.join('; ')}`
    ).toEqual([]);
  });
});
