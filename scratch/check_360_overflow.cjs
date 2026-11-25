const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const timestamp = Date.now();
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', 'Narrow Check ' + timestamp);
  await page.fill('input[type="email"]', 'narrow_' + timestamp + '@example.com');
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

  await page.goto('http://localhost:5174/bodyweight');
  await page.waitForLoadState('networkidle');

  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForTimeout(500);

  const offending = await page.evaluate(() => {
    const clientWidth = document.documentElement.clientWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    const elements = [];

    const all = document.querySelectorAll('*');
    for (const el of all) {
      // Ignore elements inside an overflow container (like the tab strip)
      const closestScroll = el.closest('[class*="overflow-x-auto"], [class*="overflow-x-scroll"]');
      if (closestScroll) continue;

      const rect = el.getBoundingClientRect();
      if (rect.right > clientWidth + 1) {
        elements.push({
          tag: el.tagName,
          id: el.id,
          class: (el.className && typeof el.className === 'string') ? el.className.slice(0, 100) : '',
          right: rect.right,
          width: rect.width,
          overflowBy: rect.right - clientWidth,
          text: (el.innerText || '').slice(0, 40).replace(/\n/g, ' ')
        });
      }
    }
    return { clientWidth, scrollWidth, elements };
  });

  console.log('360px Offending Elements:', JSON.stringify(offending, null, 2));

  await browser.close();
})();
