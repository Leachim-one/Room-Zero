import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('CH-5: Tactical Diagnostics & Style Heuristics Verification', () => {
  test('Resolves D12 (Contradictory Style labels & 85% aggression) and D13 (Honest Coaching & False Positive Ray-Tracing)', async ({ page }) => {
    test.setTimeout(120000);

    const timestamp = Date.now();
    const testUser = {
      name: `CH5 Trainee ${timestamp}`,
      email: `ch5_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/ch5_verification');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/ch5'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      await page.screenshot({ path: p1, fullPage: true });
      fs.copyFileSync(p1, p2);
      console.log(`[CH-5 Verification] Saved ${name}`);
    };

    // 1. Register & Authenticate at 1920x1080 Desktop
    await page.setViewportSize({ width: 1920, height: 1080 });
    console.log('[CH-5 Verification] Registering user:', testUser.email);
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // 2. Navigate to /chess
    await page.goto('/chess');
    await page.waitForSelector('.chess-lab', { timeout: 15000 });
    await page.waitForTimeout(1000);

    // 3. Navigate to "My Style" tab
    console.log('[CH-5 Verification] Opening My Style tab...');
    await page.locator('button:has-text("My Style")').click();
    await page.waitForSelector('[data-testid="style-archetype-badge"]', { timeout: 15000 });
    await page.waitForTimeout(600);

    // 4. Verify D12: Coherent, validated metrics (no contradictory "Tactical Attacker" or "Serial Simplifier")
    const archetype = await page.locator('[data-testid="style-archetype-badge"]').innerText();
    const aggression = await page.locator('[data-testid="aggression-score"]').innerText();
    const tradingTendency = await page.locator('[data-testid="trading-tendency"]').innerText();
    const timeUse = await page.locator('[data-testid="time-use-rating"]').innerText();

    console.log(`[CH-5 Verification] Style Telemetry: Archetype="${archetype}", Aggression=${aggression}, Trading="${tradingTendency}", TimeUse="${timeUse}"`);

    // A brand new or beginner player MUST NOT be labeled a "Tactical Attacker" or "Serial Simplifier"
    expect(archetype).not.toContain('Tactical Attacker');
    expect(tradingTendency).not.toContain('Serial Simplifier');

    // Aggression must be calibrated (e.g. 50% neutral baseline, NOT 85% inflated)
    const aggressionNum = parseInt(aggression, 10);
    expect(aggressionNum).toBeLessThan(75);

    await saveScreenshot('01_style_profile_coherent_metrics.png');

    // 5. Verify D13 Part A: Coaching Honesty (No promises, no absolutes, no insults)
    const mentorComment = await page.locator('[data-testid="mentor-commentary"]').innerText();
    const drillComment = await page.locator('[data-testid="drill-commentary"]').innerText();

    console.log(`[CH-5 Verification] Mentor Commentary: "${mentorComment}"`);
    console.log(`[CH-5 Verification] Drill Commentary: "${drillComment}"`);

    // Must NOT make promises like "class-A strength"
    expect(mentorComment.toLowerCase()).not.toContain('class-a');
    expect(mentorComment.toLowerCase()).not.toContain('class a');

    // Must NOT contain absolutes like "forever" or "stay pinned to the 400 floor"
    expect(drillComment.toLowerCase()).not.toContain('forever');
    expect(drillComment.toLowerCase()).not.toContain('400 floor');
    expect(drillComment.toLowerCase()).not.toContain('pinned to');

    // Must cite factual numbers from trainee's own data (e.g. 0 games or rating)
    expect(mentorComment).toMatch(/\d+/);
    expect(drillComment).toMatch(/\d+/);

    await saveScreenshot('02_style_honest_commentary_cards.png');

    // 6. Verify D13 Part B: Tactical Leaks list display
    const leaksSection = page.locator('.space-y-6');
    await expect(leaksSection).toBeVisible();
    await saveScreenshot('03_tactical_leaks_geometric_breakdown.png');

    console.log('[CH-5 Verification] All CH-5 style and diagnostics assertions passed!');
  });
});
