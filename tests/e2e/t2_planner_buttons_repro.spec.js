import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('T2: Weekly Calisthenic Program Planner Button Arrangement - Before Repro', () => {
  test('Capture before state at all required viewports in dark and light themes', async ({
    page,
  }) => {
    test.setTimeout(120000);

    const timestamp = Date.now();
    const testUser = {
      name: `T2 Repro ${timestamp}`,
      email: `t2_repro_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/t2_reproduction');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/t2'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      // Capture the planner card locator or viewport
      const plannerHeader = page.locator('h2:has-text("Weekly Calisthenic Program Planner")');
      const plannerCard = plannerHeader.locator('xpath=ancestor::div[contains(@class, "rounded-3xl")][1]');
      
      if (await plannerCard.count() > 0) {
        await plannerCard.first().screenshot({ path: p1 });
      } else {
        await page.screenshot({ path: p1, fullPage: false });
      }
      fs.copyFileSync(p1, p2);
      console.log(`[T2 Repro] Saved ${name}`);
    };

    // 1. Register & navigate to Body Forge
    console.log('[T2 Repro] Registering trainee user...');
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // Navigate to /bodyweight
    console.log('[T2 Repro] Navigating to /bodyweight...');
    await page.goto('/bodyweight');
    await page.waitForSelector('h2:has-text("Weekly Calisthenic Program Planner")', {
      timeout: 30000,
    });

    const viewports = [
      { width: 1920, height: 1080, name: '1920' },
      { width: 1366, height: 768, name: '1366' },
      { width: 1024, height: 768, name: '1024' },
      { width: 768, height: 1024, name: '768' },
      { width: 390, height: 844, name: '390' },
      { width: 360, height: 780, name: '360' },
    ];

    // Ensure dark mode first
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    });
    await page.waitForTimeout(400);

    // Capture Dark Mode at all widths
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(400);
      await saveScreenshot(`before_dark_${vp.name}px.png`);
    }

    // Switch to Light mode
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    });
    await page.waitForTimeout(400);

    // Capture Light Mode at all widths
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(400);
      await saveScreenshot(`before_light_${vp.name}px.png`);
    }

    console.log('[T2 Repro] All before screenshots captured successfully.');
  });
});
