import fs from 'fs';
import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  const page = await context.newPage();

  const timestamp = Date.now();
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', 'Mobile Trainee');
  await page.fill('input[type="email"]', `mobile_${timestamp}@example.com`);
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 15000 });

  await page.goto('http://localhost:5174/bodyweight');
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await page.waitForLoadState('networkidle');

  // Click Catalogue tab button
  const catBtn = page.locator('button:has-text("Catalogue")').first();
  await catBtn.click();
  await page.waitForTimeout(600);

  // Search Seated Bench
  await page.fill('input[placeholder*="Search"]', 'Seated Bench');
  await page.waitForTimeout(500);

  // Click Inspect 3D button
  const inspectBtn = page.locator('[data-testid="inspect-3d-bench_seated_knee_tuck"]').first();
  await inspectBtn.click();
  await page.waitForTimeout(1200);

  const dest = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/pilots/pilot_knee_tuck_modal_mobile_dark.png';
  await page.screenshot({ path: dest });
  console.log('Saved mobile modal dark screenshot to', dest);
  await browser.close();
})();
