import { chromium } from 'playwright';

(async () => {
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

  page.on('pageerror', (err) => {
    consoleLogs.push({ type: 'pageerror', text: err.toString() });
  });

  page.on('request', (req) => {
    const url = req.url();
    if (
      url.includes('openfreemap') ||
      url.includes('openstreetmap') ||
      url.includes('/api/v1/cardio') ||
      url.includes('heigit') ||
      url.includes('.pbf') ||
      url.includes('style')
    ) {
      networkLogs.push({ type: 'request', method: req.method(), url });
    }
  });

  page.on('response', async (res) => {
    const url = res.url();
    if (
      url.includes('openfreemap') ||
      url.includes('openstreetmap') ||
      url.includes('/api/v1/cardio') ||
      url.includes('heigit') ||
      url.includes('.pbf') ||
      url.includes('style')
    ) {
      networkLogs.push({
        type: 'response',
        status: res.status(),
        statusText: res.statusText(),
        url,
        headers: res.headers(),
      });
    }
  });

  page.on('requestfailed', (req) => {
    networkLogs.push({
      type: 'failed',
      url: req.url(),
      failure: req.failure()?.errorText,
    });
  });

  console.log('=== Step 1: Navigating to App & Registering / Logging in ===');
  const timestamp = Date.now();
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', `Diag User ${timestamp}`);
  await page.fill('input[type="email"]', `diag_${timestamp}@roomzero.io`);
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 15000 });

  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    localStorage.setItem('theme', 'dark');
    localStorage.setItem('cardio_safety_dismissed', 'true');
  });

  console.log('=== Step 2: Navigating to /bodyweight/cardio ===');
  await page.goto('http://localhost:5174/bodyweight/cardio');
  await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 15000 });
  await page.waitForTimeout(1000);

  console.log('=== Step 3: Clicking SIMULATE GPS (LAGOS DEV) ===');
  const simBtn = page.locator('[data-testid="cardio-simulate-btn"]');
  if (await simBtn.isVisible()) {
    await simBtn.click();
  }
  await page.waitForTimeout(1000);

  console.log('=== Step 4: Selecting Mode "Out & Back" & Generating Route ===');
  const outBackBtn = page.locator('[data-testid="mode-btn-out-and-back"]');
  if (await outBackBtn.isVisible()) {
    await outBackBtn.click();
    await page.waitForTimeout(500);
  }

  const genBtn = page.locator('[data-testid="cardio-generate-route-btn"]');
  if (await genBtn.isVisible()) {
    await genBtn.click();
    await page.waitForTimeout(2500);
  }

  console.log('=== Step 5: Recording Map State via window.__cardioMap ===');
  const mapState = await page.evaluate(() => {
    const map = window.__cardioMap;
    if (!map) return { error: 'window.__cardioMap is not defined' };

    let styleSources = {};
    let layerCount = 0;
    try {
      const style = map.getStyle();
      styleSources = Object.keys(style?.sources || {});
      layerCount = style?.layers?.length || 0;
    } catch (e) {
      styleSources = { error: e.message };
    }

    let roadFeatures = 0;
    let waterFeatures = 0;
    try {
      const roads = map.queryRenderedFeatures({ layers: ['transportation', 'road'] });
      roadFeatures = roads?.length || 0;
    } catch (e) {
      roadFeatures = -1;
    }
    try {
      const water = map.queryRenderedFeatures({ layers: ['water'] });
      waterFeatures = water?.length || 0;
    } catch (e) {
      waterFeatures = -1;
    }

    const container = map.getContainer();
    const canvas = map.getCanvas();

    return {
      isStyleLoaded: map.isStyleLoaded(),
      areTilesLoaded: map.areTilesLoaded ? map.areTilesLoaded() : 'N/A',
      center: map.getCenter(),
      zoom: map.getZoom(),
      sources: styleSources,
      layerCount,
      containerSize: { width: container?.clientWidth, height: container?.clientHeight },
      canvasSize: { width: canvas?.width, height: canvas?.height },
      roadFeatures,
      waterFeatures,
      webglSupport: !!canvas?.getContext('webgl2') || !!canvas?.getContext('webgl'),
    };
  });

  console.log('\n--- MAP STATE ---');
  console.log(JSON.stringify(mapState, null, 2));

  console.log('\n--- CONSOLE LOGS ---');
  consoleLogs.forEach((l) => console.log(`[${l.type.toUpperCase()}] ${l.text}`));

  console.log('\n--- NETWORK LOGS ---');
  networkLogs.forEach((n) => {
    if (n.type === 'response') {
      console.log(`[RES ${n.status}] ${n.url}`);
    } else if (n.type === 'failed') {
      console.log(`[FAIL ${n.failure}] ${n.url}`);
    } else {
      console.log(`[REQ ${n.method}] ${n.url}`);
    }
  });

  // Capture screenshot of current state
  await page.screenshot({ path: 'scratch/diagnostic_blank_map.png', fullPage: true });
  console.log('\nDiagnostic screenshot saved to scratch/diagnostic_blank_map.png');

  await browser.close();
})();
