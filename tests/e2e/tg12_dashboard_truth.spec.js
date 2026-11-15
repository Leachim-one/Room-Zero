import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('TG12: Dashboard Live Truth, Zero 409 Race & Dark-Mode Luminance', () => {
  test('Eliminates Sprint 2 / Biology Reading and 409 conflict, shows honest empty state then live ProgressEvent update', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const consoleErrors = [];
    const failedResponses = [];
    const timestamp = Date.now();
    const testUser = {
      name: `TG12 Verify ${timestamp}`,
      email: `tg12_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const artifactDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg12'
    );
    if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });

    page.on('response', (res) => {
      if (res.status() === 409 && res.url().includes('/api/')) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    });

    await page.waitForSelector('[data-testid="dashboard-page"]', { timeout: 15000 });
    await page.waitForSelector('[data-testid="dashboard-live-telemetry"]');

    // Assert dead / placeholder text is completely gone
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/Biology Reading/i);
    expect(bodyText).not.toMatch(/Sprint 2/i);

    // Assert honest empty state on freshly registered user
    await expect(page.getByTestId('dashboard-total-events')).toHaveText('0');
    await expect(page.getByTestId('dashboard-empty-events')).toBeVisible();

    // Verify WCAG relative luminance < 0.15 in dark mode on primary surfaces
    const luminanceCheck = await page.evaluate(() => {
      const calcLum = (rgbStr) => {
        const match = rgbStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (!match) return 1;
        const [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])].map((c) => {
          const s = c / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const shellEl = document.querySelector('[data-testid="dashboard-page"]')?.parentElement?.parentElement;
      const heroEl = document.querySelector('[data-testid="dashboard-hero-card"]');
      const telemetryEl = document.querySelector('[data-testid="dashboard-live-telemetry"]');
      return {
        shellBg: shellEl ? getComputedStyle(shellEl).backgroundColor : '',
        shellLum: shellEl ? calcLum(getComputedStyle(shellEl).backgroundColor) : 1,
        heroBg: heroEl ? getComputedStyle(heroEl).backgroundColor : '',
        heroLum: heroEl ? calcLum(getComputedStyle(heroEl).backgroundColor) : 1,
        telemetryLum: telemetryEl ? calcLum(getComputedStyle(telemetryEl).backgroundColor) : 1,
      };
    });
    expect(luminanceCheck.shellLum).toBeLessThan(0.15);
    expect(luminanceCheck.heroLum).toBeLessThan(0.15);
    expect(luminanceCheck.telemetryLum).toBeLessThan(0.15);

    // Emit one live Languages ProgressEvent and reload Dashboard to prove live reflection
    const evRes = await page.request.post('http://localhost:5000/api/progress/events', {
      data: {
        module: 'languages',
        page: '/languages',
        kind: 'session_completed',
        date: new Date().toISOString(),
        durationSec: 180,
        passed: true,
        score: 90,
        dedupeKey: `tg12_lang_${timestamp}`,
      },
    });
    expect(evRes.ok()).toBeTruthy();

    await page.reload();
    await page.waitForSelector('[data-testid="dashboard-live-telemetry"]', { timeout: 15000 });
    await expect(page.getByTestId('dashboard-total-events')).toHaveText('1');
    await expect(page.getByTestId('dashboard-checklist-languages')).toContainText(
      'Auto-verified from today’s progress events'
    );

    await page.screenshot({
      path: path.join(artifactDir, 'tg12_dashboard_desktop.png'),
      fullPage: true,
    });

    // Mobile 390x844 check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const mobileOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);
    await page.screenshot({
      path: path.join(artifactDir, 'tg12_dashboard_mobile_390px.png'),
      fullPage: false,
    });

    expect(failedResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
