import { test, expect } from '@playwright/test';

test.describe('Phase Q1 Drills Cleanup & Shared Time Pressure Chip (R1, R2)', () => {
  test('removes non-language notice and renders shared baseline/cap pressure chip across Drills and Languages', async ({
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

    const uniqueEmail = `q1_e2e_${Date.now()}@roomzero.test`;
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('Q1 Drills User');
    await page.getByPlaceholder('trainee@roomzero.org').fill(uniqueEmail);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 20000 });
    capturing = true;

    // 1. R1: Drills page removes non-language notice & Go to Languages link cleanly
    await page.goto('/drills');
    await expect(page.getByTestId('drill-pressure-chip')).toBeVisible({ timeout: 20000 });
    await expect(page.getByText(/non-language mental training/i)).toHaveCount(0);
    await expect(page.getByText(/Looking for French or English spelling/i)).toHaveCount(0);

    // 2. R2: Default baseline (100%) chip shows baseline marker, subtitle, max cap, and interactive tooltip
    const drillChip = page.getByTestId('drill-pressure-chip');
    await expect(page.getByTestId('drill-pressure-chip-value')).toHaveText('100%');
    await expect(page.getByTestId('drill-pressure-chip-baseline-marker')).toBeVisible();
    await expect(page.getByTestId('drill-pressure-chip-max-cap')).toHaveText('Max 200%');
    await expect(page.getByTestId('drill-pressure-chip-subtitle')).toHaveText(
      'Clock is at your baseline'
    );

    await page.getByTestId('drill-pressure-chip-info-btn').click();
    await expect(page.getByTestId('drill-pressure-chip-tooltip')).toBeVisible();
    await expect(page.getByTestId('drill-pressure-chip-tooltip')).toContainText('100% baseline');
    await expect(page.getByTestId('drill-pressure-chip-tooltip')).toContainText('Capped at 200%');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('drill-pressure-chip-tooltip')).toHaveCount(0);

    // 3. Verify below-baseline (85%), above-baseline (112%), and capped (240% -> 200%) states via mocked API responses
    let mockPressure = 85;
    await page.route('**/api/v1/drills/*/start', async (route) => {
      const origResp = await route.fetch();
      const json = await origResp.json();
      if (json?.data) {
        json.data.timePressurePct = mockPressure;
      }
      await route.fulfill({ response: origResp, json });
    });

    await page.getByRole('button', { name: /Working Memory/i }).click();
    await expect(page.getByTestId('drill-pressure-chip-value')).toHaveText('85%', {
      timeout: 15000,
    });
    await expect(page.getByTestId('drill-pressure-chip-subtitle')).toHaveText(
      'Clock is 15% looser than your baseline'
    );

    mockPressure = 112;
    await page.getByRole('button', { name: /Logic/i }).click();
    await expect(page.getByTestId('drill-pressure-chip-value')).toHaveText('112%', {
      timeout: 15000,
    });
    await expect(page.getByTestId('drill-pressure-chip-subtitle')).toHaveText(
      'Clock is 12% tighter than your baseline'
    );

    mockPressure = 240;
    await page.getByRole('button', { name: /Processing Speed/i }).click();
    await expect(page.getByTestId('drill-pressure-chip-value')).toHaveText('200%', {
      timeout: 15000,
    });
    await expect(page.getByTestId('drill-pressure-chip-subtitle')).toHaveText(
      'Clock is 100% tighter than your baseline (max 200%)'
    );
    await page.unroute('**/api/v1/drills/*/start');

    // 4. R2 shared presentation in Languages Writing
    await page.goto('/languages?lang=fr&mode=write');
    await expect(page.getByTestId('writing-pressure-pill')).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId('writing-pressure-pill-value')).toHaveText('100%');
    await expect(page.getByTestId('writing-pressure-pill-baseline-marker')).toBeVisible();
    await expect(page.getByTestId('writing-pressure-pill-subtitle')).toHaveText(
      'Clock is at your baseline'
    );

    // 5. R2 shared presentation in Languages Spelling
    await page.goto('/languages?lang=fr&mode=spelling');
    await expect(page.getByTestId('spelling-pressure-chip')).toBeVisible({ timeout: 25000 });
    await expect(page.getByTestId('spelling-pressure-chip-value')).toHaveText('100%');
    await expect(page.getByTestId('spelling-pressure-chip-baseline-marker')).toBeVisible();
    await expect(page.getByTestId('spelling-pressure-chip-subtitle')).toHaveText(
      'Clock is at your baseline'
    );

    // Verify no horizontal overflow on 390px mobile
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/drills');
    await expect(drillChip).toBeVisible({ timeout: 15000 });
    const overflowWidth = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflowWidth).toBeLessThanOrEqual(1);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedApiRequests).toEqual([]);
  });
});
