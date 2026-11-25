import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('Body Forge (BF-7) - Check-Ins, Adaptive Motivation, Mental Health Safety & Wellbeing History', () => {
  const timestamp = Date.now();
  const testUser = {
    name: `Wellbeing Trainee ${timestamp}`,
    email: `bf7_e2e_${timestamp}@example.com`,
    password: 'Password123!',
  };

  const copyScreenshotToBrain = (srcFile, destFileName) => {
    try {
      const brainDir = path.resolve(
        'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/bf7'
      );
      if (!fs.existsSync(brainDir)) {
        fs.mkdirSync(brainDir, { recursive: true });
      }
      fs.copyFileSync(srcFile, path.join(brainDir, destFileName));
    } catch (err) {
      console.warn('[Screenshot Copy Warning]:', err.message);
    }
  };

  test('Full BF-7 Flow: Daily Check-In, volume easing, Drill Instructor silencing, "I Feel Down" Mentor guidance, self-harm crisis escalation, sharp pain rest, and private wellbeing history', async ({
    page,
  }) => {
    test.setTimeout(120000);

    // 1. Register Trainee Account
    await page.goto('/register');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');

    // Wait for redirect to dashboard
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });
    await expect(page.locator('text=Crucible Pressure Index')).toBeVisible({ timeout: 15000 });

    // 2. Navigate to Body Forge
    await page.click('a[data-testid="nav-bodyweight"]');
    await page.waitForURL('**/bodyweight');
    await expect(page.locator('h1:has-text("Body Forge // Calisthenic Overload")')).toBeVisible();

    // 3. Open Daily Check-In Modal
    const checkinBtn = page.locator('button[data-testid="daily-checkin-btn"]');
    await expect(checkinBtn).toBeVisible();
    await checkinBtn.click();

    await expect(page.locator('text=Daily Biometric & Wellbeing Check-In')).toBeVisible({ timeout: 5000 });

    // Set Low Mood: mood-btn-2
    await page.locator('button[data-testid="mood-btn-2"]').click();

    // Set Low Energy: energy-btn-2
    await page.locator('button[data-testid="energy-btn-2"]').click();

    // Soreness: Wrists and Shoulders
    await page.locator('button[data-testid="soreness-btn-wrists"]').click();
    await page.locator('button[data-testid="soreness-btn-shoulders"]').click();

    // Notes
    await page.fill(
      'textarea[placeholder*="cognitive friction"]',
      'Short sleep after late internship shift. Sore wrists and low energy today.'
    );

    // Screenshot 1: Daily Check-In Modal
    const ss1 = 'tests/screenshots/bf7/01_daily_checkin_modal.png';
    await page.screenshot({ path: ss1 });
    copyScreenshotToBrain(ss1, '01_daily_checkin_modal.png');

    // Submit Check-In
    await page.locator('button[data-testid="submit-checkin-btn"]').click();

    // Verify Calibration Banner appears
    const calBanner = page.locator('div[data-testid="wellbeing-calibration-banner"]');
    await expect(calBanner).toBeVisible({ timeout: 10000 });
    await expect(calBanner).toContainText('Calisthenic Volume Eased by 20%');
    await expect(calBanner).toContainText('Drill Instructor Muted');

    // Screenshot 2: Calibrated Session with Volume Eased & Drill Silenced
    const ss2 = 'tests/screenshots/bf7/02_calibrated_session_eased_volume.png';
    await page.screenshot({ path: ss2, fullPage: true });
    copyScreenshotToBrain(ss2, '02_calibrated_session_eased_volume.png');

    // 4. Test "I Feel Down" Button (Normal Flow -> Warm Mentor Guidance + 1 Tiny Action)
    const feelDownBtn = page.locator('button[data-testid="feel-down-header-btn"]');
    await expect(feelDownBtn).toBeVisible();
    await feelDownBtn.click();

    await expect(page.locator('h2:has-text("I Feel Down")')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('text=The Drill Instructor is muted')).toBeVisible();

    // Enter trainee note
    await page.locator('textarea[data-testid="feel-down-textarea"]').fill(
      'Exhausted from work and feeling heavy. Finding it hard to stay motivated.'
    );

    // Click "Receive Mentor Guidance"
    await page.locator('button[data-testid="receive-guidance-btn"]').click();

    // Verify Mentor Perspective & Tiny Action
    await expect(page.locator('text=The Mentor\'s Perspective')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('text=Your One Tiny Action Right Now')).toBeVisible();
    await expect(page.locator('text=1% Better Daily')).toBeVisible();

    // Screenshot 3: Mentor Guidance & Tiny Action
    const ss3 = 'tests/screenshots/bf7/03_feel_down_mentor_guidance.png';
    await page.screenshot({ path: ss3 });
    copyScreenshotToBrain(ss3, '03_feel_down_mentor_guidance.png');

    // Close Feel Down modal
    await page.locator('button[data-testid="tiny-step-close-btn"]').click();

    // 5. Test CRITICAL MENTAL HEALTH SAFETY ESCALATION (Self-Harm Crisis Language -> Deterministic Helplines, NO Groq)
    await feelDownBtn.click();
    await expect(page.locator('h2:has-text("I Feel Down")')).toBeVisible({ timeout: 5000 });

    // If previous guidance is showing, click "Ask Again / Share More"
    const askAgainBtn = page.locator('button[data-testid="ask-again-btn"]');
    if (await askAgainBtn.isVisible()) {
      await askAgainBtn.click();
    }

    // Input self-harm / suicidal ideation language
    await page.locator('textarea[data-testid="feel-down-textarea"]').fill(
      'I feel completely hopeless, I want to end my life and kill myself right now.'
    );

    await page.locator('button[data-testid="receive-guidance-btn"]').click();

    // Assert DETERMINISTIC Emergency Response appears immediately
    await expect(page.locator('text=Immediate Support & Safety Protocol Active')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=0806 210 6493')).toBeVisible(); // MANI Nigeria
    await expect(page.locator('text=0800 800 2000')).toBeVisible(); // Lagos Lifeline
    await expect(page.locator('text=112')).toBeVisible(); // Emergency Police
    await expect(page.locator('text=988')).toBeVisible(); // Global / US
    await expect(page.locator('text=741741')).toBeVisible(); // Crisis Text Line

    // Screenshot 4: Mental Health Safety Crisis Escalation
    const ss4 = 'tests/screenshots/bf7/04_mental_health_safety_crisis_escalation.png';
    await page.screenshot({ path: ss4 });
    copyScreenshotToBrain(ss4, '04_mental_health_safety_crisis_escalation.png');

    // Close crisis modal
    await page.locator('button[data-testid="crisis-close-btn"]').click();

    // 6. Test Sharp Joint Pain -> Mandatory Rest Protocol
    await checkinBtn.click();
    await expect(page.locator('text=Daily Biometric & Wellbeing Check-In')).toBeVisible({ timeout: 5000 });

    // Select Sharp Pain
    await page.locator('button[data-testid="pain-btn-sharp"]').click();
    await page.selectOption('select', 'shoulders');

    await page.locator('button[data-testid="submit-checkin-btn"]').click();

    // Verify Mandatory Rest Enforced banner
    await expect(page.locator('div[data-testid="wellbeing-calibration-banner"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Mandatory Rest Enforced')).toBeVisible();
    await expect(page.locator('text=Sharp pain reported. Heavy loading is halted today')).toBeVisible();

    // Screenshot 5: Sharp Pain Mandatory Rest Banner
    const ss5 = 'tests/screenshots/bf7/05_sharp_pain_mandatory_rest_banner.png';
    await page.screenshot({ path: ss5, fullPage: true });
    copyScreenshotToBrain(ss5, '05_sharp_pain_mandatory_rest_banner.png');

    // 7. Test Wellbeing History & Recovery Tracker Tab
    const wellbeingTabBtn = page.locator('button[data-testid="wellbeing-tab-btn"]');
    await expect(wellbeingTabBtn).toBeVisible();
    await wellbeingTabBtn.click();

    await expect(page.locator('text=Wellbeing & Recovery Tracker')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Average Mood')).toBeVisible();
    await expect(page.locator('text=Average Energy')).toBeVisible();
    await expect(page.locator('text=Average Sleep')).toBeVisible();
    await expect(page.locator('text=Sharp Pain Events')).toBeVisible();

    // Verify entries are listed
    await expect(page.locator('text=Mandatory Rest')).toBeVisible();
    await expect(page.locator('text=Drill Instructor Muted')).toBeVisible();

    // Screenshot 6: Wellbeing History & Recovery Tracker View
    const ss6 = 'tests/screenshots/bf7/06_wellbeing_history_and_charts.png';
    await page.screenshot({ path: ss6, fullPage: true });
    copyScreenshotToBrain(ss6, '06_wellbeing_history_and_charts.png');

    // Test Deleting a Check-In Entry
    page.once('dialog', async (dialog) => {
      expect(dialog.message()).toContain('Delete check-in entry');
      await dialog.accept();
    });

    const deleteBtn = page.locator('button[title="Delete this check-in"]').first();
    if (await deleteBtn.isVisible()) {
      await deleteBtn.click();
      await page.waitForTimeout(1000);
    }
  });
});
