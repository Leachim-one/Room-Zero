import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('Phase 4: GPS Status Pill, Live Run Replay, Off-Route Debounce & Sunset Warning', () => {
  const artifactDir = path.resolve(
    'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/phase4'
  );
  const localDir = path.resolve('tests/screenshots/phase4_verification');

  if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });
  if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });

  const saveShot = async (page, filename) => {
    const p1 = path.join(localDir, filename);
    const p2 = path.join(artifactDir, filename);
    await page.screenshot({ path: p1, fullPage: true });
    fs.copyFileSync(p1, p2);
    console.log(`[Phase 4 Test] Captured: ${filename}`);
  };

  test('Verify GPS status states, sunset warning, live vector map, simulation along route, and off-route debounce', async ({
    page,
    context,
  }) => {
    test.setTimeout(150000);
    page.on('console', (msg) => console.log(`[Browser Console] ${msg.text()}`));

    const timestamp = Date.now();
    const testUser = {
      name: `Live Runner ${timestamp}`,
      email: `live_runner_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    // 1. Register new trainee user
    console.log('[Phase 4 Test] Registering trainee user...');
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // Set dark theme & dismiss safety briefing
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('cardio_safety_dismissed', 'true');
    });

    // 2. Navigate to /bodyweight/cardio (Desktop 1280x800)
    await page.setViewportSize({ width: 1280, height: 800 });
    console.log('[Phase 4 Test] Navigating to /bodyweight/cardio...');
    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    // 3. Status Pill State 1: OFFLINE
    const statusPill = page.locator('[data-testid="gps-status-pill"]');
    const statusLabel = page.locator('[data-testid="gps-status-label"]');
    await expect(statusPill).toBeVisible({ timeout: 10000 });
    await expect(statusLabel).toContainText('GPS OFFLINE');
    await saveShot(page, '01_phase4_gps_offline_initial.png');

    // 4. Verify Lagos Sunset Warning in Mission Control
    const sunsetWarning = page.locator('[data-testid="cardio-sunset-warning"]');
    await expect(sunsetWarning).toBeVisible({ timeout: 5000 });
    await expect(sunsetWarning).toContainText('Lagos sunset');
    console.log('[Phase 4 Test] Sunset warning verified in Mission Control.');

    // 5. Status Pill State 2: DENIED & 3-Step Permission Fix Modal
    // Simulate geolocation denial
    await page.evaluate(() => {
      // Trigger permission denied error on navigator.geolocation
      window.navigator.geolocation.getCurrentPosition = (success, error) => {
        error({
          code: 1, // PERMISSION_DENIED
          PERMISSION_DENIED: 1,
          message: 'User denied Geolocation',
        });
      };
    });

    const enableLocationBtn = page.locator('[data-testid="cardio-request-location-btn"]');
    await enableLocationBtn.click();
    await page.waitForTimeout(600);

    // Pill should now show DENIED state
    await expect(statusLabel).toContainText('GPS DENIED (ENABLE IN BROWSER)');
    await saveShot(page, '02_phase4_gps_denied_pill.png');

    // Clicking denied pill opens 3-step browser permission fix modal
    await statusPill.click();
    const permModal = page.locator('[data-testid="cardio-permission-modal"]');
    await expect(permModal).toBeVisible({ timeout: 5000 });
    await expect(permModal).toContainText('Enable Location Access');
    await expect(permModal).toContainText('Click the Site Settings Icon');
    await expect(permModal).toContainText('Toggle Location to "Allow"');
    await expect(permModal).toContainText('Retry GPS Acquisition');
    await saveShot(page, '03_phase4_3step_permission_modal.png');

    // Close permission modal
    await page.locator('[data-testid="close-permission-modal-btn"]').click();
    await expect(permModal).not.toBeVisible();

    // 6. Status Pill State 3: SIMULATED GPS
    const simulateBtn = page.locator('[data-testid="cardio-simulate-btn"]');
    await simulateBtn.click();
    await page.waitForTimeout(600);
    await expect(statusLabel).toContainText('SIMULATED GPS');
    await saveShot(page, '04_phase4_gps_simulated_pill.png');

    // 7. Route Generation (3km Loop Circuit)
    console.log('[Phase 4 Test] Generating 3km Loop Route...');
    const generateBtn = page.locator('[data-testid="cardio-generate-route-btn"]');
    await generateBtn.click();
    const hud = page.locator('[data-testid="route-metrics-hud"]');
    await expect(hud).toBeVisible({ timeout: 25000 });
    console.log('[Phase 4 Test] Route generated.');

    // 8. Start Road Work Run -> Transitions to CardioLiveScreen
    const startRunBtn = page.locator('[data-testid="cardio-start-run-btn"]');
    await expect(startRunBtn).toBeVisible();
    await startRunBtn.click();

    const liveScreen = page.locator('[data-testid="cardio-live-screen"]');
    await expect(liveScreen).toBeVisible({ timeout: 10000 });

    // Verify Vector Map inside Live Screen
    const liveVectorMap = liveScreen.locator('[data-testid="cardio-vector-map-root"]');
    await expect(liveVectorMap).toBeVisible({ timeout: 15000 });
    await saveShot(page, '05_phase4_live_screen_initial_dark.png');

    // Verify initial telemetry readouts
    const distReadout = page.locator('[data-testid="live-distance-readout"]');
    await expect(distReadout).toContainText('0.00 km');
    const movingTime = page.locator('[data-testid="live-moving-time"]');
    await expect(movingTime).toBeVisible();

    // 9. Simulation Replay along the route
    console.log('[Phase 4 Test] Simulating runner progress along route...');
    const stepForwardBtn = page.locator('[data-testid="sim-step-forward-btn"]');

    // Advance 3 times (+350m x 3 = ~1.05 km)
    await stepForwardBtn.click();
    await page.waitForTimeout(500);
    await stepForwardBtn.click();
    await page.waitForTimeout(500);
    await stepForwardBtn.click();
    await page.waitForTimeout(800);

    // Distance should have increased
    const distTextAfter = await distReadout.textContent();
    console.log(`[Phase 4 Test] Distance after simulation steps: ${distTextAfter}`);
    expect(distTextAfter).not.toContain('0.00 km');
    await saveShot(page, '06_phase4_live_run_breadcrumb_trail.png');

    // 10. Off-Route Debounce Verification (40m for >= 10s)
    console.log('[Phase 4 Test] Testing off-route 10s debounce...');
    const veerOffBtn = page.locator('[data-testid="sim-veer-off-route-btn"]');
    await veerOffBtn.click();

    // Immediately after veering off, banner should NOT be visible yet (debounce active)
    const offRouteBanner = page.locator('[data-testid="off-route-banner"]');
    const isBannerVisibleImmediately = await offRouteBanner.isVisible();
    expect(isBannerVisibleImmediately).toBe(false);
    console.log('[Phase 4 Test] Debounce active: banner not shown immediately.');

    // Wait 11 seconds while staying off-route (exceeding 10s debounce threshold)
    await page.waitForTimeout(11000);

    // Now off-route banner MUST be visible
    await expect(offRouteBanner).toBeVisible({ timeout: 6000 });
    await expect(offRouteBanner).toContainText('Off Route Warning');
    await saveShot(page, '07_phase4_off_route_alert_triggered.png');

    // Return to route: advance along route to smooth back onto the path
    await stepForwardBtn.click();
    await page.waitForTimeout(500);
    await stepForwardBtn.click();
    await page.waitForTimeout(800);
    await expect(offRouteBanner).not.toBeVisible();
    console.log('[Phase 4 Test] Runner rejoined route, off-route banner cleared.');

    // 11. Test Light Mode in Live Run
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    });
    await page.waitForTimeout(800);
    await saveShot(page, '08_phase4_live_screen_light_mode.png');

    // 12. Complete Run & Performance Debrief
    const finishBtn = page.locator('[data-testid="finish-run-btn"]');
    await finishBtn.click();

    // Finished Celebration banner & Summary Modal
    const summaryModal = page.locator('[data-testid="cardio-summary-modal"]');
    const celebration = page.locator('[data-testid="completed-run-celebration"]');
    await expect(summaryModal).toBeVisible({ timeout: 10000 });
    await expect(celebration).toBeVisible({ timeout: 10000 });
    await saveShot(page, '09_phase4_run_completed_debrief.png');

    // 13. Responsive Viewport Captures
    const viewports = [
      { width: 360, height: 800, name: '10_phase4_mobile_360x800.png' },
      { width: 390, height: 844, name: '11_phase4_mobile_390x844.png' },
      { width: 768, height: 1024, name: '12_phase4_tablet_768x1024.png' },
      { width: 1920, height: 1080, name: '13_phase4_desktop_1920x1080.png' },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(600);
      await saveShot(page, vp.name);
    }

    console.log('[Phase 4 Test] All Phase 4 test assertions passed successfully!');
  });
});
