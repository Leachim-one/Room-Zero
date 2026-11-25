import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const timestamp = Date.now();
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', `Theme Check ${timestamp}`);
  await page.fill('input[type="email"]', `check_${timestamp}@roomzero.io`);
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

  // Regenerate route
  await page.click('[data-testid="cardio-regenerate-route-btn"]');
  await page.waitForTimeout(1500);

  console.log('--- Triggering Theme Switch ---');
  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    localStorage.setItem('theme', 'light');
  });

  for (let i = 1; i <= 10; i++) {
    await page.waitForTimeout(500);
    const snap = await page.evaluate((stepNum) => {
      const map = window.__cardioMap;
      return {
        step: stepNum,
        isStyleLoaded: map?.isStyleLoaded(),
        styleLoaded: map?.style?.loaded(),
        areTilesLoaded: map?.areTilesLoaded(),
        layerCount: map?.getStyle()?.layers?.length,
        hasRouteLine: Boolean(map?.getLayer('route-line')),
      };
    }, i);
    console.log(`t = ${i * 500}ms:`, JSON.stringify(snap));
  }

  await browser.close();
})();
