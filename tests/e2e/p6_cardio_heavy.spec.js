import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const ARTIFACT_ROOT = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d';
const RESULTS_PATH = path.join(ARTIFACT_ROOT, 'scratch', 'cardio_p6_results.json');
const SHOT_DIR = path.join(ARTIFACT_ROOT, 'screenshots', 'p6', 'report');
const API_BASE = 'http://localhost:5000/api/v1';

const LAGOS_AREAS = [
  { key: 'omole', name: 'Omole Phase 1', lat: 6.6335, lng: 3.3687 },
  { key: 'ojodu_berger', name: 'Ojodu Berger', lat: 6.6470, lng: 3.3720 },
  { key: 'ikeja_gra', name: 'Ikeja GRA', lat: 6.5833, lng: 3.3500 },
  { key: 'lekki_p1', name: 'Lekki Phase 1', lat: 6.4474, lng: 3.4723 },
];

const MATRIX_DISTANCES_KM = [1, 3, 5, 10, 21];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const registerApiUser = async (request, tag) => {
  const email = `p6_${tag}_${Date.now()}_${Math.floor(Math.random() * 10000)}@roomzero.test`;
  const password = 'Password123!';
  const res = await request.post(`${API_BASE}/auth/register`, {
    data: { name: `P6 ${tag}`, email, password },
  });
  expect(res.ok(), `Register failed for ${tag}: ${res.status()}`).toBeTruthy();
  const body = await res.json();
  return { email, password, token: body?.data?.token };
};

const loginInBrowser = async (page, tag) => {
  const email = `p6_${tag}_${Date.now()}_${Math.floor(Math.random() * 1000)}@roomzero.test`;
  const password = 'Password123!';
  await page.goto('/register');
  await page.getByPlaceholder('Kiyotaka').fill(`P6 ${tag}`);
  await page.getByPlaceholder('trainee@roomzero.org').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: /Begin Training/i }).click();
  await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    localStorage.setItem('theme', 'dark');
    localStorage.setItem('cardio_safety_dismissed', 'true');
  });
  await page.goto('/bodyweight/cardio');
  await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });
  await page.waitForTimeout(1200);
  return { email, password };
};

const attachTelemetryListeners = (page, { allowExpectedHttpErrors = false } = {}) => {
  const errs = { consoleErrors: [], pageErrors: [], failedApi: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (allowExpectedHttpErrors && (txt.includes('status of 429') || txt.includes('status of 503') || txt.includes('status of 400'))) {
        return;
      }
      errs.consoleErrors.push(txt);
    }
  });
  page.on('pageerror', (e) => errs.pageErrors.push(e.message));
  page.on('response', (resp) => {
    if (!allowExpectedHttpErrors && resp.url().includes('localhost:5000') && resp.status() >= 400) {
      errs.failedApi.push(`${resp.status()} ${resp.url()}`);
    }
  });
  return errs;
};

const reportState = {
  generatedAt: new Date().toISOString(),
  matrixRoutes: [],
  customSnaps: [],
  markerSpacingChecks: [],
  trackingMetrics: {},
  stressAndFailure: {},
};

const flushReportJson = () => {
  fs.mkdirSync(path.dirname(RESULTS_PATH), { recursive: true });
  fs.writeFileSync(RESULTS_PATH, JSON.stringify(reportState, null, 2));
};

test.describe.serial('Phase P6: Cardio Heavy Routing, Geodesy, Km Pointers & Stress Matrix', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
  });

  test('Suite A: Live OSM street routing across 4 Lagos zones x 5 distances (1..21 km) x Loop, Out-and-Back & Custom', async ({
    request,
  }) => {
    test.setTimeout(240000);

    for (const area of LAGOS_AREAS) {
      // One fresh user per area stays comfortably inside the 30/min per-user rate limit
      const auth = await registerApiUser(request, area.key);
      const headers = { Authorization: `Bearer ${auth.token}` };

      for (const mode of ['loop', 'out-and-back']) {
        for (const distKm of MATRIX_DISTANCES_KM) {
          const targetMeters = distKm * 1000;
          const t0 = Date.now();
          const res = await request.post(`${API_BASE}/cardio/routes/generate`, {
            headers,
            data: {
              start: { lat: area.lat, lng: area.lng },
              targetMeters,
              mode,
              seed: 42 + distKm,
              includeAlternatives: false,
            },
          });
          const latencyMs = Date.now() - t0;
          expect(res.ok(), `${area.name} ${mode} ${distKm}km failed: ${res.status()}`).toBeTruthy();

          const payload = (await res.json())?.data;
          const m = payload?.metrics || {};
          const entry = {
            area: area.name,
            areaKey: area.key,
            mode,
            targetKm: distKm,
            provider: payload?.provider,
            isSnappedToNetwork: m.isSnappedToNetwork,
            distanceKm: payload?.distanceKm,
            distanceMeters: payload?.distanceMeters,
            geometryLengthMeters: m.geometryLengthMeters,
            distanceErrorPercent: m.distanceErrorPercent,
            geometryDriftPercent: m.geometryDriftPercent,
            streetCount: m.streetCount,
            sampleStreets: m.sampleStreets,
            backtrackingRatio: m.backtrackingRatio,
            turnsCount: m.turnsCount,
            turnsPerKm: m.turnsPerKm,
            latencyMs,
            coordsCount: payload?.geometry?.coordinates?.length || 0,
            passed:
              Boolean(m.isSnappedToNetwork) &&
              Number(m.geometryDriftPercent ?? 99) <= 1.0 &&
              (payload?.geometry?.coordinates?.length || 0) >= 8,
          };
          reportState.matrixRoutes.push(entry);

          expect(entry.isSnappedToNetwork, `${area.name} ${mode} ${distKm}km used fake circuit`).toBe(true);
          expect(entry.geometryDriftPercent, `${area.name} ${mode} ${distKm}km drift`).toBeLessThanOrEqual(1.0);
          expect(entry.coordsCount, `${area.name} ${mode} ${distKm}km vertex count`).toBeGreaterThanOrEqual(8);
          if (mode === 'out-and-back') {
            expect(entry.distanceErrorPercent, `${area.name} out-and-back ${distKm}km target err`).toBeLessThanOrEqual(12);
          }

          await sleep(250);
        }
      }

      // Custom path snap + pedestrian street route in each Lagos area
      const customSeed = [
        [area.lng, area.lat],
        [area.lng + 0.0042, area.lat + 0.0018],
        [area.lng + 0.0068, area.lat + 0.0052],
        [area.lng + 0.0020, area.lat + 0.0060],
      ];
      const snapRes = await request.post(`${API_BASE}/cardio/snap`, {
        headers,
        data: { coordinates: customSeed, radius: 350 },
      });
      expect(snapRes.ok()).toBeTruthy();
      const snapped = (await snapRes.json())?.data;

      const customStart = { lat: snapped.snappedCoordinates[0][1], lng: snapped.snappedCoordinates[0][0] };
      const customWps = snapped.snappedCoordinates.slice(1).map(([lng, lat]) => ({ lat, lng }));
      const tCustom = Date.now();
      const customRes = await request.post(`${API_BASE}/cardio/routes/generate`, {
        headers,
        data: {
          start: customStart,
          waypoints: customWps,
          targetMeters: 1800,
          mode: 'custom',
        },
      });
      expect(customRes.ok(), `${area.name} custom route failed`).toBeTruthy();
      const customRoute = (await customRes.json())?.data;
      const cm = customRoute?.metrics || {};
      reportState.customSnaps.push({
        area: area.name,
        snappedCount: snapped.snappedCount,
        originalCount: snapped.originalCount,
        snapProvider: snapped.provider,
        routeProvider: customRoute.provider,
        distanceKm: customRoute.distanceKm,
        geometryDriftPercent: cm.geometryDriftPercent,
        streetCount: cm.streetCount,
        sampleStreets: cm.sampleStreets,
        turnsPerKm: cm.turnsPerKm,
        latencyMs: Date.now() - tCustom,
        passed: Boolean(cm.isSnappedToNetwork) && Number(cm.geometryDriftPercent ?? 99) <= 1.0,
      });
      expect(cm.isSnappedToNetwork).toBe(true);
      expect(cm.geometryDriftPercent).toBeLessThanOrEqual(1.0);
    }

    flushReportJson();
  });

  test('Suite B: Multi-zoom km pointer spacing (>= 48px), Loop S/F merge, Out-and-Back opposite-side offset & dark/light readability', async ({
    page,
  }) => {
    test.setTimeout(150000);
    await loginInBrowser(page, 'pointers');
    const errs = attachTelemetryListeners(page);

    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-vector-map-root"]', { timeout: 20000 });
    await page.locator('[data-testid="cardio-simulate-btn"]').click();

    // 1. Loop 5 km in Omole via GPS test hook
    await page.evaluate(() => window.__setTestGpsFix?.([6.6335, 3.3687], 8));
    await page.locator('[data-testid="mode-btn-loop"]').click();
    await page.locator('[data-testid="quick-dist-5km"]').click();
    await page.locator('[data-testid="cardio-generate-route-btn"]').click();
    await page.waitForSelector('[data-testid="route-active-badge"]', { timeout: 25000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(SHOT_DIR, 'suite_b_loop_dark_1920.png') });

    // Light theme check on full fitted Loop
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    });
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(SHOT_DIR, 'suite_b_loop_light_1920.png') });
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    });
    await page.waitForTimeout(700);

    // Confirm Loop S/F merge & zoom-tier spacing across zooms
    for (const z of [12.2, 13.6, 15.2, 16.4]) {
      await page.evaluate((zoom) => window.__cardioMap?.jumpTo({ zoom }), z);
      await page.waitForTimeout(600);
      const metrics = await page.evaluate(() => window.__cardioMarkerMetrics);
      expect(metrics).toBeTruthy();
      expect(metrics.startFinishMerged).toBe(true);
      expect(metrics.allClear48px).toBe(true);
      if (z < 12.5) expect(metrics.stepKm).toBe(5);
      else if (z < 14.2) expect(metrics.stepKm).toBe(2);
      else expect(metrics.stepKm).toBe(1);
      reportState.markerSpacingChecks.push({ test: 'loop_5km_omole', zoom: z, ...metrics });
    }

    // 2. Out & Back 5 km in Ikeja GRA -> opposite-side outbound & return pills
    await page.evaluate(() => window.__setTestGpsFix?.([6.5833, 3.3500], 8));
    await page.locator('[data-testid="mode-btn-out-and-back"]').click();
    await page.locator('[data-testid="quick-dist-5km"]').click();
    await page.locator('[data-testid="cardio-generate-route-btn"]').click();
    await page.waitForSelector('[data-testid="route-active-badge"]', { timeout: 25000 });
    await page.waitForTimeout(1200);

    for (const z of [13.5, 15.4]) {
      await page.evaluate((zoom) => window.__cardioMap?.jumpTo({ zoom }), z);
      await page.waitForTimeout(600);
      const obMetrics = await page.evaluate(() => window.__cardioMarkerMetrics);
      expect(obMetrics).toBeTruthy();
      expect(obMetrics.allClear48px).toBe(true);
      reportState.markerSpacingChecks.push({ test: 'out_back_5km_ikeja', zoom: z, ...obMetrics });
    }
    const obHigh = await page.evaluate(() => window.__cardioMarkerMetrics);
    const outMarker = obHigh.visibleMarkers.find((m) => m.leg === 'outbound');
    const retMarker = obHigh.visibleMarkers.find((m) => m.leg === 'return');
    if (outMarker && retMarker) {
      expect(outMarker.visualSide).toBe(1);
      expect(retMarker.visualSide).toBe(-1);
    }
    await page.screenshot({ path: path.join(SHOT_DIR, 'suite_b_out_back_dark_1920.png') });

    // Mobile 390px readability check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-testid="cardio-vector-map-root"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    const mobMetrics = await page.evaluate(() => window.__cardioMarkerMetrics);
    expect(mobMetrics.allClear48px).toBe(true);
    reportState.markerSpacingChecks.push({ test: 'out_back_mobile_390', zoom: mobMetrics.zoom, ...mobMetrics });
    await page.screenshot({ path: path.join(SHOT_DIR, 'suite_b_out_back_dark_390.png') });

    // 3. Custom drawn & snapped route pointer spacing check
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.locator('[data-testid="mode-btn-custom"]').click();
    await page.locator('[data-testid="cardio-vector-map-root"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const canvasBox = await page.locator('.maplibregl-canvas').boundingBox();
    expect(canvasBox).toBeTruthy();
    const cx = canvasBox.x + canvasBox.width * 0.5;
    const cy = canvasBox.y + canvasBox.height * 0.5;
    await page.mouse.move(cx - 120, cy - 40);
    await page.mouse.down();
    await page.mouse.move(cx + 100, cy - 60, { steps: 6 });
    await page.mouse.move(cx + 120, cy + 90, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    await page.locator('[data-testid="draw-snap-btn"]').click();
    await page.waitForSelector('[data-testid="route-active-badge"]', { timeout: 25000 });
    await page.waitForTimeout(1000);
    const custMetrics = await page.evaluate(() => window.__cardioMarkerMetrics);
    expect(custMetrics.allClear48px).toBe(true);
    reportState.markerSpacingChecks.push({ test: 'custom_snapped_1280', zoom: custMetrics.zoom, ...custMetrics });
    await page.screenshot({ path: path.join(SHOT_DIR, 'suite_b_custom_snapped.png') });

    expect(errs.consoleErrors).toEqual([]);
    expect(errs.pageErrors).toEqual([]);
    expect(errs.failedApi).toEqual([]);
    flushReportJson();
  });

  test('Suite C: Live Tracking under GPS noise, Off-Route, Pause/Resume, Reload Persistence, PRs, Free Run Save-as-Route, FPS & Memory', async ({
    context,
    page,
  }) => {
    test.setTimeout(180000);
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 6.6335, longitude: 3.3687, accuracy: 8 });
    await loginInBrowser(page, 'tracking');
    const errs = attachTelemetryListeners(page);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    // Enable Real Geolocation tracking pill & enter Free Run mode
    await page.locator('[data-testid="cardio-request-location-btn"]').click();
    await expect(page.locator('[data-testid="gps-status-label"]')).toContainText('LOCKED', { timeout: 10000 });

    await page.locator('[data-testid="mode-btn-free"]').click();
    await page.locator('[data-testid="quick-dist-1km"]').click();
    await page.locator('[data-testid="cardio-start-free-run-btn"]').click();
    await page.waitForSelector('[data-testid="cardio-live-screen"]', { timeout: 15000 });
    await page.waitForTimeout(600);

    // Feed real geolocation + noisy fixes + >1.35 km street trail via injected GPS & context geolocation
    const baseTs = Date.now() + 2000;
    const distBeforeNoise = await page.locator('[data-testid="live-distance-readout"]').innerText();

    // 1. Noise checks: coarse accuracy 85m, implausible teleport spike (40 m/s), 0.7m micro-drift
    await page.evaluate((t) => {
      window.__injectCardioGpsFix?.({ lat: 6.6350, lng: 3.3687, accuracy: 85, timestamp: t });
      window.__injectCardioGpsFix?.({ lat: 6.6450, lng: 3.3687, accuracy: 6, timestamp: t + 2000 });
      window.__injectCardioGpsFix?.({ lat: 6.633505, lng: 3.3687, accuracy: 5, timestamp: t + 4000 });
    }, baseTs);
    await page.waitForTimeout(200);
    const distAfterNoise = await page.locator('[data-testid="live-distance-readout"]').innerText();
    expect(distAfterNoise).toBe(distBeforeNoise);

    // 2. Walk/run realistic curved 1.38 km Free Run path in Omole (~10 steps x 140m at ~3.2 m/s)
    const steps = [
      [6.6347, 3.3687],
      [6.6360, 3.3689],
      [6.6373, 3.3693],
      [6.6386, 3.3698],
      [6.6398, 3.3705],
      [6.6410, 3.3712],
      [6.6422, 3.3720],
      [6.6434, 3.3726],
      [6.6445, 3.3731],
      [6.6456, 3.3735],
    ];
    for (let i = 0; i < steps.length; i++) {
      const [lat, lng] = steps[i];
      await page.evaluate(
        ([lt, lg, ts]) => {
          window.__injectCardioGpsFix?.({ lat: lt, lng: lg, accuracy: 7, timestamp: ts, isSimulated: true });
        },
        [lat, lng, baseTs + (i + 1) * 44000]
      );
      await page.waitForTimeout(120);
    }

    // Wait for zoom & live dynamic 1 km pointer rendering on Free Run
    await page.waitForTimeout(1000);
    const freeDistTxt = await page.locator('[data-testid="live-distance-readout"]').innerText();
    expect(freeDistTxt).not.toContain('0.00 km');

    const freeMetrics = await page.evaluate(() => window.__cardioMarkerMetrics);
    expect(freeMetrics.mode).toBe('free');
    expect(freeMetrics.allClear48px).toBe(true);
    expect(freeMetrics.visibleCount).toBeGreaterThanOrEqual(1);
    reportState.markerSpacingChecks.push({ test: 'free_run_live_1.3km', zoom: freeMetrics.zoom, ...freeMetrics });
    await page.screenshot({ path: path.join(SHOT_DIR, 'suite_c_free_run_live_1km_pointer.png') });

    // Measure FPS and JS Heap Memory while live tracking map is open
    const perfSample = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let frames = 0;
          const start = performance.now();
          const tick = () => {
            frames += 1;
            if (performance.now() - start >= 1000) {
              const fps = Number(((frames * 1000) / (performance.now() - start)).toFixed(1));
              const heapMb = performance.memory?.usedJSHeapSize
                ? Number((performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(1))
                : null;
              resolve({ fps, heapMb });
              return;
            }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        })
    );
    expect(perfSample.fps).toBeGreaterThanOrEqual(15);

    // 3. Pause / Resume check
    await page.locator('[data-testid="pause-run-btn"]').click();
    const pausedMove = await page.locator('[data-testid="live-moving-time"]').innerText();
    await page.waitForTimeout(2200);
    expect(await page.locator('[data-testid="live-moving-time"]').innerText()).toBe(pausedMove);
    await page.locator('[data-testid="resume-run-btn"]').click();
    await page.waitForTimeout(1100);

    // 4. Reload persistence checkpoint recovery
    await page.reload();
    await expect(page.locator('[data-testid="cardio-resume-checkpoint-banner"]')).toBeVisible({ timeout: 15000 });
    await page.locator('[data-testid="cardio-resume-checkpoint-btn"]').click();
    await expect(page.locator('[data-testid="cardio-live-screen"]')).toBeVisible({ timeout: 15000 });
    expect(await page.locator('[data-testid="live-distance-readout"]').innerText()).not.toContain('0.00 km');

    // 5. Finish Free Run manually & Save as Reusable Route + Log Run for PRs
    await page.locator('[data-testid="finish-run-btn"]').click();
    await expect(page.locator('[data-testid="cardio-summary-modal"]')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('[data-testid="save-as-route-btn"]')).toBeVisible();
    await page.locator('[data-testid="save-route-name-input"]').fill('Omole P6 Saved Free Circuit');
    await page.locator('[data-testid="save-as-route-btn"]').click();
    await expect(page.locator('[data-testid="save-as-route-btn"]')).toContainText('Saved to Routes', { timeout: 10000 });

    await page.locator('[data-testid="save-run-log-btn"]').click();
    await expect(page.locator('[data-testid="summary-pr-celebrations"]')).toBeVisible({ timeout: 10000 });
    await page.locator('[data-testid="close-summary-modal-btn"]').click();

    // Verify Saved Free Run route persists across full reload and loads onto map cleanly
    await page.reload();
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 15000 });
    const savedBtn = page.getByRole('button', { name: 'Omole P6 Saved Free Circuit' });
    await expect(savedBtn).toBeVisible({ timeout: 10000 });
    await savedBtn.click();
    await expect(page.locator('[data-testid="route-metrics-hud"]')).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SHOT_DIR, 'suite_c_free_run_saved_reloaded.png') });

    // 6. Test inadequate Free Run (< 300m) shows notice instead of saving
    await page.locator('[data-testid="mode-btn-free"]').click();
    await page.locator('[data-testid="cardio-simulate-btn"]').click();
    await page.locator('[data-testid="cardio-start-free-run-btn"]').click();
    await page.waitForSelector('[data-testid="cardio-live-screen"]', { timeout: 15000 });
    await page.evaluate((t) => {
      window.__injectCardioGpsFix?.({ lat: 6.6344, lng: 3.3687, accuracy: 6, timestamp: t, isSimulated: true });
    }, Date.now() + 30000);
    await page.locator('[data-testid="finish-run-btn"]').click();
    await expect(page.locator('[data-testid="free-run-inadequate-notice"]')).toBeVisible({ timeout: 10000 });
    await page.locator('[data-testid="close-summary-modal-btn"]').click();

    reportState.trackingMetrics = {
      noiseFiltered: true,
      freeRunDistanceLabel: freeDistTxt.trim(),
      freeRunLiveKmPointers: freeMetrics.visibleCount,
      pauseFreezesMovingTime: true,
      reloadCheckpointRecovered: true,
      prDetected: true,
      freeRunSavedToDbAndReloaded: true,
      inadequateFreeRunRejectedUi: true,
      fps: perfSample.fps,
      heapMb: perfSample.heapMb,
    };

    expect(errs.consoleErrors).toEqual([]);
    expect(errs.pageErrors).toEqual([]);
    expect(errs.failedApi).toEqual([]);
    flushReportJson();
  });

  test('Suite D: 50 rapid regenerations rate-limit handling, Off-Route debounce, GPS Denied, Offline Tiles & Routing Service Down (503)', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240000);

    // D1. 50 rapid route generation calls on 1 user triggers 429 cleanly with zero server crashes
    const rateUser = await registerApiUser(request, 'ratelimit50');
    const headers = { Authorization: `Bearer ${rateUser.token}` };
    let okCount = 0;
    let status429Count = 0;
    let firstRetryAfter = null;

    for (let i = 0; i < 50; i++) {
      const r = await request.post(`${API_BASE}/cardio/routes/generate`, {
        headers,
        data: {
          start: { lat: 6.6335, lng: 3.3687 },
          targetMeters: 3000,
          mode: 'loop',
          seed: 42 + (i % 3),
          includeAlternatives: false,
        },
      });
      if (r.status() === 200) okCount += 1;
      else if (r.status() === 429) {
        status429Count += 1;
        if (firstRetryAfter === null) {
          const j = await r.json().catch(() => ({}));
          firstRetryAfter = j.retryAfter || Number(r.headers()['retry-after']) || 1;
        }
      }
    }
    expect(okCount).toBeLessThanOrEqual(31);
    expect(status429Count).toBeGreaterThanOrEqual(18);
    expect(firstRetryAfter).toBeGreaterThanOrEqual(1);

    // D2. GPS Denied graceful handling in isolated browser context
    const deniedCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const deniedPage = await deniedCtx.newPage();
    const deniedErrs = attachTelemetryListeners(deniedPage);
    await deniedPage.addInitScript(() => {
      Object.defineProperty(navigator, 'geolocation', {
        value: {
          getCurrentPosition: (_ok, errCb) =>
            errCb?.({ code: 1, PERMISSION_DENIED: 1, message: 'User denied Geolocation' }),
          watchPosition: () => 1,
          clearWatch: () => {},
        },
      });
    });
    await loginInBrowser(deniedPage, 'denied');
    await deniedPage.goto('/bodyweight/cardio');
    await deniedPage.waitForSelector('[data-testid="cardio-request-location-btn"]', { timeout: 15000 });
    await deniedPage.locator('[data-testid="cardio-request-location-btn"]').click();
    await expect(deniedPage.locator('[data-testid="gps-status-label"]')).toContainText('GPS DENIED', { timeout: 10000 });
    await deniedPage.locator('[data-testid="gps-status-pill"]').click();
    await expect(deniedPage.locator('[data-testid="cardio-permission-modal"]')).toBeVisible();
    expect(deniedErrs.pageErrors).toEqual([]);
    await deniedCtx.close();

    // D3. Offline basemap tiles -> Tier 4 offline fallback while route & markers stay active
    const offlineCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const offlinePage = await offlineCtx.newPage();
    const offlineErrs = attachTelemetryListeners(offlinePage, { allowExpectedHttpErrors: true });
    await offlinePage.route(/tiles\.openfreemap\.org|tile\.openstreetmap\.org/i, (route) =>
      route.abort('failed')
    );
    await loginInBrowser(offlinePage, 'offline');
    await offlinePage.goto('/bodyweight/cardio');
    await offlinePage.waitForSelector('[data-testid="cardio-vector-map-root"]', { timeout: 15000 });
    await offlinePage.locator('[data-testid="cardio-simulate-btn"]').click();
    await offlinePage.locator('[data-testid="cardio-generate-route-btn"]').click();
    await offlinePage.waitForSelector('[data-testid="route-active-badge"]', { timeout: 25000 });
    await expect(offlinePage.locator('[data-testid="cardio-map-fallback-banner"]')).toBeVisible({ timeout: 15000 });
    await offlinePage.waitForTimeout(800);
    const offlineMetrics = await offlinePage.evaluate(() => window.__cardioMarkerMetrics);
    expect(offlineMetrics.visibleCount).toBeGreaterThanOrEqual(1);
    await offlinePage.screenshot({ path: path.join(SHOT_DIR, 'suite_d_offline_tiles_tier4.png') });
    expect(offlineErrs.pageErrors).toEqual([]);
    await offlineCtx.close();

    // D4. Routing service down (503) -> honest error banner + Free Run switch works (no fake loop)
    const downCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const downPage = await downCtx.newPage();
    const downErrs = attachTelemetryListeners(downPage, { allowExpectedHttpErrors: true });
    await downPage.route('**/api/v1/cardio/routes/generate', (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          message: 'Walkable routing services (OSRM / Valhalla) are temporarily unavailable. Switch to Free Run mode.',
        }),
      })
    );
    await loginInBrowser(downPage, 'down503');
    await downPage.goto('/bodyweight/cardio');
    await downPage.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 15000 });
    await downPage.locator('[data-testid="cardio-simulate-btn"]').click();
    await downPage.locator('[data-testid="cardio-generate-route-btn"]').click();
    await expect(downPage.locator('[data-testid="cardio-route-error-banner"]')).toBeVisible({ timeout: 10000 });
    await expect(downPage.locator('[data-testid="route-active-badge"]')).toHaveCount(0);
    await downPage.locator('[data-testid="cardio-switch-free-run-btn"]').click();
    await downPage.locator('[data-testid="cardio-start-free-run-btn"]').click();
    await expect(downPage.locator('[data-testid="cardio-live-screen"]')).toBeVisible({ timeout: 10000 });
    expect(downErrs.pageErrors).toEqual([]);
    await downCtx.close();

    // D5. Off-route sustained > 40m for >= 10s triggers banner and clears when returning
    const offCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const offPage = await offCtx.newPage();
    await loginInBrowser(offPage, 'offroute');
    await offPage.goto('/bodyweight/cardio');
    await offPage.waitForSelector('[data-testid="cardio-simulate-btn"]', { timeout: 15000 });
    await offPage.locator('[data-testid="cardio-simulate-btn"]').click();
    await offPage.locator('[data-testid="cardio-generate-route-btn"]').click();
    await offPage.waitForSelector('[data-testid="route-active-badge"]', { timeout: 25000 });
    await offPage.locator('[data-testid="cardio-start-run-btn"]').click();
    await offPage.waitForSelector('[data-testid="cardio-live-screen"]', { timeout: 15000 });
    await offPage.locator('[data-testid="sim-veer-off-route-btn"]').click();
    await offPage.waitForTimeout(10600);
    await offPage.locator('[data-testid="sim-veer-off-route-btn"]').click();
    await expect(offPage.locator('[data-testid="off-route-banner"]')).toBeVisible({ timeout: 5000 });
    await offPage.locator('[data-testid="sim-step-forward-btn"]').click();
    await expect(offPage.locator('[data-testid="off-route-banner"]')).toBeHidden({ timeout: 5000 });
    await offCtx.close();

    reportState.stressAndFailure = {
      rapid50Regens: { total: 50, okCount, status429Count, firstRetryAfter, passed: status429Count >= 18 },
      gpsDeniedGraceful: true,
      offlineTilesTier4ActiveWithRoute: { passed: true, activeTier: offlineMetrics.activeTier, visibleKm: offlineMetrics.visibleCount },
      routingService503HonestFallbackToFreeRun: true,
      offRouteDetectedAndCleared: true,
    };

    flushReportJson();
  });
});
