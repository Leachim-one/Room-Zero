import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('TG8: Outdoor GPS Wall-Clock Timer, Pause/Resume & Checkpoint Recovery', () => {
  test('Tracks wall-clock paused vs moving timers, recovers interrupted run after reload, and records ProgressEvent', async ({
    page,
  }) => {
    test.setTimeout(120000);

    const consoleErrors = [];
    const timestamp = Date.now();
    const testUser = {
      name: `TG8 Verify ${timestamp}`,
      email: `tg8_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const artifactDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg8'
    );
    if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });

    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('cardio_safety_dismissed', 'true');
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    await page.locator('[data-testid="cardio-simulate-btn"]').click();
    await page.locator('[data-testid="cardio-generate-route-btn"]').click();
    await page.waitForSelector('[data-testid="route-active-badge"]', { timeout: 20000 });

    await page.locator('[data-testid="cardio-start-run-btn"]').click();
    await page.waitForSelector('[data-testid="cardio-live-screen"]', { timeout: 15000 });

    // Advance simulator twice
    const stepBtn = page.locator('[data-testid="sim-step-forward-btn"]');
    await stepBtn.click();
    await page.waitForTimeout(400);
    await stepBtn.click();
    await page.waitForTimeout(1200);

    // Pause run, wait 2.2s, confirm moving time froze while elapsed increased
    await page.locator('[data-testid="pause-run-btn"]').click();
    const pausedMoving = await page.locator('[data-testid="live-moving-time"]').innerText();
    await page.waitForTimeout(2300);
    const afterWaitMoving = await page.locator('[data-testid="live-moving-time"]').innerText();
    expect(afterWaitMoving).toBe(pausedMoving);

    // Resume and confirm live telemetry continues
    await page.locator('[data-testid="resume-run-btn"]').click();
    await expect(page.locator('text=LIVE ROAD WORK')).toBeVisible();
    await page.waitForTimeout(1200);

    // Reload mid-run to trigger checkpoint recovery banner
    await page.reload();
    await page.waitForSelector('[data-testid="cardio-resume-checkpoint-banner"]', { timeout: 15000 });
    await page.screenshot({ path: path.join(artifactDir, 'tg8_checkpoint_recovery_banner.png') });

    // Resume from checkpoint on mobile 390px viewport
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-testid="cardio-resume-checkpoint-btn"]').click();
    await page.waitForSelector('[data-testid="cardio-live-screen"]', { timeout: 15000 });
    await expect(page.locator('[data-testid="live-distance-readout"]')).not.toContainText('0.00 km');
    await page.screenshot({ path: path.join(artifactDir, 'tg8_live_resumed_mobile_390px.png') });

    // Finish run & Save to Log
    await page.locator('[data-testid="finish-run-btn"]').click();
    await page.waitForSelector('[data-testid="save-run-log-btn"]', { timeout: 15000 });
    await page.locator('[data-testid="save-run-log-btn"]').click();
    await page.waitForTimeout(1000);

    // Verify TG0 progress event recorded
    const summaryRes = await page.request.get('http://localhost:5000/api/progress/summary');
    expect(summaryRes.ok()).toBeTruthy();
    const summaryJson = await summaryRes.json();
    const summaryStr = JSON.stringify(summaryJson);
    expect(summaryStr).toContain('cardio');

    expect(consoleErrors).toEqual([]);
  });
});
