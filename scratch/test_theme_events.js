import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const timestamp = Date.now();
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', `Theme Verifier ${timestamp}`);
  await page.fill('input[type="email"]', `verifier_${timestamp}@roomzero.io`);
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 15000 });

  await page.goto('http://localhost:5174/bodyweight/cardio');
  await page.waitForSelector('[data-testid="cardio-simulate-btn"]', { timeout: 15000 });
  await page.click('[data-testid="cardio-simulate-btn"]');
  await page.waitForTimeout(2000);

  // Generate route first
  await page.click('[data-testid="mode-btn-out-and-back"]');
  await page.click('[data-testid="cardio-generate-route-btn"]');
  await page.waitForSelector('[data-testid="route-total-distance"]', { timeout: 10000 });

  console.log('Route generated. Now testing theme toggle...');

  // Track map events during theme switch
  await page.evaluate(() => {
    window.__events = [];
    const map = window.__cardioMap;
    ['style.load', 'styledata', 'load', 'idle', 'error'].forEach((evt) => {
      map.on(evt, (e) => {
        window.__events.push({
          event: evt,
          isStyleLoaded: map.isStyleLoaded(),
          areTilesLoaded: map.areTilesLoaded(),
          hasRouteLine: Boolean(map.getLayer('route-line')),
          layerCount: map.getStyle()?.layers?.length,
          time: Date.now(),
        });
      });
    });

    // Now trigger theme switch
    document.documentElement.classList.remove('dark');
  });

  await page.waitForTimeout(4000);

  const events = await page.evaluate(() => window.__events);
  console.log('Events captured during theme switch:');
  console.log(JSON.stringify(events, null, 2));

  await browser.close();
})();
