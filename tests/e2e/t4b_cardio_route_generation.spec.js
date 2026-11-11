import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('T4b: Cardio Route Generation & Map Rendering Verification', () => {
  const artifactDir = path.resolve(
    'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/t4b'
  );
  const localDir = path.resolve('tests/screenshots/t4b_verification');

  if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });
  if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });

  const saveShot = async (page, filename) => {
    const p1 = path.join(localDir, filename);
    const p2 = path.join(artifactDir, filename);
    await page.screenshot({ path: p1, fullPage: true });
    fs.copyFileSync(p1, p2);
    console.log(`[T4b Test] Captured: ${filename}`);
  };

  test('Generate Loop Route, display distance in km & meters, regenerate, save, and switch modes', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const timestamp = Date.now();
    const testUser = {
      name: `T4b Runner ${timestamp}`,
      email: `t4b_runner_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    // 1. Register new user
    console.log('[T4b Test] Registering trainee user...');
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

    // 2. Navigate directly to /bodyweight/cardio
    console.log('[T4b Test] Navigating to /bodyweight/cardio...');
    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    // 3. Activate Simulated GPS
    const simBtn = page.locator('[data-testid="cardio-simulate-btn"]');
    await simBtn.click();
    await expect(page.locator('[data-testid="simulated-badge"]')).toBeVisible();

    // 4. Set Target Distance to 3.0 km (default) & Click Generate Route
    const generateBtn = page.locator('[data-testid="cardio-generate-route-btn"]');
    await expect(generateBtn).toBeVisible();
    await expect(generateBtn).toBeEnabled();
    await generateBtn.click();

    // 5. Verify Route Generated & Rendered
    await page.waitForSelector('[data-testid="route-active-badge"]', { timeout: 15000 });
    const polyline = page.locator('.maplibregl-canvas, path.leaflet-interactive').first();
    await expect(polyline).toBeVisible();

    // Verify Route Distance formatted clearly with km and meters
    const totalDistEl = page.locator('[data-testid="route-total-distance"]');
    await expect(totalDistEl).toBeVisible();
    await expect(totalDistEl).toContainText('km');
    await expect(totalDistEl).toContainText('m');

    // Verify Floating HUD on map
    const hud = page.locator('[data-testid="route-metrics-hud"]');
    await expect(hud).toBeVisible();
    await expect(page.locator('[data-testid="hud-total-distance"]')).toBeVisible();

    // Verify Action Buttons are displayed: Start Run, Regenerate, Save
    await expect(page.locator('[data-testid="cardio-start-run-btn"]')).toBeVisible();
    const regenBtn = page.locator('[data-testid="cardio-regenerate-route-btn"]');
    await expect(regenBtn).toBeVisible();
    const saveBtn = page.locator('[data-testid="cardio-save-route-btn"]');
    await expect(saveBtn).toBeVisible();

    await page.waitForTimeout(1000);
    await saveShot(page, '01_t4b_loop_route_generated_dark.png');

    // 6. Test Route Regeneration (new candidate seed)
    console.log('[T4b Test] Regenerating route with new seed...');
    await regenBtn.click();
    await page.waitForTimeout(1200);
    await expect(page.locator('[data-testid="route-active-badge"]')).toBeVisible();
    await saveShot(page, '02_t4b_route_regenerated_seed.png');

    // 7. Test Save Route
    console.log('[T4b Test] Saving route to collection...');
    await saveBtn.click();
    await expect(
      page.locator('text=Route saved to your personal road work collection.')
    ).toBeVisible();
    await expect(page.locator('text=Saved Routes (1)')).toBeVisible();
    await saveShot(page, '03_t4b_route_saved_collection.png');

    // 8. Test Out-and-Back Mode Route Generation
    console.log('[T4b Test] Testing Out-and-Back mode...');
    const outBackBtn = page.locator('[data-testid="mode-btn-out-and-back"]');
    await outBackBtn.click();

    // Set 5.0 km
    await page.locator('[data-testid="quick-dist-5km"]').click();
    const genOutBack = page.locator('[data-testid="cardio-generate-route-btn"]');
    await genOutBack.click();

    await page.waitForSelector('[data-testid="route-active-badge"]', { timeout: 15000 });
    await expect(page.locator('[data-testid="hud-total-distance"]')).toContainText('5.00 km');
    await saveShot(page, '04_t4b_out_and_back_route_dark.png');

    // 9. Light Theme Verification of Generated Route
    console.log('[T4b Test] Testing route rendering in Light Theme...');
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    });
    await page.waitForTimeout(1000);
    await saveShot(page, '05_t4b_route_light_theme.png');

    // Revert to dark theme
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    });

    // 10. Test Free Run Mode
    console.log('[T4b Test] Testing Free Run mode switch...');
    const freeRunBtn = page.locator('[data-testid="mode-btn-free"]');
    await freeRunBtn.click();
    await expect(page.locator('[data-testid="cardio-start-free-run-btn"]')).toBeVisible();
    await expect(page.locator('text=Start Free Run Tracking (5.0 km)')).toBeVisible();
    await saveShot(page, '06_t4b_free_run_mode.png');
  });
});
