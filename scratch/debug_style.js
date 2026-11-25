import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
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
  await page.waitForSelector('[data-testid="cardio-simulate-btn"]', { timeout: 15000 });
  await page.click('[data-testid="cardio-simulate-btn"]');
  await page.waitForTimeout(3000);

  const debugDark = await page.evaluate(() => {
    const map = window.__cardioMap;
    if (!map) return 'No map';
    const style = map.style;
    const sourcesStatus = {};
    for (const id in style._sources) {
      sourcesStatus[id] = style._sources[id].loaded();
    }
    return {
      mapLoaded: map.loaded(),
      isStyleLoaded: map.isStyleLoaded(),
      style_loaded: style.loaded(),
      sourcesStatus,
      layersCount: map.getStyle().layers.length,
      layerIds: map.getStyle().layers.map(l => l.id).slice(0, 10),
    };
  });
  console.log('Dark State:', JSON.stringify(debugDark, null, 2));

  // Now switch theme to light
  console.log('\n--- Switching to Light Theme ---');
  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    localStorage.setItem('theme', 'light');
  });

  await page.waitForTimeout(3000);

  const debugLight = await page.evaluate(() => {
    const map = window.__cardioMap;
    if (!map) return 'No map';
    const style = map.style;
    const sourcesStatus = {};
    for (const id in style._sources) {
      sourcesStatus[id] = style._sources[id].loaded();
    }
    return {
      mapLoaded: map.loaded(),
      isStyleLoaded: map.isStyleLoaded(),
      style_loaded: style.loaded(),
      sourcesStatus,
      layersCount: map.getStyle()?.layers?.length,
      hasRouteLayer: Boolean(map.getLayer('route-line')),
    };
  });
  console.log('Light State:', JSON.stringify(debugLight, null, 2));

  await browser.close();
})();
