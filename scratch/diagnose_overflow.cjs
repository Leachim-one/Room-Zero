const { chromium } = require('playwright');
const fs = require('fs');

const VIEWPORTS = [1920, 1536, 1366, 1280, 1024, 768, 390];

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const timestamp = Date.now();
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', 'Overflow Trainee ' + timestamp);
  await page.fill('input[type="email"]', 'overflow_' + timestamp + '@example.com');
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

  await page.goto('http://localhost:5174/bodyweight');
  await page.waitForLoadState('networkidle');

  fs.mkdirSync('scratch/screenshots/fixB', { recursive: true });

  const report = {};

  for (const w of VIEWPORTS) {
    await page.setViewportSize({ width: w, height: 800 });
    await page.waitForTimeout(500);

    const docMetrics = await page.evaluate(() => {
      const clientWidth = document.documentElement.clientWidth;
      const scrollWidth = document.documentElement.scrollWidth;
      const isOverflowing = scrollWidth > clientWidth;

      const offending = [];
      const all = document.querySelectorAll('*');
      for (const el of all) {
        const rect = el.getBoundingClientRect();
        if (rect.right > clientWidth + 1) {
          offending.push({
            tagName: el.tagName,
            id: el.id,
            className: (el.className && typeof el.className === 'string') ? el.className.slice(0, 100) : '',
            right: rect.right,
            width: rect.width,
            overflowBy: rect.right - clientWidth,
            textSnippet: (el.innerText || '').slice(0, 40).replace(/\n/g, ' '),
          });
        }
      }
      return { clientWidth, scrollWidth, isOverflowing, offendingCount: offending.length, topOffending: offending.slice(0, 10) };
    });

    report[w] = docMetrics;
    await page.screenshot({ path: `scratch/screenshots/fixB/overflow_${w}.png` });
  }

  console.log(JSON.stringify(report, null, 2));

  // Also check Global top nav at 1024 and 1280
  for (const w of [1024, 1280]) {
    await page.setViewportSize({ width: w, height: 800 });
    const globalNavMetrics = await page.evaluate(() => {
      const nav = document.querySelector('header, nav');
      if (!nav) return null;
      const rect = nav.getBoundingClientRect();
      const clientWidth = document.documentElement.clientWidth;
      return {
        width: rect.width,
        right: rect.right,
        clientWidth,
        isOverflowing: rect.right > clientWidth,
        scrollWidth: nav.scrollWidth,
      };
    });
    console.log(`Global Nav at ${w}px:`, globalNavMetrics);
  }

  await browser.close();
})();
