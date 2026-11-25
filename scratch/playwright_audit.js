import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const SCREENSHOT_DIR = path.resolve('scratch/screenshots');
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function runBrowserAudit() {
  console.log('Launching Playwright Chromium browser...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    colorScheme: 'dark',
  });
  const page = await context.newPage();

  const consoleLogs = [];
  const consoleErrors = [];
  page.on('console', (msg) => {
    const text = msg.text();
    consoleLogs.push(`[${msg.type()}] ${text}`);
    if (msg.type() === 'error') {
      consoleErrors.push(text);
    }
  });

  page.on('pageerror', (err) => {
    consoleErrors.push(`[PAGE ERROR] ${err.message}`);
  });

  const testEmail = `pw_bf_${Date.now()}@example.com`;
  const testPassword = 'Password123!';

  console.log('1. Navigating to Register page...');
  await page.goto('http://localhost:5174/register');
  await page.waitForLoadState('networkidle');

  await page.fill('input[type="text"]', 'Playwright Trainee');
  await page.fill('input[type="email"]', testEmail);
  await page.fill('input[type="password"]', testPassword);
  await page.click('button[type="submit"]');

  await page.waitForURL('http://localhost:5174/', { timeout: 10000 });
  console.log('✓ Registered and redirected to Dashboard.');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01_dashboard.png') });

  console.log('2. Navigating to Body Forge (/bodyweight)...');
  await page.click('a[data-testid="nav-bodyweight"]');
  await page.waitForURL('**/bodyweight', { timeout: 10000 });
  await page.waitForTimeout(1000);
  console.log('✓ On Body Forge planner.');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02_bodyforge_planner_dark.png') });

  // Switch to Light Mode
  console.log('3. Testing Light Mode on Planner...');
  await page.click('[data-testid="theme-toggle"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03_bodyforge_planner_light.png') });
  // Switch back to Dark Mode
  await page.click('[data-testid="theme-toggle"]');
  await page.waitForTimeout(500);

  // Test Catalogue Tab
  console.log('4. Testing Catalogue View...');
  await page.click('button:has-text("📖 Catalogue")');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04_catalogue_view.png') });

  // Test Search in Catalogue
  console.log('5. Testing search in Catalogue (e.g. "push")...');
  await page.fill('input[placeholder*="Search"]', 'push');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05_catalogue_search.png') });
  await page.fill('input[placeholder*="Search"]', '');

  // Test Stats View
  console.log('6. Testing Stats / PRs View...');
  await page.click('button:has-text("📊 PRs & Volume")');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06_stats_empty.png') });

  // Return to Planner and Launch a session
  console.log('7. Returning to Planner & Launching Chest Session...');
  await page.click('button:has-text("📅 Weekly Split")');
  await page.waitForTimeout(500);
  await page.click('button:has-text("Chest (Push-Ups)")');
  await page.waitForTimeout(1500);
  console.log('✓ Workout Chamber launched.');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07_workout_chamber.png') });

  // Open Swap Modal
  console.log('8. Testing Swap Variation Modal...');
  await page.click('button:has-text("Swap Variation")');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08_swap_modal.png') });
  await page.click('button[aria-label="Close Variation Swapper"]');
  await page.waitForTimeout(500);

  // Log Set 1
  console.log('9. Logging Set 1...');
  await page.click('button:has-text("Log Set 1")');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09_rest_timer.png') });

  // Skip Rest
  console.log('10. Skipping Rest...');
  if (await page.locator('button:has-text("Skip Rest")').isVisible()) {
    await page.click('button:has-text("Skip Rest")');
    await page.waitForTimeout(500);
  }

  // Finish Workout
  console.log('11. Submitting & Committing Workout...');
  await page.click('button:has-text("Finish & Commit Workout")');
  await page.waitForSelector('text=Workout Logged // Crucible Auto-Completed', { timeout: 10000 });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '10_workout_completed_summary.png') });

  // Return to Planner
  await page.click('button:has-text("Return to Planner")');
  await page.waitForTimeout(500);

  // Visit Stats View after Workout to capture Volume Distribution
  console.log('11b. Capturing Stats View with Volume Distribution...');
  await page.click('button:has-text("📊 PRs & Volume")');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '10b_stats_volume_populated.png') });

  // Return to Dashboard and check checklist
  console.log('12. Checking Dashboard Habit Checklist...');
  await page.click('a[data-testid="nav-dashboard"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 10000 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11_dashboard_habit_completed.png') });

  // Test Mobile Viewport (iPhone 13 / 390x844)
  console.log('13. Testing Mobile Viewport (390x844)...');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://localhost:5174/bodyweight');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '12_mobile_bodyforge_planner.png') });

  console.log('Browser audit completed.');
  console.log('Console Errors:', consoleErrors);

  await browser.close();
}

runBrowserAudit().catch((err) => {
  console.error('Browser audit failed:', err);
  process.exit(1);
});
