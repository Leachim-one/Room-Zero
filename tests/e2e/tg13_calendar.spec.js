import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('TG13: Unified Activity Calendar & Timezone Bucketing', () => {
  test('Switches Month / Week / 52w Year heatmap, filters modules, and opens Day Detail Drawer with exact 23:30 vs 00:30 Africa/Lagos bucketing', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const consoleErrors = [];
    const timestamp = Date.now();
    const testUser = {
      name: `TG13 Verify ${timestamp}`,
      email: `tg13_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const artifactDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg13'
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

    // Compute two dates inside the rolling window across a midnight boundary in Africa/Lagos (UTC+1):
    // utcDay 22:30:00Z -> local date utcDay @ 23:30
    // utcDay 23:30:00Z -> local date nextDay @ 00:30
    const now = new Date();
    const dayAgo2Utc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 2, 22, 30, 0));
    const dayAgo1Utc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 2, 23, 30, 0));
    const localKeyDay1 = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Lagos',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dayAgo2Utc);
    const localKeyDay2 = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Lagos',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dayAgo1Utc);
    expect(localKeyDay1).not.toBe(localKeyDay2);

    const seedEvents = [
      {
        module: 'chess',
        page: '/chess',
        kind: 'session_completed',
        date: dayAgo2Utc.toISOString(),
        durationSec: 420,
        passed: true,
        score: 92,
        metrics: { elo: 448, stars: 3 },
        dedupeKey: `tg13_ev_late_${timestamp}`,
      },
      {
        module: 'cardio',
        page: '/bodyweight',
        kind: 'session_completed',
        date: dayAgo1Utc.toISOString(),
        durationSec: 1800,
        passed: true,
        score: 88,
        metrics: { distanceKm: 5.2 },
        dedupeKey: `tg13_ev_early_${timestamp}`,
      },
    ];

    for (const payload of seedEvents) {
      const res = await page.request.post('http://localhost:5000/api/progress/events', { data: payload });
      expect(res.ok()).toBeTruthy();
    }

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await page.goto('/calendar');
    await page.waitForSelector('[data-testid="calendar-page"]', { timeout: 15000 });
    await expect(page.getByTestId('calendar-total-events')).toHaveText('2');
    await expect(page.getByTestId('calendar-active-days')).toHaveText('2');
    await expect(page.getByTestId('calendar-module-legend')).toBeVisible();

    // Ensure localKeyDay1 cell is visible in Month view (step back 1 month if near month boundary)
    const day1Cell = page.getByTestId(`calendar-day-${localKeyDay1}`);
    if ((await day1Cell.count()) === 0) {
      await page.getByRole('button', { name: 'Previous' }).click();
    }
    await day1Cell.click();
    await expect(page.getByTestId('calendar-day-drawer')).toContainText(localKeyDay1);
    await expect(page.getByTestId('calendar-day-drawer')).toContainText('Chess Lab');
    await expect(page.getByTestId('calendar-day-drawer')).toContainText('23:30');

    await page.getByTestId(`calendar-day-${localKeyDay2}`).click();
    await expect(page.getByTestId('calendar-day-drawer')).toContainText(localKeyDay2);
    await expect(page.getByTestId('calendar-day-drawer')).toContainText('Cardio GPS');
    await expect(page.getByTestId('calendar-day-drawer')).toContainText('00:30');

    // Module filtering: filter to 'chess' -> total events drops to 1
    await page.click('[data-testid="calendar-filter-chess"]');
    await expect(page.getByTestId('calendar-total-events')).toHaveText('1');
    await page.click('[data-testid="calendar-filter-all"]');
    await expect(page.getByTestId('calendar-total-events')).toHaveText('2');

    // Switch to Week view & 52-week Year heatmap
    await page.click('[data-testid="calendar-view-week"]');
    await expect(page.getByTestId(`calendar-day-${localKeyDay2}`)).toBeVisible();

    await page.click('[data-testid="calendar-view-year"]');
    await expect(page.getByTestId('calendar-year-heatmap')).toBeVisible();

    await page.screenshot({
      path: path.join(artifactDir, 'tg13_calendar_year_desktop.png'),
      fullPage: true,
    });

    // Switch back to Month view for clean mobile 390x844 inspection
    await page.click('[data-testid="calendar-view-month"]');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const mobileOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);

    await page.screenshot({
      path: path.join(artifactDir, 'tg13_calendar_mobile_390px.png'),
      fullPage: false,
    });

    expect(consoleErrors).toEqual([]);
  });
});
