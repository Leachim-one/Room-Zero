import { chromium } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const SCREENSHOT_DIR = path.resolve('tests/screenshots/bf1');
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

const EXERCISES_TO_CAPTURE = [
  { key: 'wall_pushup', name: 'Wall Push-Up', muscle: 'Chest' },
  { key: 'standard_pushup', name: 'Standard Military Push-Up', muscle: 'Chest' },
  { key: 'bench_dips', name: 'Bench Dips', muscle: 'Triceps' },
  { key: 'pike_pushup', name: 'Pike Push-Up', muscle: 'Shoulders' },
  { key: 'wall_handstand_hold', name: 'Wall Handstand Hold', muscle: 'Shoulders' },
  { key: 'table_inverted_row', name: 'Table Inverted Row', muscle: 'Back' },
  { key: 'towel_isometric_curl', name: 'Towel Isometric Curl', muscle: 'Biceps' },
  { key: 'plank_hold', name: 'Plank Hold', muscle: 'Abs/Core' },
  { key: 'bodyweight_squat', name: 'Bodyweight Squat', muscle: 'Legs' },
  { key: 'cossack_squat', name: 'Cossack Squat (Front View)', muscle: 'Legs' },
  { key: 'glute_bridge', name: 'Glute Bridge', muscle: 'Glutes' },
  { key: 'mountain_climbers', name: 'Mountain Climbers', muscle: 'Conditioning' },
];

async function capture() {
  console.log('Launching browser for BF-1 Frame Sequence captures...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 850 },
    colorScheme: 'dark',
  });
  const page = await context.newPage();

  // 1. Login or Register
  console.log('Logging in to White Room...');
  await page.goto('http://localhost:5174/login', { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', 'admin@whiteroom.dev');
  await page.fill('input[type="password"]', 'RoomZero2026!');
  await page.click('button[type="submit"]');

  // If login fails or redirects to '/', wait for either
  try {
    await page.waitForURL('http://localhost:5174/', { timeout: 8000 });
  } catch (e) {
    // Register fallback if admin account doesn't exist
    console.log('Falling back to fresh user registration...');
    const ts = Date.now();
    await page.goto('http://localhost:5174/register', { waitUntil: 'networkidle' });
    await page.fill('input[type="text"]', `Capture User ${ts}`);
    await page.fill('input[type="email"]', `capture_${ts}@example.com`);
    await page.fill('input[type="password"]', 'RoomZero2026!');
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 10000 });
  }
  console.log('Authenticated.');

  // 2. Capture Pose Editor Frame Sequences for >= 10 Exercises
  console.log('Navigating to /dev/pose-editor...');
  await page.goto('http://localhost:5174/dev/pose-editor', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  for (let i = 0; i < EXERCISES_TO_CAPTURE.length; i++) {
    const item = EXERCISES_TO_CAPTURE[i];
    console.log(`[${i + 1}/${EXERCISES_TO_CAPTURE.length}] Capturing ${item.name} (${item.key})...`);

    // Select exercise
    await page.selectOption('select', item.key);
    await page.waitForTimeout(400);

    // Click Frame 1 (Start pose)
    const frameButtons = page.locator('button:has-text("F1:")');
    if (await frameButtons.count() > 0) {
      await frameButtons.first().click();
      await page.waitForTimeout(200);
    }
    const frame1Path = path.join(SCREENSHOT_DIR, `${String(i + 1).padStart(2, '0')}_${item.key}_frame1_start.png`);
    await page.screenshot({ path: frame1Path });

    // Click Frame 2 (Peak contraction / Lower)
    const frame2Buttons = page.locator('button:has-text("F2:")');
    if (await frame2Buttons.count() > 0) {
      await frame2Buttons.first().click();
      await page.waitForTimeout(200);
      const frame2Path = path.join(SCREENSHOT_DIR, `${String(i + 1).padStart(2, '0')}_${item.key}_frame2_peak.png`);
      await page.screenshot({ path: frame2Path });
    }
  }

  // 3. Capture Form Detail Modal in /bodyweight
  console.log('Navigating to /bodyweight...');
  await page.goto('http://localhost:5174/bodyweight', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  // Switch to Movement Catalogue tab
  const catalogueTab = page.locator('button:has-text("Catalogue")');
  if (await catalogueTab.count() > 0) {
    await catalogueTab.first().click();
    await page.waitForTimeout(500);
  }

  // Click Form Detail for standard_pushup
  console.log('Opening Form Detail modal for standard_pushup...');
  const detailBtn = page.locator('[data-testid="inspect-3d-standard_pushup"]');
  if (await detailBtn.count() > 0) {
    await detailBtn.click();
    await page.waitForSelector('[data-testid="exercise-detail-modal"]', { timeout: 5000 });
    await page.waitForTimeout(600);

    const modalPath = path.join(SCREENSHOT_DIR, '13_bodyweight_form_detail_modal.png');
    await page.screenshot({ path: modalPath });
    console.log('Saved Form Detail modal screenshot:', modalPath);

    // Toggle reduced motion in modal
    const reducedMotionToggle = page.locator('[data-testid="exercise-detail-modal"] button[aria-label="Toggle static reduced-motion view"]');
    if (await reducedMotionToggle.count() > 0) {
      await reducedMotionToggle.click();
      await page.waitForTimeout(400);
      const reducedPath = path.join(SCREENSHOT_DIR, '14_bodyweight_modal_reduced_motion.png');
      await page.screenshot({ path: reducedPath });
      console.log('Saved Reduced Motion side-by-side screenshot:', reducedPath);
    }
  }

  await browser.close();
  console.log('All screenshots captured successfully in', SCREENSHOT_DIR);
}

capture().catch((err) => {
  console.error('Capture failed:', err);
  process.exit(1);
});
