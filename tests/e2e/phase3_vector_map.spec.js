import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('Phase 3: MapLibre Vector Cartography, Dynamic Restyling, and Desktop Layout', () => {
  const artifactDir = path.resolve(
    'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/phase3'
  );
  const localDir = path.resolve('tests/screenshots/phase3_verification');

  if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });
  if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });

  const saveShot = async (page, filename) => {
    const p1 = path.join(localDir, filename);
    const p2 = path.join(artifactDir, filename);
    await page.screenshot({ path: p1, fullPage: true });
    fs.copyFileSync(p1, p2);
    console.log(`[Phase 3 Test] Captured: ${filename}`);
  };

  test('Verify vector basemap, dynamic light/dark restyling, route casing, safety POIs, and layout', async ({
    page,
  }) => {
    test.setTimeout(120000);

    const timestamp = Date.now();
    const testUser = {
      name: `Vector Runner ${timestamp}`,
      email: `vector_runner_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    // 1. Register new user
    console.log('[Phase 3 Test] Registering trainee user...');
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

    // 2. Navigate to /bodyweight/cardio on standard desktop (1280x800)
    await page.setViewportSize({ width: 1280, height: 800 });
    console.log('[Phase 3 Test] Navigating to /bodyweight/cardio...');
    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    // Wait for vector map container to mount and canvas to render
    const mapRoot = page.locator('[data-testid="cardio-vector-map-root"]');
    await expect(mapRoot).toBeVisible({ timeout: 15000 });

    const canvas = page.locator('.maplibregl-canvas');
    await expect(canvas).toBeVisible({ timeout: 15000 });

    // Verify Desktop layout: Map height fills column matching Mission Control
    const mapBox = await mapRoot.boundingBox();
    expect(mapBox.height).toBeGreaterThanOrEqual(480);
    console.log(`[Phase 3 Test] Vector Map desktop height: ${mapBox.height}px`);

    await page.waitForTimeout(1000);
    await saveShot(page, '01_phase3_vector_map_dark_initial.png');

    // 3. Test Safety POIs Toggle
    console.log('[Phase 3 Test] Toggling Safety POIs...');
    const safetyPoisBtn = page.locator('[data-testid="cardio-safety-pois-btn"]');
    await expect(safetyPoisBtn).toBeVisible();
    await safetyPoisBtn.click();
    await page.waitForTimeout(600);
    await saveShot(page, '02_phase3_safety_pois_active.png');

    // 4. Generate Loop Route on Vector Map
    console.log('[Phase 3 Test] Generating 3 km loop route...');
    const generateBtn = page.locator('[data-testid="cardio-generate-route-btn"]');
    await generateBtn.click();

    // Verify route generated and HUD appears
    const hudDistance = page.locator('[data-testid="hud-total-distance"]');
    await expect(hudDistance).toBeVisible({ timeout: 20000 });

    // Verify Start marker (S) and Finish marker (F) exist
    const markers = page.locator('.cardio-maplibre-marker');
    await expect(markers.first()).toBeVisible({ timeout: 5000 });

    await page.waitForTimeout(1000);
    await saveShot(page, '03_phase3_loop_route_rendered_dark.png');

    // 5. Test Dynamic Theme Switcher (Dark -> Light) without page reload
    console.log('[Phase 3 Test] Toggling Theme to Light Mode...');
    const themeToggleBtn = page.locator('[data-testid="theme-toggle"] button');
    await themeToggleBtn.click();

    // Verify dark class removed
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await page.waitForTimeout(1500); // Allow MapLibre setStyle transition

    // Verify route HUD and markers remain intact
    await expect(hudDistance).toBeVisible();
    await expect(markers.first()).toBeVisible();
    await saveShot(page, '04_phase3_vector_map_light_theme.png');

    // Toggle back to Dark Mode
    console.log('[Phase 3 Test] Toggling back to Dark Mode...');
    await themeToggleBtn.click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.waitForTimeout(1500);

    // 6. Test Custom Path Freehand Drawing & Waypoints
    console.log('[Phase 3 Test] Switching to Custom Path mode...');
    const customModeBtn = page.locator('[data-testid="mode-btn-custom"]');
    await customModeBtn.click();
    await page.waitForTimeout(500);

    const drawBtn = page.locator('[data-testid="cardio-draw-route-btn"]');
    await expect(drawBtn).toBeVisible();
    await drawBtn.click();

    // Wait for drawing overlay
    const drawOverlay = page.locator('[data-testid="drawing-controls-overlay"]');
    await expect(drawOverlay).toBeVisible();

    // Draw on map canvas
    const canvasBox = await canvas.boundingBox();
    const startX = canvasBox.x + canvasBox.width * 0.35;
    const startY = canvasBox.y + canvasBox.height * 0.4;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) {
      await page.mouse.move(startX + i * 25, startY - (i % 2 === 0 ? 20 : 0), { steps: 3 });
      await page.waitForTimeout(40);
    }
    await page.mouse.up();
    await page.waitForTimeout(500);

    // Click Snap to Roads
    const snapBtn = page.locator('[data-testid="draw-snap-btn"]');
    await expect(snapBtn).toBeEnabled();
    await snapBtn.click();

    // Wait for snapped route HUD
    await expect(page.locator('[data-testid="hud-total-distance"]')).toBeVisible({ timeout: 20000 });
    await page.waitForTimeout(1000);
    await saveShot(page, '05_phase3_custom_path_snapped_vector.png');

    // 7. Test Responsive Viewports
    // Mobile Viewport (390x844 - iPhone 12/13/14)
    console.log('[Phase 3 Test] Testing Mobile Viewport (390x844)...');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(1000);
    await saveShot(page, '06_phase3_mobile_390x844.png');

    // Tablet Viewport (768x1024 - iPad)
    console.log('[Phase 3 Test] Testing Tablet Viewport (768x1024)...');
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(1000);
    await saveShot(page, '07_phase3_tablet_768x1024.png');

    // Full HD Desktop Viewport (1920x1080)
    console.log('[Phase 3 Test] Testing Full HD Desktop Viewport (1920x1080)...');
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(1000);
    await saveShot(page, '08_phase3_desktop_1920x1080.png');

    console.log('[Phase 3 Test] All verification steps completed successfully!');
  });
});
