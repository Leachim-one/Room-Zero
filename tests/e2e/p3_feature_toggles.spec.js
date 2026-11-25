import { test, expect } from '@playwright/test';

test.describe('Phase P3 Settings Feature Toggles E2E', () => {
  test('derives nav/dashboard/calendar, checks 1280/1366/1536 overflow, syncs tabs, guards deep-link vs back-redirect, restores identically & preserves toggles on reset', async ({
    browser,
  }) => {
    test.setTimeout(120000);

    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    const failedApiRequests = [];
    let capturing = false;

    const attachMonitors = (p) => {
      p.on('console', (msg) => {
        if (capturing && msg.type() === 'error') consoleErrors.push(msg.text());
      });
      p.on('pageerror', (err) => {
        if (capturing) pageErrors.push(err.message);
      });
      p.on('response', (resp) => {
        if (capturing && resp.url().includes('localhost:5000') && resp.status() >= 400) {
          failedApiRequests.push(`${resp.status()} ${resp.url()}`);
        }
      });
    };
    attachMonitors(page);

    const uniqueEmail = `p3_e2e_${Date.now()}@roomzero.test`;
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('P3 Toggle User');
    await page.getByPlaceholder('trainee@roomzero.org').fill(uniqueEmail);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 20000 });
    capturing = true;

    // 1. Desktop Nav zero-overflow checks at 1280, 1366, and 1536 px with ALL features ON
    for (const width of [1280, 1366, 1536]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(page.getByTestId('header-nav')).toBeVisible();
      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const header = document.querySelector('[data-testid="app-header"]');
        const links = Array.from(document.querySelectorAll('[data-testid="header-nav"] a'));
        const tops = links.map((el) => Math.round(el.getBoundingClientRect().top));
        const bottoms = links.map((el) => Math.round(el.getBoundingClientRect().bottom));
        return {
          docScrollWidth: doc.scrollWidth,
          innerWidth: window.innerWidth,
          headerScrollWidth: header?.scrollWidth || 0,
          headerClientWidth: header?.clientWidth || 0,
          linkCount: links.length,
          distinctTops: new Set(tops).size,
          maxHeightDiff: Math.max(...bottoms) - Math.min(...tops),
        };
      });
      expect(metrics.linkCount).toBe(7);
      expect(metrics.distinctTops, `Nav links wrapped at ${width}px`).toBe(1);
      expect(metrics.docScrollWidth, `Document overflow at ${width}px`).toBeLessThanOrEqual(metrics.innerWidth);
      expect(metrics.headerScrollWidth, `Header overflow at ${width}px`).toBeLessThanOrEqual(metrics.headerClientWidth);
    }

    await page.setViewportSize({ width: 1280, height: 860 });

    // Capture Baseline Dashboard cards & Calendar pills before disabling anything
    const getVisibleNavKeys = async (p) =>
      p.evaluate(() =>
        Array.from(document.querySelectorAll('[data-testid^="nav-"]'))
          .filter((el) => el.getAttribute('data-testid')?.startsWith('nav-') && el.getAttribute('data-testid') !== 'nav-preview-dashboard' && !el.getAttribute('data-testid')?.startsWith('nav-preview-'))
          .map((el) => el.getAttribute('data-testid'))
      );

    const baselineNavKeys = await getVisibleNavKeys(page);
    expect(baselineNavKeys).toEqual([
      'nav-dashboard',
      'nav-cs',
      'nav-drills',
      'nav-languages',
      'nav-bodyweight',
      'nav-chess',
      'nav-calendar',
    ]);

    await expect(page.getByTestId('dashboard-mini-apps-grid')).toBeVisible({ timeout: 15000 });
    const baselineMiniApps = await page
      .locator('[data-testid="dashboard-mini-apps-grid"] h3')
      .allTextContents();
    expect(baselineMiniApps.length).toBe(5);

    await page.goto('/calendar');
    await expect(page.getByTestId('calendar-page')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('calendar-filter-drills')).toBeVisible();
    const baselineCalendarPills = await page
      .locator('[data-testid^="calendar-filter-"]')
      .allTextContents();

    // Visit /drills BEFORE turning it off, then click Settings (real SPA history!)
    await page.goto('/drills');
    await expect(page.getByTestId('btn-settings')).toBeVisible({ timeout: 15000 });

    // 2. Navigate via SPA click to /settings: verify non-toggleable exclusions & no lock icons
    await page.getByTestId('btn-settings').click();
    await expect(page).toHaveURL(/\/settings$/);
    const featuresCard = page.getByTestId('settings-features-card');
    await expect(featuresCard).toBeVisible();
    await expect(page.getByTestId('feature-toggle-dashboard')).toHaveCount(0);
    await expect(page.getByTestId('feature-toggle-calendar')).toHaveCount(0);
    await expect(page.getByTestId('feature-toggle-cs')).toHaveCount(0);
    await expect(featuresCard.locator('svg.lucide-lock')).toHaveCount(0);

    // Mark window to verify zero full-page reload on toggling
    await page.evaluate(() => {
      window.__p3NoReloadMarker = 'alive';
    });

    // Open second tab on Dashboard to verify cross-tab live sync
    const tab2 = await context.newPage();
    attachMonitors(tab2);
    await tab2.goto('/');
    await expect(tab2.getByTestId('dashboard-mini-apps-grid')).toBeVisible({ timeout: 15000 });

    // 3. Toggle Drills, French Writing Studio, and Body Forge OFF instantaneously without reload
    await page.getByTestId('feature-toggle-drills').click();
    await page.getByTestId('feature-toggle-languages.write').click();
    await page.getByTestId('feature-toggle-bodyweight').click();

    await expect(page.getByTestId('feature-toggle-drills')).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('feature-toggle-languages.write')).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('feature-toggle-bodyweight')).toHaveAttribute('aria-checked', 'false');
    // Parent cascade disables Bodyweight children + hides Body Forge settings card cleanly
    await expect(page.getByTestId('feature-toggle-bodyweight.cardio')).toBeDisabled();
    await expect(page.getByTestId('feature-toggle-bodyweight.cardio')).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('settings-quiet-hours-card')).toHaveCount(0);

    // No reload happened and header nav updated live
    expect(await page.evaluate(() => window.__p3NoReloadMarker)).toBe('alive');
    await expect(page.getByTestId('nav-drills')).toHaveCount(0);
    await expect(page.getByTestId('nav-bodyweight')).toHaveCount(0);
    await expect(page.getByTestId('nav-preview-drills')).toHaveCount(0);
    await expect(page.getByTestId('nav-cs')).toBeVisible();
    await expect(page.getByTestId('nav-calendar')).toBeVisible();

    // Verify tab2 synced live WITHOUT reload
    await expect(tab2.getByTestId('nav-drills')).toHaveCount(0, { timeout: 5000 });
    await expect(tab2.getByTestId('nav-bodyweight')).toHaveCount(0);
    await expect(tab2.locator('[data-testid="dashboard-mini-apps-grid"] h3')).toHaveCount(3);
    const reducedMiniApps = await tab2
      .locator('[data-testid="dashboard-mini-apps-grid"] h3')
      .allTextContents();
    expect(reducedMiniApps.length).toBe(3); // CS Track, Languages, Chess Lab

    // Verify Browser Back (in-app navigation) onto disabled /drills redirects to / with toast
    await page.goBack();
    await expect(page).toHaveURL(/\/$/, { timeout: 10000 });
    await expect(page.getByText(/Drills is turned off\. Turn it on in Settings/i)).toBeVisible();

    // Verify Direct Deep-Link in fresh tab shows clear "off" screen with Turn On button
    const tab3 = await context.newPage();
    attachMonitors(tab3);
    await tab3.goto('/drills');
    await expect(tab3.getByTestId('feature-disabled-screen')).toBeVisible({ timeout: 15000 });
    await expect(tab3.getByTestId('feature-disabled-enable-btn')).toBeVisible();
    await tab3.close();

    // 4. Mobile 390px check while features are off: fewer items & zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId('mobile-bottom-nav')).toBeVisible();
    await expect(page.getByTestId('mobile-nav-drills')).toHaveCount(0);
    await expect(page.getByTestId('mobile-nav-bodyweight')).toHaveCount(0);
    await expect(page.getByTestId('mobile-nav-cs')).toBeVisible();
    await expect(page.getByTestId('mobile-nav-calendar')).toBeVisible();
    const mobileOverflow = await page.evaluate(() => {
      const bar = document.querySelector('[data-testid="mobile-bottom-nav"]');
      return {
        barScroll: bar?.scrollWidth || 0,
        barClient: bar?.clientWidth || 0,
        docScroll: document.documentElement.scrollWidth,
        winInner: window.innerWidth,
      };
    });
    expect(mobileOverflow.barScroll).toBeLessThanOrEqual(mobileOverflow.barClient);
    expect(mobileOverflow.docScroll).toBeLessThanOrEqual(mobileOverflow.winInner);

    // 5. Turn everything back ON cleanly & verify exact UI restoration
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/settings');
    const enableRespPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/settings/features') && r.request().method() === 'PUT' && r.status() === 200
    );
    await page.getByTestId('feature-enable-all-btn').click();
    await enableRespPromise;
    await expect(page.getByTestId('nav-drills')).toBeVisible();
    await expect(page.getByTestId('nav-languages')).toBeVisible();
    await expect(page.getByTestId('nav-bodyweight')).toBeVisible();
    await expect(page.getByTestId('settings-quiet-hours-card')).toBeVisible();

    await page.goto('/');
    await expect(page.getByTestId('dashboard-mini-apps-grid')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('[data-testid="dashboard-mini-apps-grid"] h3')).toHaveCount(5);
    expect(await getVisibleNavKeys(page)).toEqual(baselineNavKeys);
    expect(
      await page.locator('[data-testid="dashboard-mini-apps-grid"] h3').allTextContents()
    ).toEqual(baselineMiniApps);

    await page.goto('/calendar');
    await expect(page.getByTestId('calendar-page')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('calendar-filter-drills')).toBeVisible();
    expect(
      await page.locator('[data-testid^="calendar-filter-"]').allTextContents()
    ).toEqual(baselineCalendarPills);

    // 6. Reset (Everything) preserves toggles by default, clears only when "Also reset settings" is checked
    await page.goto('/settings');
    await page.getByTestId('feature-toggle-chess.puzzles').click();
    await expect(page.getByTestId('feature-toggle-chess.puzzles')).toHaveAttribute('aria-checked', 'false');

    await page.getByPlaceholder('RESET').fill('RESET');
    await page.getByRole('button', { name: /Execute EVERYTHING Reset/i }).click();
    await expect(page.getByText(/Reset successfully completed for scope: everything/i)).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByTestId('feature-toggle-chess.puzzles')).toHaveAttribute('aria-checked', 'false');

    await page.getByTestId('reset-also-settings-checkbox').check();
    await page.getByPlaceholder('RESET').fill('RESET');
    await page.getByRole('button', { name: /Execute EVERYTHING Reset/i }).click();
    await expect(page.getByTestId('feature-toggle-chess.puzzles')).toHaveAttribute('aria-checked', 'true', {
      timeout: 15000,
    });

    await tab2.close();
    await context.close();

    expect(failedApiRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
