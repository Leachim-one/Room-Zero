import { chromium } from 'playwright';

(async () => {
  const b = await chromium.launch({ headless: true });
  const p = await b.newPage();
  await p.goto('http://localhost:5174/register');
  await p.fill('input[type="text"]', 'Test User');
  await p.fill('input[type="email"]', `test_${Date.now()}@roomzero.io`);
  await p.fill('input[type="password"]', 'Password123!');
  await p.click('button[type="submit"]');
  await p.waitForURL('http://localhost:5174/');
  await p.goto('http://localhost:5174/bodyweight/cardio');

  for (let i = 0; i < 12; i++) {
    await p.waitForTimeout(500);
    const s = await p.evaluate(() => {
      const m = window.__cardioMap;
      return {
        isStyleLoaded: m?.isStyleLoaded(),
        loaded: m?.loaded(),
        tiles: m?.areTilesLoaded(),
        layers: m?.getStyle()?.layers?.length,
      };
    });
    console.log(`t=${(i + 1) * 0.5}s:`, s);
    if (s.isStyleLoaded && s.tiles) break;
  }
  await b.close();
})();
