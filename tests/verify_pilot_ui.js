import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';

const artifactsDir = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/pilots';
fs.mkdirSync(artifactsDir, { recursive: true });

(async () => {
  console.log('🚀 Running authenticated inspection modal capture...');
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const timestamp = Date.now();
  const testUser = {
    name: `Pilot Verifier ${timestamp}`,
    email: `pilot_mod_${timestamp}@example.com`,
    password: 'Password123!',
  };

  // Register Trainee Account
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', testUser.name);
  await page.fill('input[type="email"]', testUser.email);
  await page.fill('input[type="password"]', testUser.password);
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 15000 });

  // Navigate to Body Forge Catalogue
  await page.goto('http://localhost:5174/bodyweight');
  await page.waitForLoadState('networkidle');

  const catalogueBtn = page.locator('button:has-text("Catalogue")').first();
  if (await catalogueBtn.isVisible()) {
    await catalogueBtn.click();
    await page.waitForTimeout(600);
  }

  // Search Seated Bench
  const searchInput = page.locator('input[placeholder*="Search"]');
  if (await searchInput.isVisible()) {
    await searchInput.fill('Seated Bench');
    await page.waitForTimeout(500);
  }

  // Click Inspect 3D button
  const inspectBtn = page.locator('[data-testid="inspect-3d-bench_seated_knee_tuck"]').first();
  console.log('Clicking inspect-3d-bench_seated_knee_tuck...');
  await inspectBtn.click();
  await page.waitForTimeout(1200);

  // Take screenshot of Desktop Light Theme with ExerciseDetailModal open
  const desktopLightPath = path.join(artifactsDir, 'pilot_knee_tuck_modal_light.png');
  await page.screenshot({ path: desktopLightPath });
  console.log('Saved:', desktopLightPath);

  // Toggle Dark Theme
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
  });
  await page.waitForTimeout(500);

  // Take screenshot of Desktop Dark Theme with ExerciseDetailModal open
  const desktopDarkPath = path.join(artifactsDir, 'pilot_knee_tuck_modal_dark.png');
  await page.screenshot({ path: desktopDarkPath });
  console.log('Saved:', desktopDarkPath);

  // 5. Test Mobile Viewport
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  const mobilePage = await mobileContext.newPage();
  const storageState = await context.storageState();
  await mobileContext.addCookies(storageState.cookies);

  await mobilePage.goto('http://localhost:5174/bodyweight');
  await mobilePage.evaluate(() => {
    document.documentElement.classList.add('dark');
  });
  await mobilePage.waitForLoadState('networkidle');

  const mobileCatalogueBtn = mobilePage.locator('button:has-text("Catalogue")').first();
  if (await mobileCatalogueBtn.isVisible()) {
    await mobileCatalogueBtn.click();
    await mobilePage.waitForTimeout(600);
  }

  const mobileSearch = mobilePage.locator('input[placeholder*="Search"]');
  if (await mobileSearch.isVisible()) {
    await mobileSearch.fill('Seated Bench');
    await mobilePage.waitForTimeout(400);
  }

  const mobileInspectBtn = mobilePage.locator('[data-testid="inspect-3d-bench_seated_knee_tuck"]').first();
  if (await mobileInspectBtn.isVisible()) {
    await mobileInspectBtn.click();
    await mobilePage.waitForTimeout(1200);
  }

  const mobileDarkPath = path.join(artifactsDir, 'pilot_knee_tuck_modal_mobile_dark.png');
  await mobilePage.screenshot({ path: mobileDarkPath });
  console.log('Saved:', mobileDarkPath);

  await browser.close();
  console.log('✨ Modal capture complete!');
})();
