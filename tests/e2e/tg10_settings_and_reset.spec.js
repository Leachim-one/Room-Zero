import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('TG10: Settings Overhaul, Preferences Persistence, JSON Backup & Isolated Reset', () => {
  test('Persists units/audio/accessibility preferences, exports & imports JSON backup, and resets ephemeral account', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const consoleErrors = [];
    const timestamp = Date.now();
    const testUser = {
      name: `TG10 Verify ${timestamp}`,
      email: `tg10_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const artifactDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg10'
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

    // Seed a ProgressEvent on this ephemeral user so Export & Reset have live data
    const evRes = await page.request.post('http://localhost:5000/api/progress/events', {
      data: {
        module: 'drills',
        page: '/drills',
        kind: 'session_completed',
        date: new Date().toISOString(),
        durationSec: 120,
        passed: true,
        score: 95,
        dedupeKey: `tg10_seed_${timestamp}`,
      },
    });
    expect(evRes.ok()).toBeTruthy();

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await page.goto('/settings');
    await page.waitForSelector('[data-testid="ai-overseer-diagnostics"]', { timeout: 15000 });
    await page.waitForSelector('[data-testid="settings-preferences-card"]');
    await page.waitForSelector('[data-testid="settings-version-card"]');
    await expect(page.getByTestId('settings-version-card')).toContainText('v2.4.0');
    await expect(page.getByTestId('settings-rpe-quick-btn')).toBeVisible();
    await expect(page.getByTestId('settings-rpe-detailed-btn')).toBeVisible();
    await expect(page.getByTestId('reset-chess-rating-btn')).toBeVisible();

    // Toggle preferences
    await page.click('[data-testid="pref-distance-mi"]');
    await page.click('[data-testid="pref-weight-lb"]');
    await page.click('[data-testid="pref-voice-1.25"]');
    await page.click('[data-testid="pref-reduced-motion-toggle"]');
    await page.click('[data-testid="pref-high-contrast-toggle"]');

    // Reload and verify persistence
    await page.reload();
    await page.waitForSelector('[data-testid="settings-preferences-card"]');
    const persisted = await page.evaluate(() => ({
      prefs: JSON.parse(localStorage.getItem('rz_user_preferences_v1') || '{}'),
      hasHighContrast: document.documentElement.classList.contains('outdoor-high-contrast'),
      hasReduceMotion: document.documentElement.classList.contains('reduce-motion'),
    }));
    expect(persisted.prefs.distanceUnit).toBe('mi');
    expect(persisted.prefs.weightUnit).toBe('lb');
    expect(persisted.prefs.voiceSpeed).toBe(1.25);
    expect(persisted.prefs.reducedMotion).toBe(true);
    expect(persisted.prefs.highContrastOutdoor).toBe(true);
    expect(persisted.hasHighContrast).toBe(true);
    expect(persisted.hasReduceMotion).toBe(true);

    // Export JSON and verify downloaded payload + UI re-import
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('[data-testid="settings-export-json-btn"]'),
    ]);
    await expect(page.getByTestId('settings-backup-status')).toContainText('Exported portable JSON backup');

    const downloadPath = await download.path();
    const exportedJson = JSON.parse(fs.readFileSync(downloadPath, 'utf8'));
    expect(exportedJson.user.email).toBe(testUser.email);
    expect('password' in exportedJson.user).toBe(false);
    expect(exportedJson.progressEvents.length).toBeGreaterThanOrEqual(1);

    await page.setInputFiles('[data-testid="settings-import-json-input"]', downloadPath);
    await expect(page.getByTestId('settings-backup-status')).toContainText('Imported backup:');

    await page.screenshot({
      path: path.join(artifactDir, 'tg10_settings_desktop.png'),
      fullPage: true,
    });

    // Execute UI Reset (scope = everything) on the isolated ephemeral user
    await page.selectOption('select', 'everything');
    await page.fill('input[placeholder="RESET"]', 'RESET');
    await page.click('button[type="submit"]');
    await expect(page.getByText('Reset successfully completed for scope: everything')).toBeVisible({
      timeout: 15000,
    });

    const summaryRes = await page.request.get('http://localhost:5000/api/progress/summary');
    expect(summaryRes.ok()).toBeTruthy();
    const summaryJson = await summaryRes.json();
    expect(summaryJson.data.streaks.totalActiveDays).toBe(0);

    // Mobile 390x844 check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    const mobileOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);

    await page.screenshot({
      path: path.join(artifactDir, 'tg10_settings_mobile_390px.png'),
      fullPage: false,
    });

    expect(consoleErrors).toEqual([]);
  });
});
