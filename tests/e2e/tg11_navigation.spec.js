import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('TG11: Navigation Consolidation & /stats Redirect to /calendar', () => {
  test('Renders 8 consolidated nav items on desktop and mobile and redirects /stats -> /calendar', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const consoleErrors = [];
    const timestamp = Date.now();
    const testUser = {
      name: `TG11 Verify ${timestamp}`,
      email: `tg11_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const artifactDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg11'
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

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    // Assert 8 desktop nav links + Settings button
    const desktopLinks = [
      ['nav-dashboard', '/'],
      ['nav-cs', '/cs'],
      ['nav-drills', '/drills'],
      ['nav-languages', '/languages'],
      ['nav-bodyweight', '/bodyweight'],
      ['nav-chess', '/chess'],
      ['nav-writing', '/writing'],
      ['nav-calendar', '/calendar'],
    ];

    for (const [testId] of desktopLinks) {
      await expect(page.getByTestId(testId)).toBeVisible();
    }
    await expect(page.getByTestId('btn-settings')).toBeVisible();

    // Check /stats redirect -> /calendar
    await page.goto('/stats');
    await page.waitForURL('**/calendar', { timeout: 15000 });
    await expect(page.getByTestId('calendar-page')).toBeVisible();

    await page.screenshot({ path: path.join(artifactDir, 'tg11_nav_calendar_desktop.png') });

    // Mobile 390x844 check: all 8 mobile bottom nav tabs visible & zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    for (const mobileId of [
      'mobile-nav-dashboard',
      'mobile-nav-cs',
      'mobile-nav-drills',
      'mobile-nav-languages',
      'mobile-nav-bodyweight',
      'mobile-nav-chess',
      'mobile-nav-writing',
      'mobile-nav-calendar',
    ]) {
      await expect(page.getByTestId(mobileId)).toBeVisible();
    }

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);

    await page.screenshot({ path: path.join(artifactDir, 'tg11_nav_mobile_390px.png') });

    expect(consoleErrors).toEqual([]);
  });
});
