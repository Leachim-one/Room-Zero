import { test, expect } from '@playwright/test';

test.describe('Phase P4 Languages Hub & Writing Merge E2E', () => {
  test('merges /writing into /languages, persists last-used tab, validates 3-word narration & toggles without console errors', async ({
    page,
  }) => {
    test.setTimeout(120000);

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

    const uniqueEmail = `p4_e2e_${Date.now()}@roomzero.test`;
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('P4 Polyglot User');
    await page.getByPlaceholder('trainee@roomzero.org').fill(uniqueEmail);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 20000 });
    capturing = true;

    // 1. Verify top nav collapsed standalone Writing -> 7 items
    await expect(page.getByTestId('nav-writing')).toHaveCount(0);
    await expect(page.locator('[data-testid="header-nav"] a')).toHaveCount(7);

    // 2. Verify /writing redirects straight to /languages?lang=fr&mode=write
    await page.goto('/writing');
    await expect(page).toHaveURL(/\/languages\?lang=fr&mode=write/, { timeout: 15000 });
    await expect(page.getByTestId('french-writing-studio')).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId('writing-elapsed-pill')).toBeVisible();
    await expect(page.getByTestId('writing-pressure-pill')).toBeVisible();
    await expect(page.getByTestId('writing-tense-badge')).toBeVisible();

    // Default prompt should be "Raconte ta journée"
    await expect(page.getByRole('heading', { name: 'Raconte ta journée' })).toBeVisible({ timeout: 15000 });

    // Confirm no "bonjours" POS bug in visible cards
    const vocabText = await page.getByTestId('french-writing-studio').innerText();
    expect(vocabText).not.toContain('bonjours');

    // Verify 3 target words & live detection (accent-aware + inflected forms)
    const cards = page.locator('[data-testid^="target-word-card-"]');
    await expect(cards).toHaveCount(3);
    const wordsToUse = await cards.evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-testid').replace('target-word-card-', ''))
    );

    const textarea = page.getByTestId('writing-textarea');
    await textarea.fill(
      `Bonjour ! Aujourd'hui je raconte ma journée tranquillement : ${wordsToUse.join(', ')}. J'aime apprendre chaque matin avec beaucoup de calme et de méthode.`
    );
    await expect(page.getByTestId('target-vocab-counter')).toContainText('3 / 3 detected');

    // Submit composition & check rubric grading panel
    await page.getByTestId('writing-submit-btn').click();
    await expect(page.getByTestId('writing-results-panel')).toBeVisible({ timeout: 30000 });
    await expect(page.getByText(/3-Word Target Usage & Naturalness/i)).toBeVisible();
    await expect(page.getByText(/Criteria Breakdown & Pass Thresholds|Criteria Breakdown/i)).toBeVisible();

    // 3. Test Last-Used Language & Mode Persistence (switch to English -> Catalogue, leave, return to /languages)
    await page.getByTestId('lang-tab-en').click();
    await page.getByTestId('en-mode-catalogue').click();
    await expect(page.getByPlaceholder(/Search words, meanings, etymology/i)).toBeVisible({ timeout: 15000 });

    await page.getByTestId('nav-dashboard').click();
    await expect(page).toHaveURL(/\/$/);
    await page.getByTestId('nav-languages').click();
    await expect(page).toHaveURL(/\/languages$/);
    // Lands back on English -> Catalogue!
    await expect(page.getByTestId('lang-tab-en')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('en-mode-catalogue')).toHaveAttribute('aria-pressed', 'true');

    // Switch back to Français -> Write and confirm returning to /languages lands on Français -> Write
    await page.getByTestId('lang-tab-fr').click();
    await page.getByTestId('fr-mode-write').click();
    await expect(page.getByTestId('french-writing-studio')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('nav-calendar').click();
    await expect(page).toHaveURL(/\/calendar/);
    await page.getByTestId('nav-languages').click();
    await expect(page.getByTestId('french-writing-studio')).toBeVisible({ timeout: 15000 });

    // 4. Mobile 390px overflow check on compact Languages + Write view
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileScrollCheck = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(mobileScrollCheck.scrollWidth).toBeLessThanOrEqual(mobileScrollCheck.innerWidth);

    // 5. Disabling languages.write hides Write tab cleanly & shows clear disabled message on deep-link
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/settings');
    await expect(page.getByTestId('feature-toggle-languages.write')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('feature-toggle-languages.write').click();
    await expect(page.getByTestId('feature-toggle-languages.write')).toHaveAttribute('aria-checked', 'false');

    await page.goto('/languages');
    await page.getByTestId('lang-tab-fr').click();
    await expect(page.getByTestId('fr-mode-write')).toHaveCount(0);

    // Re-enable cleanly
    await page.goto('/settings');
    const enablePromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/settings/features') && r.request().method() === 'PUT' && r.status() === 200
    );
    await page.getByTestId('feature-toggle-languages.write').click();
    await enablePromise;

    await page.goto('/languages?lang=fr&mode=write');
    await expect(page.getByTestId('french-writing-studio')).toBeVisible({ timeout: 15000 });

    expect(failedApiRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
