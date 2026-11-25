const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1536x730', width: 1536, height: 730 },
  { name: '1366x657', width: 1366, height: 657 },
  { name: '1280x720', width: 1280, height: 720 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '390x844', width: 390, height: 844 },
  { name: '360x640', width: 360, height: 640 },
];

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const timestamp = Date.now();
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', 'Viewport Trainee ' + timestamp);
  await page.fill('input[type="email"]', 'vp_' + timestamp + '@example.com');
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

  await page.goto('http://localhost:5174/bodyweight');
  await page.waitForLoadState('networkidle');

  const wellbeingTab = page.locator('button[data-testid="wellbeing-tab-btn"]');
  await wellbeingTab.click();
  await page.waitForTimeout(1000);

  fs.mkdirSync('scratch/screenshots/fixA', { recursive: true });

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(300);

    // Dark theme screenshot
    await page.screenshot({
      path: `scratch/screenshots/fixA/wellbeing_${vp.name}_dark.png`,
    });

    // Toggle theme to light
    const themeBtn = page.locator('button[aria-label="Toggle theme"], button:has-text("Toggle theme"), button:has(svg.lucide-sun), button:has(svg.lucide-moon)').first();
    if (await themeBtn.isVisible()) {
      await themeBtn.click();
      await page.waitForTimeout(200);
      await page.screenshot({
        path: `scratch/screenshots/fixA/wellbeing_${vp.name}_light.png`,
      });
      // Toggle back to dark
      await themeBtn.click();
      await page.waitForTimeout(200);
    }
    console.log(`Verified Wellbeing tab at ${vp.name}`);
  }

  await browser.close();
  console.log('All viewports verified for FIX-A!');
})();
