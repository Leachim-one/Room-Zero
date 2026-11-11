import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('Phase 2: Custom Path Freehand Drawing, Snapping, and Waypoint Editing', () => {
  const artifactDir = path.resolve(
    'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/phase2'
  );
  const localDir = path.resolve('tests/screenshots/phase2_verification');

  if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });
  if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });

  const saveShot = async (page, filename) => {
    const p1 = path.join(localDir, filename);
    const p2 = path.join(artifactDir, filename);
    await page.screenshot({ path: p1, fullPage: true });
    fs.copyFileSync(p1, p2);
    console.log(`[Phase 2 Test] Captured: ${filename}`);
  };

  test('Draw custom path, snap to roads, verify measured length, reshape waypoint, and save', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const timestamp = Date.now();
    const testUser = {
      name: `Phase2 Drawer ${timestamp}`,
      email: `phase2_drawer_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    // 1. Register new user
    console.log('[Phase 2 Test] Registering trainee user...');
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

    // 2. Navigate to /bodyweight/cardio
    console.log('[Phase 2 Test] Navigating to /bodyweight/cardio...');
    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    // Wait for vector map and canvas to settle
    const canvas = page.locator('canvas.maplibregl-canvas');
    await expect(canvas).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(2000);

    // 3. Switch to Custom Path Mode
    console.log('[Phase 2 Test] Switching to Custom Path mode...');
    const customModeBtn = page.locator('[data-testid="mode-btn-custom"]');
    await customModeBtn.click();
    await page.waitForTimeout(600);

    // Verify drawing controls overlay appears on map
    await expect(page.locator('[data-testid="drawing-controls-overlay"]')).toBeVisible();
    await expect(page.locator('text=Drawing Mode Active')).toBeVisible();
    await saveShot(page, '01_phase2_drawing_mode_active.png');

    // 4. Simulate freehand stroke drawing across the map canvas
    console.log('[Phase 2 Test] Simulating freehand stroke drawing...');
    await expect(canvas).toBeVisible({ timeout: 15000 });
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();

    const startX = box.x + box.width * 0.45;
    const startY = box.y + box.height * 0.45;

    // Perform a circular stroke via mouse drag
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.waitForTimeout(100);

    const radius = 90;
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const angle = (i / steps) * 2 * Math.PI;
      const x = startX + radius * Math.cos(angle);
      const y = startY + radius * Math.sin(angle);
      await page.mouse.move(x, y, { steps: 3 });
      await page.waitForTimeout(40);
    }
    await page.mouse.up();
    await page.waitForTimeout(600);

    // Verify live stroke distance metric is displayed and > 0 km
    const strokeLengthEl = page.locator('[data-testid="live-stroke-length"]');
    await expect(strokeLengthEl).toBeVisible();
    const lengthText = await strokeLengthEl.textContent();
    console.log(`[Phase 2 Test] Live Stroke Length: ${lengthText}`);
    expect(lengthText).not.toBe('0.00 km (0 m)');

    await saveShot(page, '02_phase2_raw_stroke_drawn.png');

    // 5. Click "Snap to Roads"
    console.log('[Phase 2 Test] Snapping drawn circuit to roads...');
    const snapBtn = page.locator('[data-testid="draw-snap-btn"]');
    await expect(snapBtn).toBeEnabled();
    await snapBtn.click();

    // 6. Verify Snapped Route and Waypoint Handles rendered
    await page.waitForSelector('[data-testid="route-total-distance"]', { timeout: 15000 });
    const snappedDistText = await page.locator('[data-testid="route-total-distance"]').textContent();
    console.log(`[Phase 2 Test] Snapped Route Distance: ${snappedDistText?.trim()}`);

    // Verify draggable waypoint markers are present
    const waypointMarkers = page.locator('.custom-waypoint-marker');
    const wpCount = await waypointMarkers.count();
    console.log(`[Phase 2 Test] Waypoints Rendered: ${wpCount}`);
    expect(wpCount).toBeGreaterThanOrEqual(2);

    await saveShot(page, '03_phase2_route_snapped_with_waypoints.png');

    // 7. Test Waypoint Reshape (Drag first waypoint slightly)
    console.log('[Phase 2 Test] Dragging waypoint to reshape route...');
    const firstWaypoint = waypointMarkers.first();
    const wpBox = await firstWaypoint.boundingBox();
    if (wpBox) {
      await page.mouse.move(wpBox.x + wpBox.width / 2, wpBox.y + wpBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(wpBox.x + 35, wpBox.y + 35, { steps: 5 });
      await page.mouse.up();
      await page.waitForTimeout(1000);
      console.log('[Phase 2 Test] Waypoint dragged successfully!');
    }
    await saveShot(page, '04_phase2_waypoint_dragged_reshaped.png');

    // 8. Save the custom route
    console.log('[Phase 2 Test] Saving custom route to collection...');
    const saveBtn = page.locator('[data-testid="cardio-save-route-btn"]');
    await expect(saveBtn).toBeVisible();
    await saveBtn.click();

    await expect(
      page.locator('text=Route saved to your personal road work collection.')
    ).toBeVisible();
    await expect(page.locator('text=Saved Routes (1)')).toBeVisible();
    await saveShot(page, '05_phase2_custom_route_saved.png');

    // 9. Light Theme Verification
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    });
    await page.waitForTimeout(600);
    await saveShot(page, '06_phase2_custom_route_light.png');
  });
});
