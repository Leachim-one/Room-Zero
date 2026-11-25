import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const SCREENSHOT_DIR =
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/cs_c5';

test.describe('Phase C5 Portfolio Guidance, Config-Driven Standard, SSRF Guard & Evidence Review E2E', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('C5-E2E: Portfolio Primer + Tunable Standard (5 -> 3 -> 5 Reload) + SSRF Live URL Block + GitHub Profile Evidence Review + History & 390px Mobile', async ({
    page,
  }) => {
    test.setTimeout(120000);

    const pageErrors = [];
    const consoleErrors = [];
    let capturing = false;
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (capturing && msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Fresh registration
    const email = `c5_e2e_${Date.now()}@roomzero.test`;
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('C5 Builder');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/register'), { timeout: 15000 });

    capturing = true;
    await page.goto('/cs');
    await expect(page.getByTestId('cs-onboarding-card')).toBeVisible({ timeout: 25000 });
    await page.getByTestId('cs-onboarding-card').getByRole('button', { name: /Skip/i }).click();

    // 2. Open Build View & verify Portfolio Primer + 5-Build Standard
    await page.getByTestId('cs-nav-build').click();
    await expect(page.getByTestId('cs-build-view')).toBeVisible({ timeout: 15000 });

    const primer = page.getByTestId('cs-portfolio-primer');
    await expect(primer).toBeVisible();
    await expect(page.getByTestId('portfolio-progress-pill')).toContainText('0 / 5 verified', {
      timeout: 15000,
    });
    await expect(primer).toContainText('75%+ evidence score');
    await expect(page.getByTestId('portfolio-archetype-personal_site')).toBeVisible();
    await expect(page.getByTestId('portfolio-archetype-problem_solving_capstone')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c5_desktop_portfolio_primer.png') });

    // 3. Tune Standard from 5 Builds -> 3 Builds (Horizon-1 Lean) + 80% Bar & verify reload persistence
    await page.getByTestId('portfolio-tune-toggle').click();
    await expect(page.getByTestId('portfolio-tune-panel')).toBeVisible();
    await page.getByTestId('portfolio-preset-horizon1_lean').click();
    await expect(page.getByTestId('portfolio-preset-horizon1_lean')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.getByTestId('portfolio-threshold-input').fill('80');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c5_desktop_portfolio_standard_tune.png') });

    await page.getByTestId('portfolio-standard-save').click();
    await expect(page.getByTestId('portfolio-progress-pill')).toContainText('0 / 3 verified', {
      timeout: 12000,
    });
    await expect(page.getByTestId('portfolio-archetype-problem_solving_capstone')).toHaveCount(0);

    await page.reload();
    await page.getByTestId('cs-nav-build').click();
    await expect(page.getByTestId('portfolio-progress-pill')).toContainText('0 / 3 verified', {
      timeout: 15000,
    });

    // Restore 5-build standard
    await page.getByTestId('portfolio-tune-toggle').click();
    await page.getByTestId('portfolio-preset-core_plus_capstone').click();
    await page.getByTestId('portfolio-threshold-input').fill('75');
    await page.getByTestId('portfolio-standard-save').click();
    await expect(page.getByTestId('portfolio-progress-pill')).toContainText('0 / 5 verified', {
      timeout: 12000,
    });

    // 4. Submit SSRF-blocked localhost Live URL -> honest Not Ready Yet + SSRF Security Block + 3 next actions
    const reviewForm = page.getByTestId('portfolio-review-form');
    await reviewForm.scrollIntoViewIfNeeded();
    await page.getByTestId('portfolio-archetype-select').selectOption('personal_site');
    await page.getByTestId('portfolio-title-input').fill('Localhost Draft Site');
    await page.getByTestId('portfolio-live-input').fill('http://127.0.0.1:5000');
    await page.getByTestId('portfolio-notes-input').fill('Testing SSRF live URL security block');
    await page.getByTestId('portfolio-review-submit').click();

    const reviewCard = page.getByTestId('portfolio-review-card');
    await expect(reviewCard).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('portfolio-verdict-badge')).toContainText('Not Ready Yet');
    await expect(reviewCard).toContainText('SSRF Security Block');
    await expect(page.getByTestId('portfolio-checklist')).toBeVisible();
    await expect(reviewCard).toContainText('Next 3 Concrete Actions');
    await reviewCard.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c5_desktop_review_ssrf_blocked.png') });

    // 5. Submit Full GitHub Profile Review -> verify 6-item deterministic checklist & evidence card
    await reviewForm.scrollIntoViewIfNeeded();
    await page.getByTestId('portfolio-target-profile').click();
    await page.getByTestId('portfolio-title-input').fill('Octocat Profile Audit');
    await page.getByTestId('portfolio-github-input').fill('https://github.com/octocat');
    await page
      .getByTestId('portfolio-notes-input')
      .fill(
        'Problem: needed an end-to-end profile review test with trade-off analysis and deterministic evidence checks.'
      );
    await page.getByTestId('portfolio-review-submit').click();

    await expect(reviewCard).toContainText('Octocat Profile Audit', { timeout: 25000 });
    await expect(page.getByTestId('portfolio-checklist')).toBeVisible();
    await reviewCard.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c5_desktop_review_card_checklist.png') });

    // 6. Reload and confirm persisted Review History shows both reviews
    await page.reload();
    await page.getByTestId('cs-nav-build').click();
    const historySection = page.getByTestId('portfolio-review-history');
    await expect(historySection).toBeVisible({ timeout: 15000 });
    await expect(historySection).toContainText('Review History (2)');
    await expect(historySection).toContainText('Octocat Profile Audit');
    await expect(historySection).toContainText('Localhost Draft Site');
    await historySection.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c5_desktop_review_history.png') });

    // 7. Mobile 390x844 check -> zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('portfolio-review-card').scrollIntoViewIfNeeded();
    const mobileOk = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(mobileOk, 'Mobile 390px Build & Portfolio Review view has horizontal overflow').toBeTruthy();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'c5_mobile_390_build_portfolio.png') });

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
  });
});
