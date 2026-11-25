const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const REG_DIR = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/regression';

(async () => {
  fs.mkdirSync(REG_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const timestamp = Date.now();
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', 'Reg Guard ' + timestamp);
  await page.fill('input[type="email"]', 'reg_' + timestamp + '@example.com');
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

  const routes = [
    { name: 'Dashboard', path: '/' },
    { name: 'CSTrack', path: '/cs' },
    { name: 'Drills', path: '/drills' },
    { name: 'Languages', path: '/languages' },
    { name: 'ChessLab', path: '/chess' },
    { name: 'Writing', path: '/writing' },
    { name: 'Stats', path: '/stats' },
    { name: 'Settings', path: '/settings' },
  ];

  for (const r of routes) {
    // 1920x1080
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('http://localhost:5174' + r.path);
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(REG_DIR, `${r.name}_1920x1080.png`) });

    // 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(REG_DIR, `${r.name}_390x844.png`) });

    console.log(`Verified & captured ${r.name}`);
  }

  await browser.close();
  console.log('All regression screenshots successfully saved to', REG_DIR);
})();
