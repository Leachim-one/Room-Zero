import { test, expect } from '@playwright/test';

test.describe('Phase Q6 (R8): Full-Body Hypertrophy Trainer Brain, 100% Coverage & Lean Athletic Measurements E2E', () => {
  test('verifies 100% muscle coverage (triceps >= 6 sets, 0 neglected), Trainer Brain Priority Strip & Telegram brief on /bodyweight/weekly, and Monthly Circumference Measurements + Lean Athletic ratio persistence on /bodyweight/profile', async ({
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
    const email = `q6_trainer_${Date.now()}@roomzero.test`;
    await page.goto('/register');
    await page.getByPlaceholder('Kiyotaka').fill('Q6 Lean Athletic Trainee');
    await page.getByPlaceholder('trainee@roomzero.org').fill(email);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    capturing = true;

    // 1. Navigate to /bodyweight/weekly and verify Trainer Brain strip + 100% Muscle Coverage (0 neglected groups)
    await page.goto('/bodyweight/weekly');
    const trainerStrip = page.getByTestId('trainer-priority-strip');
    await trainerStrip.waitFor({ state: 'visible', timeout: 20000 });
    await expect(trainerStrip).toContainText('System Hypertrophy Trainer Brain');
    await expect(trainerStrip).toContainText('Lean Athletic');

    // Verify 100% coverage and zero neglected alert banner
    await expect(page.getByTestId('weekly-coverage-score')).toHaveText('100%');
    await expect(page.getByText(/Neglected Muscle Alert/i)).toHaveCount(0);

    // Click Send Trainer Brief to Telegram button
    await page.getByTestId('trainer-send-telegram-btn').click();
    const briefStatus = page.getByTestId('trainer-brief-status');
    await briefStatus.waitFor({ state: 'visible', timeout: 15000 });
    await expect(briefStatus).toContainText(/Lean Athletic|Trainer|hypertrophy/i);

    // Confirm no in-app chatbot exists on Body Forge
    await expect(page.locator('[data-testid*="chatbot"], [data-testid*="mentor-chat"]')).toHaveCount(0);

    // 2. Navigate to /bodyweight/profile and verify Lean Athletic Physique Blueprint & Monthly Measurements
    await page.goto('/bodyweight/profile');
    const measurementsCard = page.getByTestId('physique-measurements-card');
    await measurementsCard.waitFor({ state: 'visible', timeout: 20000 });
    await expect(measurementsCard).toContainText('Lean Athletic');
    await expect(measurementsCard).toContainText('clavicle width');

    // Fill monthly circumference measurements (metric default: 75cm waist, 120cm shoulders -> 1.60 V-taper)
    await page.getByTestId('measurement-input-waist').fill('75');
    await page.getByTestId('measurement-input-shoulders').fill('120');
    await page.getByTestId('measurement-input-chest').fill('102');
    await page.getByTestId('measurement-input-upperArm').fill('36.5');
    await page.getByTestId('measurement-input-thigh').fill('55');
    await page.getByTestId('save-measurements-btn').click();

    await expect(measurementsCard).toContainText('1.6');
    await expect(measurementsCard).toContainText('Latest: Waist 75');

    // Reload and confirm persistence
    await page.reload();
    const reloadedCard = page.getByTestId('physique-measurements-card');
    await reloadedCard.waitFor({ state: 'visible', timeout: 20000 });
    await expect(reloadedCard).toContainText('1.6');
    await expect(reloadedCard).toContainText('Latest: Waist 75');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedApiRequests).toEqual([]);
  });
});
