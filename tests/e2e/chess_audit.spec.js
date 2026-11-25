import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('CH-0: Live Chess Lab Comprehensive Audit', () => {
  test('Execute complete live app actions and tab verification', async ({ page }) => {
    test.setTimeout(90000);
    console.log('[Audit] Starting live test...');

    const timestamp = Date.now();
    const testUser = {
      name: `Chess Audit ${timestamp}`,
      email: `chess_audit_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const localOutDir = path.resolve('tests/screenshots/chess_audit');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/chess_audit'
    );
    if (!fs.existsSync(localOutDir)) fs.mkdirSync(localOutDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(localOutDir, name);
      const p2 = path.join(artifactOutDir, name);
      await page.screenshot({ path: p1, fullPage: true });
      fs.copyFileSync(p1, p2);
      console.log(`[Audit] Captured & saved ${name}`);
    };

    // 1. Register User
    console.log('[Audit] Navigating to /register...');
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');

    console.log('[Audit] Waiting for navigation...');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });
    console.log('[Audit] Authenticated! URL:', page.url());

    // 2. Navigate to /chess
    console.log('[Audit] Navigating to /chess...');
    await page.goto('/chess');
    await page.waitForSelector('.chess-lab', { timeout: 15000 });
    await page.waitForTimeout(1000);

    // Screenshot 1: Play Tab (Setup screen with Dev Sandbox & Strength Slider)
    await saveScreenshot('01_play_setup_idle.png');

    // Screenshot 2: Puzzles Tab
    console.log('[Audit] Clicking Puzzles tab...');
    await page.locator('button.chess-tab-btn', { hasText: 'Puzzles' }).click();
    await page.waitForSelector('.chess-puzzle-trainer, [data-testid="puzzle-board"]', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await saveScreenshot('02_puzzles_tab.png');

    // Screenshot 3: Learn Tab
    console.log('[Audit] Clicking Learn tab...');
    await page.locator('button.chess-tab-btn', { hasText: 'Learn' }).click();
    await page.waitForTimeout(1500);
    await saveScreenshot('03_learn_tab.png');

    // Screenshot 4: My Style Tab
    console.log('[Audit] Clicking My Style tab...');
    await page.locator('button.chess-tab-btn', { hasText: 'My Style' }).click();
    await page.waitForTimeout(2000);
    await saveScreenshot('04_my_style_tab.png');

    // Screenshot 5: History Tab
    console.log('[Audit] Clicking History tab...');
    await page.locator('button.chess-tab-btn', { hasText: 'History' }).click();
    await page.waitForTimeout(1000);
    await saveScreenshot('05_history_tab.png');

    // Screenshot 6: Your Leaks Tab
    console.log('[Audit] Clicking Your Leaks tab...');
    await page.locator('button.chess-tab-btn', { hasText: 'Your Leaks' }).click();
    await page.waitForTimeout(1000);
    await saveScreenshot('06_your_leaks_tab.png');

    // Screenshot 7: Profile Tab
    console.log('[Audit] Clicking Profile tab...');
    await page.locator('button.chess-tab-btn', { hasText: 'Profile' }).click();
    await page.waitForTimeout(1000);
    await saveScreenshot('07_profile_tab.png');

    // Screenshot 8: Dashboard
    console.log('[Audit] Navigating to /dashboard...');
    await page.goto('/dashboard');
    await page.waitForTimeout(1000);
    await saveScreenshot('08_dashboard_page.png');

    // Screenshot 9: Stats
    console.log('[Audit] Navigating to /stats...');
    await page.goto('/stats');
    await page.waitForTimeout(1000);
    await saveScreenshot('09_stats_page.png');

    console.log(`[Audit] SUCCESS! Complete suite captured for ${testUser.email}`);
  });
});
