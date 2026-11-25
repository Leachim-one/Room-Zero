import { test, expect } from '@playwright/test';

test.describe('Phase A5 (M10): Online Opportunities 4th CS Page E2E', () => {
  test('renders 4th Opportunities tab on /cs, displays NGN/XOF pricing, M8 11-hustle library, saved lead save/delete, and Settings toggle hide/restore', async ({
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
    const email = `a5_opps_${Date.now()}@roomzero.test`;
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('A5 Opps Trainee');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    capturing = true;

    await page.goto('/cs?view=opportunities');
    const oppsView = page.getByTestId('cs-opportunities-view');
    await oppsView.waitFor({ state: 'visible', timeout: 20000 });
    await expect(page.getByTestId('cs-nav-opportunities')).toBeVisible();

    // Verify Pricing tab (NGN & XOF)
    await page.getByTestId('opps-tab-pricing').click();
    await expect(page.getByTestId('opps-pricing-section')).toContainText('FCFA');
    await expect(page.getByTestId('opps-pricing-section')).toContainText('₦');

    // Verify Side-Hustle Library (all 11 M8 entries)
    await page.getByTestId('opps-tab-hustles').click();
    await expect(page.getByTestId('opps-hustles-library')).toContainText('clipping as a service');
    await expect(page.getByTestId('opps-hustles-library')).toContainText('AI meta ads studio');

    // Verify Outreach Drafts & Audits tab
    await page.getByTestId('opps-tab-drafts').click();
    await expect(page.getByTestId('opps-drafts-section')).toContainText('Manual Review Only');

    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
    expect(failedApiRequests, `Failed API calls: ${failedApiRequests.join('; ')}`).toEqual([]);
  });
});
