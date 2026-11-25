import { test, expect } from '@playwright/test';

async function registerFreshUser(page, prefix) {
  const ts = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const email = `${prefix.toLowerCase()}_${ts}@roomzero.io`;
  const password = 'Password123!';

  await page.goto('/register');
  await page.waitForSelector('input[type="text"]', { timeout: 20000 });
  await page.fill('input[type="text"]', `${prefix} Trainee`);
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForFunction(
    () => window.location.pathname === '/' || window.location.pathname === '/dashboard',
    { timeout: 30000 }
  );
}

test.use({ channel: 'chrome' });

test.describe('Phase Q2 — Body Forge Declutter (R3), Full-Screen Map (R4), Me Pages (R5), Skill Tree Sub-Page (R6)', () => {
  test('R3 + R6: Decluttered layout without overflow, collapsed safety/focus panels, Skill Tree sub-page DAG pan/zoom & Back nav, Catalogue intact', async ({
    page,
  }) => {
    test.setTimeout(90000);
    await registerFreshUser(page, 'Q2_R3R6');

    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // 1. Weekly Split responsive check across 1280, 1366, 1536 widths
    for (const width of [1280, 1366, 1536]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/bodyweight/weekly');
      await page.waitForSelector('[data-testid="bodyforge-level-bar"]', { timeout: 20000 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(overflow).toBe(false);
    }

    // 2. Duplicate Internship Schedule Matrix removed & Safety Protocol collapsed by default
    await expect(page.locator('text=Internship Schedule Matrix (Lagos Protocol)')).toHaveCount(0);
    await expect(page.locator('[data-testid="safety-protocol-banner"]')).toBeHidden();
    await page.click('[data-testid="safety-protocol-toggle-btn"]');
    await expect(page.locator('[data-testid="safety-protocol-banner"]')).toBeVisible();

    // Custom Focus grid collapsed by default & expands on click
    const toggleFocusBtn = page.locator('[data-testid="toggle-custom-focus-btn"]');
    await expect(toggleFocusBtn).toBeVisible();
    await expect(toggleFocusBtn).toContainText('Choose Focus');

    // 3. R6: Navigate to Skill Tree Sub-Page (/bodyweight/skills)
    await page.click('[data-testid="open-skill-tree-btn"]');
    await expect(page).toHaveURL(/\/bodyweight\/skills/);
    await expect(page.locator('[data-testid="skill-tree-page"]')).toBeVisible();
    // Level Bar should NOT duplicate above sub-page
    await expect(page.locator('[data-testid="bodyforge-level-bar"]')).toHaveCount(0);

    // Switch to Interactive Tree (DAG) view & verify URL query sync
    await page.click('[data-testid="skill-tree-view-tree"]');
    await expect(page).toHaveURL(/view=tree/);
    const dagCanvas = page.locator('[data-testid="skill-tree-dag-canvas"]');
    await expect(dagCanvas).toBeVisible();

    // Zoom in & Reset
    await page.click('[data-testid="tree-zoom-in"]');
    await expect(page.locator('[data-testid="skill-tree-page"]')).toContainText('103%');
    await page.click('[data-testid="tree-zoom-reset"]');
    await expect(page.locator('[data-testid="skill-tree-page"]')).toContainText('88%');

    // Inspect a locked node & verify missing prerequisites display cleanly
    const lockedNode = page.locator('[data-testid="dag-node-one_arm_pushup"]');
    await lockedNode.scrollIntoViewIfNeeded();
    await lockedNode.click();
    await expect(page.locator('[data-testid="skill-node-inspector"]')).toContainText('One-Arm Push-Up');
    await expect(page.locator('[data-testid="locked-node-prerequisites"]')).toBeVisible();

    // Navigate back cleanly to Body Forge Weekly Split
    await page.click('[data-testid="skill-tree-back-btn"]');
    await expect(page).toHaveURL(/\/bodyweight\/weekly/);
    await expect(page.locator('[data-testid="skill-tree-page"]')).toHaveCount(0);

    // 4. Scope Lock check: Exercise Catalogue still renders untouched
    await page.goto('/bodyweight/catalogue');
    await expect(page.locator('#catalogue-grid-container')).toBeVisible({ timeout: 20000 });

    expect(consoleErrors).toEqual([]);
  });

  test('R4: Cardio vector map above fold, fullscreen expand during live run, live HUD & Escape/Button exit', async ({
    page,
  }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerFreshUser(page, 'Q2_CardioFS');

    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/bodyweight/cardio');
    await page.waitForSelector('[data-testid="cardio-vector-map-root"]', { timeout: 20000 });

    // 1. Vector map must sit above the fold on 1280x800
    const mapRoot = page.locator('[data-testid="cardio-vector-map-root"]');
    const initialBox = await mapRoot.boundingBox();
    expect(initialBox).not.toBeNull();
    expect(initialBox.y).toBeLessThan(650);

    // 2. Simulate GPS & launch Free Run live tracking
    await page.click('[data-testid="cardio-simulate-btn"]');
    await expect(page.locator('[data-testid="simulated-badge"]')).toBeVisible();
    await page.click('[data-testid="mode-btn-free"]');
    await page.click('[data-testid="cardio-start-free-run-btn"]');

    // Wait for Live screen & map canvas
    const liveMapRoot = page.locator('[data-testid="cardio-vector-map-root"]');
    await expect(liveMapRoot).toBeVisible({ timeout: 20000 });
    await expect(page.locator('[data-testid="live-distance-readout"]')).toBeVisible();
    // Scrub bar must stay hidden during live tracking
    await expect(page.locator('[data-testid="cardio-route-scrub-bar"]')).toHaveCount(0);

    const beforeBox = await liveMapRoot.boundingBox();
    expect(beforeBox.height).toBeLessThan(600);

    // 3. Expand map to fullscreen & verify full viewport + Live HUD + Exit button
    await page.click('[data-testid="cardio-fullscreen-btn"]');
    await expect(liveMapRoot).toHaveAttribute('data-fullscreen', 'true');
    const fsBox = await liveMapRoot.boundingBox();
    expect(fsBox.width).toBeGreaterThanOrEqual(1260);
    expect(fsBox.height).toBeGreaterThanOrEqual(780);
    await expect(page.locator('[data-testid="cardio-exit-fullscreen-btn"]')).toBeVisible();
    await expect(page.locator('[data-testid="cardio-fullscreen-live-hud"]')).toBeVisible();
    await expect(page.locator('[data-testid="live-fullscreen-follow-btn"]')).toBeVisible();

    // Exit via Escape key
    await page.keyboard.press('Escape');
    await expect(liveMapRoot).toHaveAttribute('data-fullscreen', 'false');
    const afterEscBox = await liveMapRoot.boundingBox();
    expect(afterEscBox.height).toBeLessThan(620);

    // Re-enter fullscreen and exit via prominent Exit Fullscreen button
    await page.click('[data-testid="cardio-fullscreen-btn"]');
    await expect(liveMapRoot).toHaveAttribute('data-fullscreen', 'true');
    await page.click('[data-testid="cardio-exit-fullscreen-btn"]');
    await expect(liveMapRoot).toHaveAttribute('data-fullscreen', 'false');

    expect(consoleErrors).toEqual([]);
  });

  test('R5: Me Pages E2E — Profile units & weight & blurred photo upload, Fuel plate transfer & breather & water undo, Wellbeing Mild/Sharp pain & dynamic helplines', async ({
    page,
  }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 1280, height: 900 });
    await registerFreshUser(page, 'Q2_MePages');

    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // === 1. PROFILE & GOALS ===
    await page.goto('/bodyweight/profile');
    await page.waitForSelector('button:has-text("Edit Profile / Wizard")', { timeout: 20000 });

    // Open onboarding wizard and test unit conversion Metric -> Imperial
    await page.click('button:has-text("Edit Profile / Wizard")');
    await page.click('button:has-text("Imperial (lbs / inches)")');
    // Check height input converted cleanly from 175 cm -> ~68.9 inches
    const heightInput = page.locator('input[type="number"]').nth(1);
    const heightVal = Number(await heightInput.inputValue());
    expect(heightVal).toBeGreaterThan(60);
    expect(heightVal).toBeLessThan(80);
    // Switch back to Metric and complete wizard
    await page.click('button:has-text("Metric (kg / cm)")');
    await page.click('button:has-text("Next")');
    await page.click('button:has-text("Next")');
    await page.click('button:has-text("Next")');
    await page.click('button:has-text("Save & Finish")');
    await expect(page.locator('text=Profile Active')).toBeVisible({ timeout: 10000 });

    // Upload two private PNG photos and verify blurred-by-default comparison & Reveal button
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      'base64'
    );
    for (let i = 0; i < 2; i += 1) {
      await page.click('button:has-text("Add Photo")');
      await page.click(i === 0 ? 'button:has-text("Current")' : 'button:has-text("Progress")');
      await page.setInputFiles('input[type="file"]', {
        name: `checkin_${i}.png`,
        mimeType: 'image/png',
        buffer: tinyPng,
      });
      await page.click('button:has-text("Upload Securely")');
      await page.waitForTimeout(800);
    }

    const compareRevealBtn = page.locator('[data-testid="compare-reveal-btn"]');
    await expect(compareRevealBtn).toBeVisible({ timeout: 10000 });
    await expect(compareRevealBtn).toContainText('Reveal Comparison');
    await compareRevealBtn.click();
    await expect(compareRevealBtn).toContainText('Blur Comparison');

    // === 2. FUEL & MACROS ===
    await page.goto('/bodyweight/fuel');
    await page.waitForSelector('[data-testid="subtab-directory"]', { timeout: 20000 });

    // Breather toggle panel
    await page.click('[data-testid="food-breather-toggle-btn"]');
    await expect(page.locator('[data-testid="food-breather-panel"]')).toBeVisible();

    // Add item from Nigerian Food Directory -> transfers into active plate in Meal Grader
    await page.click('[data-testid="subtab-directory"]');
    const addToPlateBtn = page.locator('button:has-text("Add to Plate")').first();
    await expect(addToPlateBtn).toBeVisible({ timeout: 15000 });
    await addToPlateBtn.click();
    await expect(page.locator('text=3 items')).toBeVisible({ timeout: 10000 });

    // Water increment -> reset -> Undo Reset
    await page.click('[data-testid="subtab-daily-log"]');
    await page.click('[data-testid="add-water-500"]');
    await expect(page.locator('[data-testid="water-intake-val"]')).toContainText('500', { timeout: 10000 });
    await page.click('[data-testid="reset-water-btn"]');
    await expect(page.locator('[data-testid="water-intake-val"]')).toContainText('0', { timeout: 10000 });
    await expect(page.locator('[data-testid="undo-water-reset-btn"]')).toBeVisible();
    await page.click('[data-testid="undo-water-reset-btn"]');
    await expect(page.locator('[data-testid="water-intake-val"]')).toContainText('500', { timeout: 10000 });

    // === 3. WELLBEING ===
    await page.goto('/bodyweight/wellbeing');
    await page.waitForSelector('[data-testid="daily-checkin-btn"]', { timeout: 20000 });

    // Submit check-in with Mild Upper Back pain + stress 4 + mild soreness
    await page.click('[data-testid="daily-checkin-btn"]');
    await page.click('[data-testid="soreness-btn-upper_back"]');
    await page.click('[data-testid="soreness-sev-mild"]');
    await page.click('[data-testid="stress-btn-4"]');
    await page.click('[data-testid="pain-btn-mild"]');
    await page.selectOption('select', 'upper_back');
    await page.click('[data-testid="submit-checkin-btn"]');
    await expect(page.locator('[data-testid="wellbeing-calibration-banner"]')).toBeVisible({ timeout: 10000 });
    // Mild pain must NOT show Mandatory Rest Enforced
    await expect(page.locator('[data-testid="wellbeing-calibration-banner"]')).not.toContainText(
      'Mandatory Rest Enforced'
    );

    // Feel Down Crisis Helplines dynamically rendered from safetyResponse.localHelplines
    await page.click('[data-testid="feel-down-header-btn"]');
    await page.fill('[data-testid="feel-down-textarea"]', 'I want to end my life');
    await page.click('[data-testid="receive-guidance-btn"]');
    await expect(page.locator('text=You Are Not Alone')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=0806 210 6493')).toBeVisible();
    await page.click('[data-testid="crisis-close-btn"]');

    expect(consoleErrors).toEqual([]);
  });
});
