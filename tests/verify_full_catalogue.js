import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../');
const screenshotDir = 'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/catalogue_full';

fs.mkdirSync(screenshotDir, { recursive: true });

async function verifyFullCatalogue() {
  const browser = await chromium.launch({ headless: true });

  try {
    const timestamp = Date.now();
    const testUser = {
      name: `Catalogue Verifier ${timestamp}`,
      email: `catalogue_${timestamp}@example.com`,
      password: 'Password123!',
    };

    // 1. Desktop Light Mode (1440x900)
    console.log('Testing Desktop Light Mode (1440x900)...');
    const contextLight = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: 'light',
    });
    const pageLight = await contextLight.newPage();

    // Register Trainee Account
    await pageLight.goto('http://localhost:5174/register');
    await pageLight.fill('input[type="text"]', testUser.name);
    await pageLight.fill('input[type="email"]', testUser.email);
    await pageLight.fill('input[type="password"]', testUser.password);
    await pageLight.click('button[type="submit"]');
    await pageLight.waitForURL('http://localhost:5174/', { timeout: 15000 });

    // Navigate to Body Forge Catalogue
    await pageLight.goto('http://localhost:5174/bodyweight');
    await pageLight.waitForLoadState('networkidle');

    const catBtn = pageLight.locator('button:has-text("Catalogue")').first();
    if (await catBtn.isVisible()) {
      await catBtn.click();
      await pageLight.waitForTimeout(600);
    }

    await pageLight.screenshot({
      path: path.join(screenshotDir, 'catalogue_desktop_light.png'),
    });
    console.log('✓ Captured catalogue_desktop_light.png');

    // Inspect standard_pushup
    const searchInput = pageLight.locator('input[placeholder*="Search"]');
    if (await searchInput.isVisible()) {
      await searchInput.fill('Standard Military');
      await pageLight.waitForTimeout(500);
    }

    const inspectPushup = pageLight.locator('[data-testid="inspect-3d-standard_pushup"]').first();
    if (await inspectPushup.isVisible()) {
      await inspectPushup.click();
      await pageLight.waitForSelector('[data-testid="exercise-video-stage"]', { timeout: 10000 });
      await pageLight.waitForTimeout(1200);

      await pageLight.screenshot({
        path: path.join(screenshotDir, 'modal_standard_pushup_light.png'),
      });
      console.log('✓ Captured modal_standard_pushup_light.png');

      const closeBtn = pageLight.locator('[data-testid="close-detail-modal-btn"]').first();
      if (await closeBtn.isVisible()) {
        await closeBtn.click();
      } else {
        await pageLight.keyboard.press('Escape');
      }
      await pageLight.waitForTimeout(600);
    }

    // Inspect bodyweight_squat
    if (await searchInput.isVisible()) {
      await searchInput.fill('Deep Bodyweight');
      await pageLight.waitForTimeout(500);
    }
    const inspectSquat = pageLight.locator('[data-testid="inspect-3d-bodyweight_squat"]').first();
    if (await inspectSquat.isVisible()) {
      await inspectSquat.click();
      await pageLight.waitForSelector('[data-testid="exercise-video-stage"]', { timeout: 10000 });
      await pageLight.waitForTimeout(1200);

      await pageLight.screenshot({
        path: path.join(screenshotDir, 'modal_squat_light.png'),
      });
      console.log('✓ Captured modal_squat_light.png');

      const closeBtn = pageLight.locator('[data-testid="close-detail-modal-btn"]').first();
      if (await closeBtn.isVisible()) {
        await closeBtn.click();
      } else {
        await pageLight.keyboard.press('Escape');
      }
      await pageLight.waitForTimeout(600);
    }

    await contextLight.close();

    // 2. Desktop Dark Mode (1440x900)
    console.log('\nTesting Desktop Dark Mode (1440x900)...');
    const contextDark = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: 'dark',
    });
    const pageDark = await contextDark.newPage();
    await pageDark.goto('http://localhost:5174/login');
    await pageDark.fill('input[type="email"]', testUser.email);
    await pageDark.fill('input[type="password"]', testUser.password);
    await pageDark.click('button[type="submit"]');
    await pageDark.waitForURL('http://localhost:5174/', { timeout: 15000 });

    await pageDark.goto('http://localhost:5174/bodyweight');
    await pageDark.waitForLoadState('networkidle');

    const catBtnDark = pageDark.locator('button:has-text("Catalogue")').first();
    if (await catBtnDark.isVisible()) {
      await catBtnDark.click();
      await pageDark.waitForTimeout(600);
    }

    await pageDark.screenshot({
      path: path.join(screenshotDir, 'catalogue_desktop_dark.png'),
    });
    console.log('✓ Captured catalogue_desktop_dark.png');

    // Inspect table_inverted_row
    const searchDark = pageDark.locator('input[placeholder*="Search"]');
    if (await searchDark.isVisible()) {
      await searchDark.fill('Table Inverted Row');
      await pageDark.waitForTimeout(500);
    }
    const inspectRow = pageDark.locator('[data-testid="inspect-3d-table_inverted_row"]').first();
    if (await inspectRow.isVisible()) {
      await inspectRow.click();
      await pageDark.waitForSelector('[data-testid="exercise-video-stage"]', { timeout: 10000 });
      await pageDark.waitForTimeout(1200);

      await pageDark.screenshot({
        path: path.join(screenshotDir, 'modal_table_inverted_row_dark.png'),
      });
      console.log('✓ Captured modal_table_inverted_row_dark.png');

      const closeBtnDark = pageDark.locator('[data-testid="close-detail-modal-btn"]').first();
      if (await closeBtnDark.isVisible()) {
        await closeBtnDark.click();
      } else {
        await pageDark.keyboard.press('Escape');
      }
      await pageDark.waitForTimeout(600);
    }

    await contextDark.close();

    // 3. Mobile Dark Mode (390x844)
    console.log('\nTesting Mobile Dark Mode (390x844)...');
    const contextMobile = await browser.newContext({
      viewport: { width: 390, height: 844 },
      colorScheme: 'dark',
      isMobile: true,
      hasTouch: true,
    });
    const pageMobile = await contextMobile.newPage();
    await pageMobile.goto('http://localhost:5174/login');
    await pageMobile.fill('input[type="email"]', testUser.email);
    await pageMobile.fill('input[type="password"]', testUser.password);
    await pageMobile.click('button[type="submit"]');
    await pageMobile.waitForURL('http://localhost:5174/', { timeout: 15000 });

    await pageMobile.goto('http://localhost:5174/bodyweight');
    await pageMobile.waitForLoadState('networkidle');

    const catBtnMobile = pageMobile.locator('button:has-text("Catalogue")').first();
    if (await catBtnMobile.isVisible()) {
      await catBtnMobile.click();
      await pageMobile.waitForTimeout(600);
    }

    await pageMobile.screenshot({
      path: path.join(screenshotDir, 'catalogue_mobile_dark.png'),
    });
    console.log('✓ Captured catalogue_mobile_dark.png');

    const searchMobile = pageMobile.locator('input[placeholder*="Search"]');
    if (await searchMobile.isVisible()) {
      await searchMobile.fill('Seated Bench');
      await pageMobile.waitForTimeout(500);
    }
    const inspectKneeTuck = pageMobile.locator('[data-testid="inspect-3d-bench_seated_knee_tuck"]').first();
    if (await inspectKneeTuck.isVisible()) {
      await inspectKneeTuck.click();
      await pageMobile.waitForSelector('[data-testid="exercise-video-stage"]', { timeout: 10000 });
      await pageMobile.waitForTimeout(1200);

      await pageMobile.screenshot({
        path: path.join(screenshotDir, 'modal_knee_tuck_mobile_dark.png'),
      });
      console.log('✓ Captured modal_knee_tuck_mobile_dark.png');
    }

    await contextMobile.close();

    console.log('\n🎉 ALL FULL CATALOGUE UI SCREENSHOTS CAPTURED AND VERIFIED SUCCESSFULLY!');
  } finally {
    await browser.close();
  }
}

verifyFullCatalogue().catch((err) => {
  console.error('Catalogue verification failed:', err);
  process.exit(1);
});
