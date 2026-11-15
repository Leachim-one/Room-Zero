import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('TG9: Body Forge Strength Progression & Cardio Recovery Awareness', () => {
  test('Displays GAIN/BASELINE trajectory, Cardio lower-body recovery advisory, and emits workouts ProgressEvent', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const consoleErrors = [];
    const timestamp = Date.now();
    const testUser = {
      name: `TG9 Verify ${timestamp}`,
      email: `tg9_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const artifactDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg9'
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
    });

    // Record a 5.5 km outdoor run + 2 progressive strength sessions to test cross-module recovery & GAIN detection
    const runRes = await page.request.post('http://localhost:5000/api/v1/cardio/runs', {
      data: {
        startedAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
        endedAt: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
        movingTimeSec: 1800,
        elapsedTimeSec: 1850,
        distanceMeters: 5500,
        avgPaceSecPerKm: 327,
        mode: 'loop',
        completed: true,
        track: [],
        splits: [],
      },
    });
    expect(runRes.ok()).toBeTruthy();

    for (const reps of [10, 15]) {
      const woRes = await page.request.post('http://localhost:5000/api/v1/bodyweight/session/submit', {
        data: {
          muscleGroup: 'chest',
          durationMin: 30,
          overallRPE: 7,
          exercises: [
            {
              exerciseKey: 'pushups',
              name: 'Standard Push-Ups',
              muscleGroup: 'chest',
              sets: [
                { setNumber: 1, targetReps: 10, actualReps: reps, completed: true, rpe: 7 },
                { setNumber: 2, targetReps: 10, actualReps: reps, completed: true, rpe: 7 },
              ],
            },
          ],
        },
      });
      expect(woRes.ok()).toBeTruthy();
    }

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await page.goto('/bodyweight');
    await expect(page.locator('[data-testid="cardio-recovery-advisory-banner"]')).toBeVisible({
      timeout: 15000,
    });
    await expect(page.locator('[data-testid="cardio-recovery-message"]')).toContainText('5.5 km');
    await expect(page.locator('[data-testid="planner-trajectory-badge"]')).toContainText('GAIN');

    await page.screenshot({ path: path.join(artifactDir, 'tg9_planner_recovery_banner.png') });

    // Switch to PRs & Volume tab and inspect trajectory panel on 390px mobile
    await page.locator('[data-testid="prs-volume-tab-btn"]').click();
    await expect(page.locator('[data-testid="strength-progression-trajectory-panel"]')).toBeVisible({
      timeout: 10000,
    });
    await expect(page.locator('[data-testid="overall-trajectory-badge"]')).toContainText('GAIN');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-testid="strength-progression-trajectory-panel"]').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(artifactDir, 'tg9_trajectory_stats_mobile_390px.png') });

    // Confirm ProgressEvent recorded both bodyweight and cardio sessions
    const summaryRes = await page.request.get('http://localhost:5000/api/progress/summary');
    expect(summaryRes.ok()).toBeTruthy();
    const summaryJson = await summaryRes.json();
    expect(summaryJson.data.modules.bodyweight.completedSessions).toBeGreaterThanOrEqual(2);
    expect(summaryJson.data.modules.cardio.completedSessions).toBeGreaterThanOrEqual(1);

    expect(consoleErrors).toEqual([]);
  });
});
