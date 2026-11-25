const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const consoleLogs = [];
  const pageErrors = [];
  const networkRequests = [];

  page.on('console', msg => consoleLogs.push({ type: msg.type(), text: msg.text() }));
  page.on('pageerror', err => pageErrors.push({ message: err.message, stack: err.stack }));
  page.on('response', async res => {
    try {
      const url = res.url();
      if (url.includes('/api/')) {
        let body = '';
        try { body = await res.text(); } catch(e){}
        networkRequests.push({ url, status: res.status(), body });
      }
    } catch(e){}
  });

  const timestamp = Date.now();
  console.log('Registering user...');
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', 'Repro User ' + timestamp);
  await page.fill('input[type="email"]', 'repro_' + timestamp + '@example.com');
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');

  await page.waitForURL('http://localhost:5174/', { timeout: 25000 });
  console.log('Navigating to /bodyweight...');
  await page.goto('http://localhost:5174/bodyweight');
  await page.waitForLoadState('networkidle');

  console.log('Clicking Wellbeing tab...');
  const wellbeingTab = page.locator('button[data-testid="wellbeing-tab-btn"]');
  await wellbeingTab.click();
  await page.waitForTimeout(2000);

  fs.mkdirSync('scratch', { recursive: true });
  await page.screenshot({ path: 'scratch/repro_wellbeing_crash.png', fullPage: true });

  console.log('--- PAGE ERRORS ---');
  console.log(JSON.stringify(pageErrors, null, 2));
  console.log('--- CONSOLE LOGS ---');
  console.log(JSON.stringify(consoleLogs, null, 2));
  console.log('--- NETWORK REQUESTS ---');
  console.log(JSON.stringify(networkRequests, null, 2));

  await browser.close();
})();
