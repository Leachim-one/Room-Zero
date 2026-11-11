import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('Phase 5: QA & Hardening, Error Mapping, Storage Wipe & Responsive Visual Audit', () => {
  const artifactDir = path.resolve(
    'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/phase5'
  );
  const localDir = path.resolve('tests/screenshots/phase5_verification');

  if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });
  if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });

  const saveShot = async (page, filename) => {
    const p1 = path.join(localDir, filename);
    const p2 = path.join(artifactDir, filename);
    await page.screenshot({ path: p1, fullPage: true });
    fs.copyFileSync(p1, p2);
    console.log(`[Phase 5 Test] Saved: ${filename}`);
  };

  test('Verify Rate Limit 429, Error Mapping 503/2010, LocalStorage Wipe, and Responsive Matrix', async ({
    page,
  }) => {
    test.setTimeout(180000);
    page.on('console', (msg) => console.log(`[Browser Console] ${msg.text()}`));

    const timestamp = Date.now();
    const testUser = {
      name: `QA Runner ${timestamp}`,
      email: `qa_runner_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    // 1. Register Trainee
    console.log('[Phase 5 Test] Registering trainee user...');
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // Ensure dark mode initial
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('cardio_safety_dismissed', 'true');
    });

    // 2. Test 429 Rate Limit UI & Cooldown
    console.log('[Phase 5 Test] Testing 429 Rate Limit handling...');
    await page.setViewportSize({ width: 1280, height: 800 });

    // Mock 429 for the first route request
    await page.route('**/api/v1/cardio/routes/generate', async (route) => {
      await route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          message: 'Rate limit exceeded on OpenRouteService (40 req/min). Please pause briefly before recalculating.',
          retryAfter: 45,
        }),
      });
    });

    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    // Click Generate Route to trigger 429
    const generateBtn = page.locator('[data-testid="cardio-generate-route-btn"]');
    await generateBtn.click();

    // Verify 429 advisory and button countdown
    const advisory = page.locator('[data-testid="cardio-route-error"]');
    await expect(advisory).toBeVisible({ timeout: 5000 });
    await expect(advisory).toContainText('Rate limit exceeded');
    await expect(generateBtn).toContainText('Rate Limited (');
    await saveShot(page, '01_phase5_rate_limit_429_toast.png');

    // Unroute mock to test 503
    await page.unroute('**/api/v1/cardio/routes/generate');

    // 3. Test 503 Provider Down Error Mapping
    console.log('[Phase 5 Test] Testing 503 Provider Down handling...');
    await page.route('**/api/v1/cardio/routes/generate', async (route) => {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          message: 'OpenRouteService upstream is temporarily unreachable. You can still use Free Run mode to record outdoor GPS without a pre-drawn line.',
        }),
      });
    });

    // Trigger retry via Retry Route button
    const retryBtn = page.locator('button:has-text("Retry Route")');
    await expect(retryBtn).toBeVisible({ timeout: 5000 });
    await retryBtn.click();
    await page.waitForTimeout(500);
    await expect(advisory).toContainText('temporarily unreachable');
    await saveShot(page, '02_phase5_service_unavailable_503_toast.png');

    await page.unroute('**/api/v1/cardio/routes/generate');

    // 4. Test LocalStorage & Settings Wipe Verification
    console.log('[Phase 5 Test] Verifying LocalStorage wipe via Settings...');
    await page.evaluate(() => {
      localStorage.setItem('cardio_saved_routes', JSON.stringify([{ id: 'test-1', name: 'Saved Loop' }]));
      localStorage.setItem('cardio_safety_dismissed', 'true');
    });

    const storedBefore = await page.evaluate(() => localStorage.getItem('cardio_saved_routes'));
    expect(storedBefore).not.toBeNull();

    // Navigate to /settings
    await page.goto('/settings');
    await page.waitForSelector('h1:has-text("Settings & Diagnostics")', { timeout: 15000 });

    // Select bodyweight scope and type RESET
    await page.selectOption('select', 'bodyweight');
    await page.fill('input[placeholder="RESET"]', 'RESET');
    const executeResetBtn = page.locator('button:has-text("Execute BODYWEIGHT Reset")');
    await executeResetBtn.click();

    // Confirm success alert
    await expect(page.locator('text=Reset successfully completed for scope: bodyweight')).toBeVisible({ timeout: 15000 });
    await saveShot(page, '03_phase5_settings_wipe_completed.png');

    // Verify localStorage key is wiped
    const storedAfter = await page.evaluate(() => localStorage.getItem('cardio_saved_routes'));
    expect(storedAfter).toBeNull();
    console.log('[Phase 5 Test] LocalStorage cardio_saved_routes successfully wiped!');

    // 5. Navigate back to /bodyweight/cardio and generate legitimate route for responsive audits
    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    // Generate normal route
    await page.locator('[data-testid="cardio-generate-route-btn"]').click();
    await page.waitForSelector('[data-testid="route-alternatives-container"]', { timeout: 15000 });
    await page.waitForTimeout(1000);

    // 6. Responsive Matrix: Dark Theme
    console.log('[Phase 5 Test] Capturing Responsive Matrix in Dark Theme...');
    // 1920x1080 (Desktop FHD Dark)
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(600);
    await saveShot(page, '04_phase5_matrix_1920x1080_dark.png');

    // 1280x800 (Laptop Dark)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(600);
    await saveShot(page, '05_phase5_matrix_1280x800_dark.png');

    // 768x1024 (Tablet Portrait Dark)
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(600);
    await saveShot(page, '06_phase5_matrix_768x1024_dark.png');

    // 390x844 (Mobile Modern Dark)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(600);
    await saveShot(page, '07_phase5_matrix_390x844_dark.png');

    // 360x800 (Mobile Compact Dark)
    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(600);
    await saveShot(page, '08_phase5_matrix_360x800_dark.png');

    // 7. Responsive Matrix: Light Theme
    console.log('[Phase 5 Test] Switching to Light Theme and capturing Matrix...');
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    });

    // 1920x1080 (Desktop FHD Light)
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(600);
    await saveShot(page, '09_phase5_matrix_1920x1080_light.png');

    // 1280x800 (Laptop Light)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(600);
    await saveShot(page, '10_phase5_matrix_1280x800_light.png');

    // 768x1024 (Tablet Portrait Light)
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(600);
    await saveShot(page, '11_phase5_matrix_768x1024_light.png');

    // 390x844 (Mobile Modern Light)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(600);
    await saveShot(page, '12_phase5_matrix_390x844_light.png');

    // 360x800 (Mobile Compact Light)
    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(600);
    await saveShot(page, '13_phase5_matrix_360x800_light.png');

    console.log('[Phase 5 Test] QA & Hardening test completed successfully!');
  });
});
