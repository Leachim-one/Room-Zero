const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ARTIFACT_DIR = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/fixB';

(async () => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const timestamp = Date.now();
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', 'FixB Visual ' + timestamp);
  await page.fill('input[type="email"]', 'fixb_vis_' + timestamp + '@example.com');
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

  // 1. Desktop 1920x1080 Left Rail
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('http://localhost:5174/bodyweight');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '01_desktop_left_rail_1920.png') });

  // 2. Desktop 1280x720 Left Rail
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '02_desktop_left_rail_1280.png') });

  // 3. Tablet Landscape 1024x768 Horizontal Scroll Strip
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '03_tablet_horizontal_strip_1024.png') });

  // 4. Tablet Portrait 768x1024
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '04_tablet_portrait_768.png') });

  // 5. Mobile Phone 390x844
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '05_mobile_phone_390.png') });

  // 6. Today's Assignment Card on Mobile 390x844
  const assignmentCard = page.locator('div:has-text("Today\'s Assignment")').first();
  if (await assignmentCard.isVisible()) {
    await assignmentCard.screenshot({ path: path.join(ARTIFACT_DIR, '06_todays_assignment_card_mobile.png') });
  }

  // 7. Deep Link: Wellbeing on Desktop
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://localhost:5174/bodyweight/wellbeing');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '07_deep_link_wellbeing.png') });

  // 8. Deep Link: Fuel on Desktop
  await page.goto('http://localhost:5174/bodyweight/fuel');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: path.join(ARTIFACT_DIR, '08_deep_link_fuel.png') });

  await browser.close();
  console.log('Screenshots saved successfully to', ARTIFACT_DIR);
})();
