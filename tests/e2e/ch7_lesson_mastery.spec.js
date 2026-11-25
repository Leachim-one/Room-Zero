import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('CH-7: Lesson Mastery & Curriculum Integration Verification', () => {
  test('Resolves D14: Mastered criteria clarity, two-stage gate, and leak-to-curriculum recommendations', async ({
    page,
    request,
  }) => {
    test.setTimeout(90000);

    const timestamp = Date.now();
    const testUser = {
      name: `CH7 Trainee ${timestamp}`,
      email: `ch7_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/ch7_verification');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/ch7'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      await page.screenshot({ path: p1, fullPage: true });
      fs.copyFileSync(p1, p2);
      console.log(`[CH-7 Verification] Saved ${name}`);
    };

    // 1. Register & Authenticate
    await page.setViewportSize({ width: 1920, height: 1080 });
    console.log('[CH-7 Verification] Registering user:', testUser.email);
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // 2. Navigate to Chess Lab Learn tab
    await page.goto('/chess');
    await page.waitForSelector('.chess-lab', { timeout: 15000 });
    await page.locator('button:has-text("Learn")').click();
    await page.waitForSelector('[data-testid="curriculum-mastered-counter"]', { timeout: 15000 });

    // 3. Verify Initial Mastered State & Explanatory Banner
    const counterText = await page.locator('[data-testid="curriculum-mastered-counter"]').innerText();
    console.log(`[CH-7 Verification] Initial Counter: "${counterText}"`);
    expect(counterText).toContain('0 / 42 Mastered');

    const criteriaBanner = page.locator('[data-testid="mastery-criteria-banner"]');
    await expect(criteriaBanner).toBeVisible();
    const criteriaText = await criteriaBanner.innerText();
    console.log(`[CH-7 Verification] Mastery Criteria Banner: "${criteriaText}"`);
    expect(criteriaText.toLowerCase()).toContain('interactive board challenge');
    expect(criteriaText.toLowerCase()).toContain('knowledge check');

    // 4. Verify Initial Recommendations (Foundational)
    const recSection = page.locator('[data-testid="recommended-lessons-section"]');
    await expect(recSection).toBeVisible();

    const initialBadge = page.locator('[data-testid="lesson-unstarted-badge"]');
    await expect(initialBadge).toBeVisible();
    await saveScreenshot('01_learn_tab_initial_mastery_criteria_and_recommendations.png');

    // 5. Execute Stage 1: Solve Interactive Board Challenge
    console.log('[CH-7 Verification] Executing interactive board challenge...');
    const solved = await page.evaluate(() => window.__lessonTest.solveBoard());
    expect(solved).toBe(true);
    await page.waitForTimeout(600);

    // Verify status is Partial: Board Solved • Quiz Pending
    const partialBadge = page.locator('[data-testid="lesson-partial-badge"]');
    await expect(partialBadge).toBeVisible();
    const partialText = await partialBadge.innerText();
    console.log(`[CH-7 Verification] Status after board solve: "${partialText}"`);
    expect(partialText).toContain('Board Solved • Quiz Pending');

    // Counter must STILL be 0 / 42 Mastered because quiz is not passed!
    await expect(page.locator('[data-testid="curriculum-mastered-counter"]')).toContainText('0 / 42 Mastered');
    await saveScreenshot('02_learn_board_solved_quiz_pending.png');

    // 6. Execute Stage 2: Pass Knowledge Check Quiz
    console.log('[CH-7 Verification] Answering quiz correctly (Option B: h1)...');
    await page.locator('button:has-text("h1")').click();
    await page.waitForTimeout(800);

    // Verify status updates to ★ Mastered!
    const masteredBadge = page.locator('[data-testid="lesson-mastered-badge"]');
    await expect(masteredBadge).toBeVisible();
    const masteredText = await masteredBadge.innerText();
    console.log(`[CH-7 Verification] Status after quiz pass: "${masteredText}"`);
    expect(masteredText).toContain('Mastered');

    // Counter must now be 1 / 42 Mastered!
    await expect(page.locator('[data-testid="curriculum-mastered-counter"]')).toContainText('1 / 42 Mastered');
    await saveScreenshot('03_learn_lesson_mastered_with_quiz.png');

    // 7. Test Integration with Player Leaks
    console.log('[CH-7 Verification] Playing game and running Stockfish analysis to detect game leaks...');
    // Switch to Play tab, play match, and run review
    await page.locator('.chess-tab-btn:has-text("Play")').click();
    await page.waitForTimeout(500);
    await page.locator('button:has-text("Start Crucible Match")').click();
    await page.waitForSelector('.chess-board-wrap', { timeout: 10000 });
    await page.evaluate(() => window.__chessTest.loadScholarsMate());
    await page.evaluate(() => window.__chessTest.dropPiece('h5', 'f7'));
    await page.waitForSelector('button:has-text("Review")', { timeout: 10000 });
    await page.locator('button:has-text("Review")').click();
    await page.waitForSelector('.chess-review-modal', { timeout: 75000 });
    await page.locator('button:has-text("Close Review")').click();
    await page.waitForTimeout(500);

    // 8. Open "Your Leaks" Tab
    console.log('[CH-7 Verification] Navigating to Your Leaks tab...');
    await page.locator('.chess-tab-btn:has-text("Your Leaks")').click();
    await page.waitForSelector('.space-y-6', { timeout: 10000 });
    await page.waitForTimeout(500);

    // Assert leak card has study recommended button
    const studyBtn = page.locator('button:has-text("Study:")').first();
    await expect(studyBtn).toBeVisible();
    const studyBtnText = await studyBtn.innerText();
    console.log(`[CH-7 Verification] Found Leak Study Button: "${studyBtnText}"`);
    await saveScreenshot('04_leaks_tab_with_study_recommended_button.png');

    // 9. Click "Study:" to jump straight into Learn mode with that lesson loaded!
    console.log('[CH-7 Verification] Clicking Study Recommended Lesson...');
    await studyBtn.click();
    await page.waitForSelector('[data-testid="curriculum-mastered-counter"]', { timeout: 10000 });
    await page.waitForTimeout(800);

    // Verify we transitioned to Learn tab
    const activeLessonTitle = await page.locator('h2.text-xl').innerText();
    console.log(`[CH-7 Verification] Successfully transitioned to Learn tab! Loaded Lesson: "${activeLessonTitle}"`);
    expect(activeLessonTitle.length).toBeGreaterThan(3);

    // Verify the recommendation banner lists targeted recommendations
    const recText = await page.locator('[data-testid="recommended-lessons-section"]').innerText();
    console.log(`[CH-7 Verification] Recommendations Section: "${recText}"`);
    expect(recText.toLowerCase()).toContain('recommended for you');
    expect(recText).toContain('Targeting Game Leak');

    await saveScreenshot('05_learn_targeted_recommendation_loaded.png');
    console.log('[CH-7 Verification] All Phase CH-7 verifications successfully passed!');
  });
});
