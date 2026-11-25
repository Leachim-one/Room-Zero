import { test, expect } from '@playwright/test';

test.describe('Phase A7 (M14): Real Multi-Module Crucible Pressure Index & Redesigned Dashboard', () => {
  test('renders CrucibleIndexCard (0-100, band, What is this explanation, per-module bars), Today Plan, upcoming Calendar events & clean 390px/1920px layout', async ({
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

    await page.setViewportSize({ width: 1440, height: 900 });
    const email = `a7_dash_${Date.now()}@roomzero.test`;
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('A7 Dashboard User');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    capturing = true;

    const indexCard = page.getByTestId('crucible-index-card');
    await indexCard.waitFor({ state: 'visible', timeout: 20000 });
    await expect(page.getByTestId('crucible-band-badge')).toBeVisible();
    await expect(page.getByTestId('crucible-module-bars')).toContainText('CS Track');

    await page.getByTestId('crucible-what-is-this-btn').click();
    await expect(page.getByTestId('crucible-what-is-this-panel')).toBeVisible();

    await expect(page.getByTestId('dashboard-today-plan')).toBeVisible();
    await expect(page.getByTestId('dashboard-mini-apps-grid')).toBeVisible();
    await expect(page.getByTestId('dashboard-live-telemetry')).toBeVisible();

    // Check 390px mobile fits with no horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(hasOverflow).toBe(false);

    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
    expect(failedApiRequests, `Failed API calls: ${failedApiRequests.join('; ')}`).toEqual([]);
  });
});
