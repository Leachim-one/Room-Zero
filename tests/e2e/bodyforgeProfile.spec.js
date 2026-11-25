import { test, expect } from '@playwright/test';
import path from 'path';

test.describe('Body Forge (BF-3) - Profile, Goals, Photos & Timeline Suite', () => {
  const timestamp = Date.now();
  const testUser = {
    name: `BF3 Trainee ${timestamp}`,
    email: `bf3_e2e_${timestamp}@example.com`,
    password: 'Password123!',
  };

  test('Full BF-3 Flow: Onboarding wizard, realistic timeline, 7-day weight average, and private photo vault', async ({ page }) => {
    // 1. Register Trainee Account
    await page.goto('/register');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');

    await page.waitForURL('http://localhost:5174/', { timeout: 15000 });
    await expect(page.locator('text=Crucible Pressure Index')).toBeVisible();

    // 2. Navigate to Body Forge
    await page.click('a[data-testid="nav-bodyweight"]');
    await page.waitForURL('**/bodyweight');
    await expect(page.locator('h1:has-text("Body Forge // Calisthenic Overload")')).toBeVisible();

    // 3. Switch to Profile & Goals Tab
    const profileTabBtn = page.locator('button[data-testid="profile-goals-tab-btn"]');
    await expect(profileTabBtn).toBeVisible();
    await profileTabBtn.click();

    // Verify Profile Hub Loaded
    await expect(page.locator('text=Trainee Profile & Blueprint')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf3/01_profile_overview_initial.png', fullPage: true });

    // 4. Launch Onboarding Wizard
    const wizardBtn = page.locator('button:has-text("Edit Profile / Wizard")');
    await expect(wizardBtn).toBeVisible();
    await wizardBtn.click();

    // Verify Step 1: Biometrics
    await expect(page.locator('text=Biometrics & Units')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf3/02_wizard_step1_biometrics.png' });

    // Step 1 to Step 2
    await page.click('button:has-text("Next")');

    // Verify Step 2: Cadence & Experience
    await expect(page.locator('text=Training Cadence & Experience')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf3/03_wizard_step2_cadence.png' });

    // Step 2 to Step 3
    await page.click('button:has-text("Next")');

    // Verify Step 3: Limitations & Dietary Context
    await expect(page.locator('text=Limitations & Dietary Context')).toBeVisible();
    // Select "Wrists" limitation
    const wristsOption = page.locator('button:has-text("Wrists")');
    await wristsOption.click();
    await page.screenshot({ path: 'tests/screenshots/bf3/04_wizard_step3_limitations.png' });

    // Step 3 to Step 4
    await page.click('button:has-text("Next")');

    // Verify Step 4: Goals & Focus Areas
    await expect(page.locator('text=Goals & Focus Areas')).toBeVisible();
    const superhumanGoal = page.locator('button:has-text("Superhuman")');
    await expect(superhumanGoal).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf3/05_wizard_step4_goals.png' });

    // Save and Finish Wizard
    await page.click('button:has-text("Save & Finish")');
    await page.waitForTimeout(500);

    // Verify Updated Profile State
    await expect(page.locator('text=⚠️ wrists Filtered')).toBeVisible();

    // 5. Weight Log & 7-Day Moving Average Test
    await page.click('button:has-text("Log Weight")');
    await expect(page.locator('text=Log Daily Bodyweight')).toBeVisible();

    // Input new weight
    const weightInput = page.locator('input[type="number"][min="20"]');
    await weightInput.fill('78.5');
    const noteInput = page.locator('input[placeholder*="Morning fasting"]');
    await noteInput.fill('Morning weigh-in after push session');

    await page.click('button:has-text("Save Log")');
    await page.waitForTimeout(600);

    // Verify KPI & chart update
    await expect(page.locator('text=78.5').first()).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf3/06_weight_chart_and_trend.png' });

    // 6. Private Photo Vault Upload Test
    await page.click('button:has-text("Add Photo")');
    await expect(page.locator('text=Upload Private Photo')).toBeVisible();

    // Select file
    const fileInput = page.locator('input[type="file"]');
    const testFilePath = path.resolve('tests/fixtures/test_checkin.jpg');
    await fileInput.setInputFiles(testFilePath);

    const captionInput = page.locator('input[placeholder*="Month 1 front check-in"]');
    await captionInput.fill('Baseline physique reference (auth-gated, EXIF-stripped)');

    await page.click('button:has-text("Upload Securely")');
    await page.waitForTimeout(1000);

    // Verify Photo is displayed blurred by default
    const tapToRevealBtn = page.locator('button:has-text("Tap to Reveal")');
    await expect(tapToRevealBtn).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf3/07_photo_uploaded_blurred.png' });

    // 7. Reveal Photo (Unblur)
    await tapToRevealBtn.click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'tests/screenshots/bf3/08_photo_revealed_unblurred.png' });

    // 8. Verify Realistic Timeline & 4-Week Milestones Roadmap
    await expect(page.locator('text=Realistic Timeline & Milestones Roadmap')).toBeVisible();
    await expect(page.locator('text=4-Week Milestone Checkpoints')).toBeVisible();
    await expect(page.locator('text=Week 4').first()).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/bf3/09_timeline_and_milestones.png' });

    // 9. Delete Photo
    page.on('dialog', (dialog) => dialog.accept());
    const deletePhotoBtn = page.locator('button[title="Delete photo"]').first();
    await deletePhotoBtn.click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: 'tests/screenshots/bf3/10_photo_deleted.png' });
  });
});
