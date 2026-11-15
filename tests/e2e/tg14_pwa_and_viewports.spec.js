import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ROUTES = [
  { path: '/', name: 'dashboard', waitFor: '[data-testid="dashboard-page"]' },
  { path: '/cs', name: 'cs', waitFor: 'main' },
  { path: '/drills', name: 'drills', waitFor: 'main' },
  { path: '/languages', name: 'languages', waitFor: 'main' },
  { path: '/writing', name: 'writing', waitFor: 'main' },
  { path: '/chess', name: 'chess', waitFor: 'main' },
  { path: '/bodyweight', name: 'bodyweight', waitFor: 'main' },
  { path: '/calendar', name: 'calendar', waitFor: '[data-testid="calendar-page"]' },
  { path: '/settings', name: 'settings', waitFor: '[data-testid="settings-preferences-card"]' },
];

const VIEWPORTS = [
  { width: 360, height: 640, label: '360x640' },
  { width: 390, height: 844, label: '390x844' },
  { width: 412, height: 915, label: '412x915' },
  { width: 768, height: 1024, label: '768x1024' },
  { width: 1280, height: 800, label: '1280x800' },
];

test.describe('TG14: Installable PWA, Cardio Outdoor Contrast/Touch Targets, 5-Viewport & Slow 3G Audit', () => {
  test('Verifies PWA manifest & SW safety, Cardio >=48px touch targets & outdoor high-contrast, 5x9 responsive grid, and Slow 3G load', async ({
    page,
  }) => {
    test.setTimeout(180000);

    const consoleErrors = [];
    const timestamp = Date.now();
    const testUser = {
      name: `TG14 Audit ${timestamp}`,
      email: `tg14_audit_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const artifactDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg14'
    );
    if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });

    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. Register isolated audit account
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
      localStorage.setItem('cardio_safety_dismissed', 'true');
    });

    // 2. PWA Manifest & Icon checks + Service Worker check (never caches /api/*)
    const manifestRes = await page.request.get('http://localhost:5174/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.display).toBe('standalone');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
    for (const icon of manifest.icons) {
      const iconRes = await page.request.get(`http://localhost:5174${icon.src}`);
      expect(iconRes.status(), `Manifest icon ${icon.src} should return 200`).toBe(200);
    }

    await page.waitForTimeout(800);
    const swStatus = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return { supported: false };
      const reg = await navigator.serviceWorker.getRegistration();
      const cacheKeys = await caches.keys();
      const cachedUrls = [];
      for (const k of cacheKeys) {
        const cache = await caches.open(k);
        const reqs = await cache.keys();
        reqs.forEach((r) => cachedUrls.push(r.url));
      }
      return {
        supported: true,
        registered: Boolean(reg),
        scope: reg?.scope || null,
        hasApiCached: cachedUrls.some((u) => u.includes('/api/')),
      };
    });
    expect(swStatus.supported).toBe(true);
    expect(swStatus.registered).toBe(true);
    expect(swStatus.hasApiCached).toBe(false);

    // 3. Cardio Outdoor High-Contrast Mode & >= 48x48px Touch Targets
    await page.goto('/settings');
    await page.waitForSelector('[data-testid="pref-high-contrast-toggle"]');
    await page.click('[data-testid="pref-high-contrast-toggle"]');
    const contrastApplied = await page.evaluate(() => ({
      hasClass: document.documentElement.classList.contains('outdoor-high-contrast'),
      bodyBg: getComputedStyle(document.body).backgroundColor,
    }));
    expect(contrastApplied.hasClass).toBe(true);
    expect(contrastApplied.bodyBg).toBe('rgb(0, 0, 0)');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });
    await page.locator('[data-testid="cardio-simulate-btn"]').click();
    await page.locator('[data-testid="cardio-generate-route-btn"]').click();
    await page.waitForSelector('[data-testid="route-active-badge"]', { timeout: 20000 });
    await page.locator('[data-testid="cardio-start-run-btn"]').click();
    await page.waitForSelector('[data-testid="cardio-live-screen"]', { timeout: 15000 });

    for (const btnId of ['toggle-voice-btn', 'pause-run-btn', 'cancel-run-btn', 'finish-run-btn']) {
      const box = await page.getByTestId(btnId).boundingBox();
      expect(box, `${btnId} bounding box missing`).toBeTruthy();
      expect(box.height, `${btnId} height ${box.height} < 48px`).toBeGreaterThanOrEqual(48);
      expect(box.width, `${btnId} width ${box.width} < 48px`).toBeGreaterThanOrEqual(48);
    }

    await page.screenshot({
      path: path.join(artifactDir, 'tg14_cardio_outdoor_contrast_390px.png'),
      fullPage: false,
    });

    // Clear active run checkpoint so other routes aren't affected and turn off outdoor high contrast for standard audit
    await page.evaluate(() => {
      localStorage.removeItem('rz_cardio_live_checkpoint_v1');
      document.documentElement.classList.remove('outdoor-high-contrast');
      const prefs = JSON.parse(localStorage.getItem('rz_user_preferences_v1') || '{}');
      prefs.highContrastOutdoor = false;
      localStorage.setItem('rz_user_preferences_v1', JSON.stringify(prefs));
    });

    // 4. Full 5-Viewport x 9-Route Overflow & Render Matrix
    const overflows = [];
    for (const route of ROUTES) {
      await page.goto(route.path);
      await page.waitForSelector(route.waitFor, { timeout: 15000 });
      await page.waitForTimeout(150);

      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(80);
        const dims = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        if (dims.scrollWidth > dims.innerWidth) {
          overflows.push(`${route.path} @ ${vp.label}: ${dims.scrollWidth} > ${dims.innerWidth}`);
        }
      }
    }
    expect(overflows, `Horizontal overflows detected:\n${overflows.join('\n')}`).toEqual([]);

    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/calendar');
    await page.waitForSelector('[data-testid="calendar-page"]');
    await page.screenshot({
      path: path.join(artifactDir, 'tg14_calendar_360x640.png'),
      fullPage: false,
    });

    // 5. Slow 3G CDP Network Emulation Check on / & /calendar
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 400,
      downloadThroughput: (500 * 1024) / 8,
      uploadThroughput: (500 * 1024) / 8,
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.waitForSelector('[data-testid="dashboard-page"]', { timeout: 30000 });
    await page.goto('/calendar');
    await page.waitForSelector('[data-testid="calendar-page"]', { timeout: 30000 });

    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });

    expect(consoleErrors).toEqual([]);
  });
});
