import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('Phase 1: Cardio Routing Proxy, Alternative Candidates & GPX Export', () => {
  const artifactDir = path.resolve(
    'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/phase1'
  );
  const localDir = path.resolve('tests/screenshots/phase1_verification');

  if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });
  if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });

  const saveShot = async (page, filename) => {
    const p1 = path.join(localDir, filename);
    const p2 = path.join(artifactDir, filename);
    await page.screenshot({ path: p1, fullPage: true });
    fs.copyFileSync(p1, p2);
    console.log(`[Phase 1 Test] Captured: ${filename}`);
  };

  test('Route generation offline (no GPS lock), loop alternatives A/B/C, and GPX export', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const timestamp = Date.now();
    const testUser = {
      name: `Phase1 Runner ${timestamp}`,
      email: `phase1_runner_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    // 1. Register new user
    console.log('[Phase 1 Test] Registering trainee user...');
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // Set dark theme & dismiss safety card
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('cardio_safety_dismissed', 'true');
    });

    // 2. Navigate to /bodyweight/cardio WITHOUT clicking Simulate GPS or Enable Location
    console.log('[Phase 1 Test] Navigating to /bodyweight/cardio...');
    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    // 3. Confirm GPS status is offline
    await expect(page.locator('text=GPS Offline')).toBeVisible();
    await saveShot(page, '01_phase1_gps_offline_planning_ready.png');

    // 4. Verify Generate Route button is ENABLED even when GPS is offline!
    const genBtn = page.locator('[data-testid="cardio-generate-route-btn"]');
    await expect(genBtn).toBeVisible();
    await expect(genBtn).toBeEnabled();
    console.log('[Phase 1 Test] Verified: Generate Route is active while GPS is offline!');

    // 5. Click Generate Route (Loop 3.0 km)
    await genBtn.click();
    await page.waitForSelector('[data-testid="route-active-badge"]', { timeout: 15000 });

    // 6. Verify Route Alternatives Container with Loop A, B, C
    const altContainer = page.locator('[data-testid="route-alternatives-container"]');
    await expect(altContainer).toBeVisible();
    await expect(page.locator('[data-testid="alt-loop-btn-0"]')).toBeVisible();
    await expect(page.locator('[data-testid="alt-loop-btn-1"]')).toBeVisible();
    await expect(page.locator('[data-testid="alt-loop-btn-2"]')).toBeVisible();
    console.log('[Phase 1 Test] Verified: 3 Loop candidates (A, B, C) rendered!');

    await saveShot(page, '02_phase1_loop_alternatives_active.png');

    // 7. Click Loop B alternative variant
    const loopB = page.locator('[data-testid="alt-loop-btn-1"]');
    await loopB.click();
    await page.waitForTimeout(600);
    console.log('[Phase 1 Test] Switched to Loop B variant!');
    await saveShot(page, '03_phase1_switched_to_loop_b.png');

    // 8. Test GPX Export Download
    console.log('[Phase 1 Test] Testing GPX Download...');
    const gpxBtn = page.locator('[data-testid="cardio-export-gpx-btn"]');
    await expect(gpxBtn).toBeVisible();

    // Listen for download event
    const downloadPromise = page.waitForEvent('download');
    await gpxBtn.click();
    const download = await downloadPromise;

    const suggestedFilename = download.suggestedFilename();
    console.log(`[Phase 1 Test] Downloaded filename: ${suggestedFilename}`);
    expect(suggestedFilename).toContain('.gpx');
    expect(suggestedFilename).toContain('room_zero');

    const downloadPath = await download.path();
    const gpxContent = fs.readFileSync(downloadPath, 'utf-8');
    expect(gpxContent).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(gpxContent).toContain('<gpx version="1.1"');
    expect(gpxContent).toContain('<trkpt');
    expect(gpxContent).toContain('creator="Room Zero Adaptive Crucible"');
    console.log('[Phase 1 Test] Verified: Valid GPX file exported successfully!');

    // 9. Light theme check
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    });
    await page.waitForTimeout(600);
    await saveShot(page, '04_phase1_light_theme_variants.png');
  });
});
