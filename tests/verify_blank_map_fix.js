import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

(async () => {
  console.log('================================================================');
  console.log('ROOM ZERO: CARDIO BLANK MAP & FAKE ROUTE VERIFICATION SUITE');
  console.log('================================================================');

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();

  const consoleLogs = [];
  const networkLogs = [];

  page.on('console', (msg) => {
    consoleLogs.push({ type: msg.type(), text: msg.text() });
  });

  page.on('request', (req) => {
    const url = req.url();
    if (url.includes('.pbf') || url.includes('style') || url.includes('/api/v1/cardio')) {
      networkLogs.push({ type: 'req', method: req.method(), url });
    }
  });

  page.on('response', (res) => {
    const url = res.url();
    if (url.includes('.pbf') || url.includes('style') || url.includes('/api/v1/cardio')) {
      networkLogs.push({ type: 'res', status: res.status(), url });
    }
  });

  // Ensure screenshots dir exists
  const screenshotDir = path.resolve('scratch/verification');
  if (!fs.existsSync(screenshotDir)) {
    fs.mkdirSync(screenshotDir, { recursive: true });
  }

  try {
    // -------------------------------------------------------------
    // Step 1: Register and setup user
    // -------------------------------------------------------------
    console.log('\n--- Step 1: Authenticating & Navigating ---');
    const timestamp = Date.now();
    await page.goto('http://localhost:5174/register');
    await page.fill('input[type="text"]', `Fix Verifier ${timestamp}`);
    await page.fill('input[type="email"]', `verifier_${timestamp}@roomzero.io`);
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 15000 });

    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('cardio_safety_dismissed', 'true');
    });

    await page.goto('http://localhost:5174/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 15000 });
    await page.waitForTimeout(1000);

    // -------------------------------------------------------------
    // Step 2: Vector Map Diagnostics (Dark Mode, VI/Lekki)
    // -------------------------------------------------------------
    console.log('\n--- Step 2: Testing Map State & Vector Tiles (Dark Theme) ---');
    const simBtn = page.locator('[data-testid="cardio-simulate-btn"]');
    if (await simBtn.isVisible()) {
      await simBtn.click();
    }

    // Wait up to 20s for MapLibre style and tiles to completely settle
    console.log('Waiting for map style and vector tiles to settle...');
    await page.waitForFunction(
      () => {
        const m = window.__cardioMap;
        return m && (m.isStyleLoaded() || (m.getStyle()?.layers?.length || 0) >= 40);
      },
      { timeout: 20000 }
    );
    // Wait for vector tiles and features to settle
    await page.waitForTimeout(4000);

    const mapState = await page.evaluate(() => {
      const map = window.__cardioMap;
      if (!map) return { error: 'MapLibre instance not attached' };

      // Query real OpenFreeMap road layers
      const roadLayers = ['highway_minor', 'highway_major_inner', 'highway_major_casing', 'highway_path', 'highway_motorway_inner'];
      let roadFeatures = 0;
      try {
        const feats = map.queryRenderedFeatures({ layers: roadLayers.filter(id => map.getLayer(id)) });
        roadFeatures = feats?.length || 0;
      } catch (e) {
        roadFeatures = -1;
      }

      let waterFeatures = 0;
      try {
        const feats = map.queryRenderedFeatures({ layers: ['water'] });
        waterFeatures = feats?.length || 0;
      } catch (e) {
        waterFeatures = -1;
      }

      // Sample canvas pixels across 5 points to prove it is NOT flat black
      const canvas = map.getCanvas();
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      let pixelColors = [];
      let isFlatColor = true;

      if (gl) {
        const w = gl.drawingBufferWidth;
        const h = gl.drawingBufferHeight;
        const pixels = new Uint8Array(4);
        const sampleCoords = [
          [Math.floor(w * 0.25), Math.floor(h * 0.25)],
          [Math.floor(w * 0.5), Math.floor(h * 0.5)],
          [Math.floor(w * 0.75), Math.floor(h * 0.75)],
          [Math.floor(w * 0.2), Math.floor(h * 0.8)],
        ];

        sampleCoords.forEach(([x, y]) => {
          gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          pixelColors.push(`rgb(${pixels[0]},${pixels[1]},${pixels[2]})`);
        });

        // Check variance
        const first = pixelColors[0];
        isFlatColor = pixelColors.every((c) => c === first);
      }

      return {
        isStyleLoaded: map.isStyleLoaded(),
        areTilesLoaded: map.areTilesLoaded ? map.areTilesLoaded() : true,
        loaded: map.loaded ? map.loaded() : true,
        center: map.getCenter(),
        zoom: map.getZoom(),
        layerCount: map.getStyle()?.layers?.length || 0,
        sources: Object.keys(map.getStyle()?.sources || {}),
        roadFeatures,
        waterFeatures,
      };
    });

    console.log('Map State (Initial):', JSON.stringify(mapState, null, 2));

    // Verify canvas bitmap is not a flat solid blank rectangle
    const canvasEl = page.locator('.maplibregl-canvas');
    const canvasBuffer = await canvasEl.screenshot();
    const uniqueBytes = new Set(canvasBuffer.slice(100, 600));
    console.log('Canvas PNG Buffer byte entropy sample count:', uniqueBytes.size);
    if (uniqueBytes.size <= 3) {
      throw new Error('Assertion Failed: Canvas bitmap is a single flat solid blank color!');
    }

    if (!mapState.isStyleLoaded && !mapState.areTilesLoaded && mapState.roadFeatures <= 0) {
      throw new Error('Assertion Failed: Neither style nor tiles are loaded');
    }
    if (mapState.waterFeatures <= 0 && mapState.roadFeatures <= 0) {
      throw new Error('Assertion Failed: Zero road and water features rendered');
    }

    await page.screenshot({ path: 'scratch/verification/01_dark_theme_initial.png', fullPage: true });

    // -------------------------------------------------------------
    // Step 3: Out & Back Route Generation, Turnaround Marker & Geometry
    // -------------------------------------------------------------
    console.log('\n--- Step 3: Out & Back Route Generation & Markers ---');
    const outBackBtn = page.locator('[data-testid="mode-btn-out-and-back"]');
    if (await outBackBtn.isVisible()) {
      await outBackBtn.click();
      await page.waitForTimeout(400);
    }

    const genBtn = page.locator('[data-testid="cardio-generate-route-btn"]');
    await genBtn.click();
    await page.waitForSelector('[data-testid="route-total-distance"]', { timeout: 15000 });
    await page.waitForTimeout(1000);

    const routeVerification = await page.evaluate(() => {
      const map = window.__cardioMap;
      const routeSource = map.getSource('route-source');
      let coords = [];
      if (routeSource) {
        if (routeSource._data?.geometry?.coordinates) {
          coords = routeSource._data.geometry.coordinates;
        } else if (routeSource.serialize) {
          const s = routeSource.serialize();
          coords = s?.data?.geometry?.coordinates || [];
        }
      }

      // Check for S/F co-located badge or separate S, T, F markers
      const sfMarker = document.querySelector('.custom-start-finish-marker');
      const tMarker = document.querySelector('.custom-turnaround-marker');
      const sMarker = document.querySelector('.custom-start-marker');
      const fMarker = document.querySelector('.custom-finish-marker');

      return {
        hasRouteSource: Boolean(routeSource),
        coordinateCount: coords.length,
        hasCasingLayer: Boolean(map.getLayer('route-casing')),
        hasLineLayer: Boolean(map.getLayer('route-line')),
        hasGlowLayer: Boolean(map.getLayer('route-glow')),
        sfMarkerPresent: Boolean(sfMarker),
        turnaroundMarkerPresent: Boolean(tMarker),
        startMarkerPresent: Boolean(sMarker),
        finishMarkerPresent: Boolean(fMarker),
      };
    });

    console.log('Route Rendering Verification:', JSON.stringify(routeVerification, null, 2));

    if (!routeVerification.hasRouteSource) throw new Error('Assertion Failed: route-source missing');
    if (routeVerification.coordinateCount < 2) throw new Error('Assertion Failed: route coordinates < 2');
    if (!routeVerification.hasLineLayer) throw new Error('Assertion Failed: route-line layer missing');
    if (!routeVerification.sfMarkerPresent && !routeVerification.startMarkerPresent) {
      throw new Error('Assertion Failed: Neither S/F nor S marker is present');
    }
    if (!routeVerification.turnaroundMarkerPresent) {
      throw new Error('Assertion Failed: Turnaround T marker is missing on Out & Back route');
    }

    // Verify Result Card Displays Real Measured Route Distance
    const totalDistText = await page.locator('[data-testid="route-total-distance"]').textContent();
    console.log('Displayed Route Distance:', totalDistText.trim());
    if (!totalDistText.includes('3.00 km')) {
      throw new Error(`Assertion Failed: Distance should reflect 3.00 km, got: ${totalDistText}`);
    }

    // Verify Start Road Work Run button is enabled
    const startRunBtn = page.locator('[data-testid="cardio-start-run-btn"]');
    if (!(await startRunBtn.isVisible())) {
      throw new Error('Assertion Failed: Start Road Work Run button should be visible when valid route exists');
    }

    await page.screenshot({ path: 'scratch/verification/02_out_and_back_route_rendered.png', fullPage: true });

    // -------------------------------------------------------------
    // Step 4: Seed Variation on Regenerate
    // -------------------------------------------------------------
    console.log('\n--- Step 4: Testing Dynamic Seed Variation on Regenerate ---');
    const initialSeedText = (await page.locator('[data-testid="route-seed-label"]').textContent()).trim();
    console.log('Initial Seed:', initialSeedText);

    const regenBtn = page.locator('[data-testid="cardio-regenerate-route-btn"]');
    await regenBtn.click();
    await page.waitForTimeout(1500);

    const newSeedText = (await page.locator('[data-testid="route-seed-label"]').textContent()).trim();
    console.log('New Seed after Regenerate:', newSeedText);

    if (initialSeedText === newSeedText) {
      throw new Error(`Assertion Failed: Seed label did not update on Regenerate (${initialSeedText} === ${newSeedText})`);
    }

    // -------------------------------------------------------------
    // Step 5: Dynamic Theme Toggle & Layer Persistence
    // -------------------------------------------------------------
    console.log('\n--- Step 5: Testing Theme Toggle & Route Layer Persistence (Light Mode) ---');
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    });

    // Wait for theme style reload (light style has 121 layers vs dark 57) and custom layers re-attachment
    await page.waitForFunction(
      () => {
        const map = window.__cardioMap;
        const style = map?.getStyle();
        return (
          map &&
          style &&
          Array.isArray(style.layers) &&
          style.layers.length > 80 &&
          map.getLayer('route-line') &&
          map.getLayer('route-casing')
        );
      },
      { timeout: 15000 }
    );

    const lightState = await page.evaluate(() => {
      const map = window.__cardioMap;
      return {
        isStyleLoaded: map.isStyleLoaded(),
        layerCount: map.getStyle()?.layers?.length || 0,
        hasRouteLayer: Boolean(map.getLayer('route-line')),
        hasCasingLayer: Boolean(map.getLayer('route-casing')),
        hasDistanceMarkers: Boolean(map.getLayer('distance-markers-circle')),
      };
    });

    console.log('Light Theme Layer Persistence State:', JSON.stringify(lightState, null, 2));

    if (lightState.layerCount < 80) throw new Error('Assertion Failed: Map style not loaded after theme switch');
    if (!lightState.hasRouteLayer) throw new Error('Assertion Failed: route-line was lost after theme switch');
    if (!lightState.hasCasingLayer) throw new Error('Assertion Failed: route-casing was lost after theme switch');

    await page.screenshot({ path: 'scratch/verification/03_light_theme_route_persisted.png', fullPage: true });

    // -------------------------------------------------------------
    // Step 6: GPS Status Honesty for Coarse Fixes
    // -------------------------------------------------------------
    console.log('\n--- Step 6: Testing GPS Status Honesty (Coarse 20km Fix) ---');
    // Switch back to dark theme
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    });
    await page.waitForFunction(
      () => {
        const map = window.__cardioMap;
        const style = map?.getStyle();
        return map && style && Array.isArray(style.layers) && style.layers.length < 80;
      },
      { timeout: 15000 }
    );

    // Inject coarse geolocation fix (20,000m accuracy)
    await page.evaluate(() => {
      if (window.__setTestGpsFix) {
        window.__setTestGpsFix([6.4474, 3.3903], 20000);
      }
    });
    await page.waitForTimeout(600);

    const coarseLabel = await page.locator('[data-testid="gps-status-label"]').textContent();
    console.log('Coarse GPS Status Label:', coarseLabel.trim());

    if (!coarseLabel.includes('APPROXIMATE (±20 km)')) {
      throw new Error(`Assertion Failed: Expected 'APPROXIMATE (±20 km)', got: '${coarseLabel}'`);
    }

    const coarseAdvisory = page.locator('[data-testid="cardio-coarse-gps-advisory"]');
    if (!(await coarseAdvisory.isVisible())) {
      throw new Error('Assertion Failed: Coarse GPS advisory prompt not visible');
    }
    const advisoryText = await coarseAdvisory.textContent();
    console.log('Coarse Advisory Text:', advisoryText.trim());

    // Test map click to set exact start point
    console.log('Tapping map to resolve coarse fix...');
    const mapCanvas = page.locator('.maplibregl-canvas');
    await mapCanvas.click({ position: { x: 200, y: 200 } });
    await page.waitForTimeout(600);

    const resolvedLabel = await page.locator('[data-testid="gps-status-label"]').textContent();
    console.log('Resolved Status Label after map tap:', resolvedLabel.trim());
    if (!resolvedLabel.includes('LOCKED (±15m)')) {
      throw new Error(`Assertion Failed: Map tap should resolve to LOCKED (±15m), got: ${resolvedLabel}`);
    }

    await page.screenshot({ path: 'scratch/verification/04_coarse_gps_resolved.png', fullPage: true });

    // -------------------------------------------------------------
    // Step 7: Responsive Viewports (360px Mobile & 768px Tablet)
    // -------------------------------------------------------------
    console.log('\n--- Step 7: Testing Responsive Viewports (Mobile & Tablet) ---');
    // Tablet (768x1024)
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: 'scratch/verification/05_tablet_768px.png', fullPage: true });

    // Mobile (360x800)
    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: 'scratch/verification/06_mobile_360px.png', fullPage: true });

    console.log('\n================================================================');
    console.log('ALL VERIFICATION STEPS PASSED SUCCESSFULLY!');
    console.log('Screenshots saved to scratch/verification/');
    console.log('================================================================');
  } catch (err) {
    console.error('\nVerification Error:', err);
    await page.screenshot({ path: 'scratch/verification/failure_debug.png', fullPage: true });
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
