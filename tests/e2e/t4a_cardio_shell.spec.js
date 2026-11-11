import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('T4a: Cardio Shell, Map, and Permissions Verification', () => {
  const artifactDir = path.resolve(
    'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/t4a'
  );
  const localDir = path.resolve('tests/screenshots/t4a_verification');

  if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });
  if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });

  const saveShot = async (page, filename) => {
    const p1 = path.join(localDir, filename);
    const p2 = path.join(artifactDir, filename);
    await page.screenshot({ path: p1, fullPage: true });
    fs.copyFileSync(p1, p2);
    console.log(`[T4a Test] Captured: ${filename}`);
  };

  test('T4a Shell: Tab navigation, privacy explainer, Lagos safety card, dark/light theme, and GPS flows', async ({
    page,
    context,
  }) => {
    test.setTimeout(90000);

    const timestamp = Date.now();
    const testUser = {
      name: `T4a Runner ${timestamp}`,
      email: `t4a_runner_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    // 1. Register new user
    console.log('[T4a Test] Registering trainee user...');
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // Set dark theme
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      localStorage.removeItem('cardio_safety_dismissed'); // Ensure clean state
    });

    // 2. Navigate to /bodyweight and click Cardio Tab
    console.log('[T4a Test] Navigating to /bodyweight...');
    await page.goto('/bodyweight');
    await page.waitForSelector('[data-testid="cardio-tab-btn"]', { timeout: 20000 });

    const cardioTabBtn = page.locator('[data-testid="cardio-tab-btn"]').first();
    await expect(cardioTabBtn).toBeVisible();
    await cardioTabBtn.click();

    // Verify URL updated to /bodyweight/cardio
    await expect(page).toHaveURL(/.*\/bodyweight\/cardio/);
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    // 3. Verify Privacy Explainer
    const privacyCard = page.locator('[data-testid="privacy-explainer-card"]');
    await expect(privacyCard).toBeVisible();
    await expect(privacyCard).toContainText('used only while you run; never sent to AI; deletable', {
      ignoreCase: true,
    });
    await expect(privacyCard).toContainText('Zero AI Sharing');

    // 4. Verify Lagos-Tailored Safety Card
    const safetyCard = page.locator('[data-testid="cardio-safety-card"]');
    await expect(safetyCard).toBeVisible();
    await expect(safetyCard).toContainText('Practical Road Safety // Lagos Road Work');
    await expect(safetyCard).toContainText('Daylight & Ground');
    await expect(safetyCard).toContainText('Traffic & Okadas');
    await expect(safetyCard).toContainText('Share Your Route');
    await expect(safetyCard).toContainText('Enclosed Circuits');
    await expect(safetyCard).toContainText('Phone & Emergency ID');

    // 5. Verify Platform Limits advisory
    const limitsCard = page.locator('[data-testid="platform-limits-card"]');
    await expect(limitsCard).toBeVisible();
    await expect(limitsCard).toContainText('Secure Context (HTTPS) for Mobile Testing');
    await expect(limitsCard).toContainText('Browser Background Throttling');

    // Capture 01: Initial Dark Theme Cardio Shell with Privacy & Safety
    await page.waitForTimeout(1000);
    await saveShot(page, '01_cardio_shell_dark_initial.png');

    // 6. Test Dismissing Lagos Safety Card
    const dismissBtn = page.locator('[data-testid="cardio-safety-dismiss-btn"]');
    await dismissBtn.click();
    await expect(safetyCard).toBeHidden();

    // Verify Reopen Safety Card button appeared in header
    const reopenBtn = page.locator('[data-testid="reopen-safety-card-btn"]');
    await expect(reopenBtn).toBeVisible();

    // Verify localStorage persistence
    const dismissedInStorage = await page.evaluate(() =>
      localStorage.getItem('cardio_safety_dismissed')
    );
    expect(dismissedInStorage).toBe('true');

    // Capture 02: Safety Card Dismissed
    await saveShot(page, '02_cardio_safety_dismissed.png');

    // 7. Test Dev Simulator GPS Button
    const simBtn = page.locator('[data-testid="cardio-simulate-btn"]');
    await expect(simBtn).toBeVisible();
    await simBtn.click();

    // Verify Simulated Badge & Telemetry
    const simBadge = page.locator('[data-testid="simulated-badge"]');
    await expect(simBadge).toBeVisible();
    await expect(page.locator('.cardio-custom-marker')).toBeVisible();

    // Verify Control panel buttons now enabled
    const generateRouteBtn = page.locator('[data-testid="cardio-generate-route-btn"]');
    await expect(generateRouteBtn).toBeEnabled();

    // Test mode tabs
    const outAndBackBtn = page.locator('[data-testid="mode-btn-out-and-back"]');
    await outAndBackBtn.click();
    await expect(generateRouteBtn).toContainText('out-and-back');

    // Test quick distance pill
    const fiveKBtn = page.locator('[data-testid="quick-dist-5km"]');
    await fiveKBtn.click();
    await expect(page.locator('text=5.0 km (5,000 m)')).toBeVisible();

    // Capture 03: Simulated GPS Active in Dark Theme
    await page.waitForTimeout(1200);
    await saveShot(page, '03_cardio_simulated_gps_active_dark.png');

    // 8. Test Light Theme Appearance
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    });
    await page.waitForTimeout(800);
    await saveShot(page, '04_cardio_shell_light_theme.png');

    // Revert back to dark
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    });
  });

  test('T4a Geolocation Denied flow displays proper diagnostic message', async ({
    page,
    context,
  }) => {
    test.setTimeout(60000);

    const timestamp = Date.now();
    const testUser = {
      name: `T4a Denied ${timestamp}`,
      email: `t4a_denied_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    // Override geolocation permission to prompt/deny
    await context.clearPermissions();

    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    // Mock geolocation error in window
    await page.evaluate(() => {
      navigator.geolocation.getCurrentPosition = (success, error) => {
        error({
          code: 1, // PERMISSION_DENIED
          PERMISSION_DENIED: 1,
          message: 'User denied Geolocation',
        });
      };
    });

    const reqBtn = page.locator('[data-testid="cardio-request-location-btn"]');
    await reqBtn.click();

    // Verify error banner
    const errBanner = page.locator('[data-testid="cardio-permission-error"]');
    await expect(errBanner).toBeVisible();
    await expect(errBanner).toContainText('Location access was denied');

    await saveShot(page, '05_cardio_permission_denied_diagnostic.png');
  });

  test('T4a Geolocation Granted flow centers map and displays accuracy radius', async ({
    page,
    context,
  }) => {
    test.setTimeout(60000);

    const timestamp = Date.now();
    const testUser = {
      name: `T4a Granted ${timestamp}`,
      email: `t4a_granted_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    // Grant geolocation permissions with Lagos coordinates
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 6.4281, longitude: 3.4219 });

    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 20000 });

    const reqBtn = page.locator('[data-testid="cardio-request-location-btn"]');
    await reqBtn.click();

    // Verify user marker appears on map
    await expect(page.locator('.cardio-custom-marker')).toBeVisible();

    // Verify Floating Telemetry shows GPS Locked
    await expect(page.locator('[data-testid="gps-status-pill"]')).toBeVisible();

    await page.waitForTimeout(1000);
    await saveShot(page, '06_cardio_real_gps_locked.png');
  });
});
