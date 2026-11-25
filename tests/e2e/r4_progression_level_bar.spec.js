import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const SCREENSHOT_DIR = path.resolve('tests/screenshots/r4');
const ARTIFACT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/r4'
);

if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
if (!fs.existsSync(ARTIFACT_DIR)) fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

const saveShot = async (locatorOrPage, filename) => {
  const localPath = path.join(SCREENSHOT_DIR, filename);
  await locatorOrPage.screenshot({ path: localPath });
  fs.copyFileSync(localPath, path.join(ARTIFACT_DIR, filename));
};

async function registerFreshUser(page, prefix) {
  const ts = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const email = `${prefix.toLowerCase()}_${ts}@roomzero.io`;
  const password = 'Password123!';

  await page.goto('/login');
  await page.waitForSelector('input[type="email"]');
  // Navigate to register via UI link so React router & session context are warm
  await page.click('a[href="/register"]');
  await page.waitForSelector('input[type="text"]');
  await page.fill('input[type="text"]', `${prefix} User`);
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');

  // Wait for redirect to dashboard or home
  await page.waitForFunction(() => window.location.pathname === '/' || window.location.pathname === '/dashboard', { timeout: 30000 });
}

test.use({ channel: 'chrome' });

test.describe('Phase R4 - Unified DAG Progression Engine & Level Bar E2E', () => {
  test('fresh account displays honest Level 1 / 860 Rating baseline, opens Skill Tree modal, and reflects DAG status', async ({ page }) => {
    await registerFreshUser(page, 'R4_Athlete');

    // Navigate to Body Forge
    await page.goto('/bodyweight');
    await page.waitForFunction(() => !document.body.innerText.includes('Verifying Clearance...'), { timeout: 30000 });
    await page.waitForSelector('#bodyforge-level-bar', { timeout: 30000 });

    // 1. Verify honest Level 1 baseline (NEVER fake Level 3 / 1240 Rating)
    const levelBar = page.locator('#bodyforge-level-bar');
    await expect(levelBar).toBeVisible();
    await expect(levelBar).toContainText('Level 1');
    await expect(levelBar).toContainText('Novice Initiate');
    await expect(levelBar).toContainText('860');
    await expect(levelBar).toContainText('0 Total XP');

    await saveShot(levelBar, 'r4_level_bar_honest_baseline.png');

    // 2. Open Skill Tree Sub-Page (/bodyweight/skills) by clicking Level Bar
    await levelBar.click();
    await expect(page).toHaveURL(/.*\/bodyweight\/skills/);
    const skillTreePage = page.locator('#skill-tree-page');
    await expect(skillTreePage).toBeVisible();

    // Verify 7 Ladders tab rendered
    await expect(skillTreePage).toContainText('7 Pattern Ladders');
    await expect(skillTreePage).toContainText('Horizontal Push');
    await expect(skillTreePage).toContainText('Wall Push-Up');
    await expect(skillTreePage).toContainText('Anterior Core & Compression');
    await expect(skillTreePage).toContainText('Plank Hold');

    await saveShot(skillTreePage, 'r4_skill_tree_ladders_tab.png');

    // 3. Verify Placement Check tab
    const placementTabBtn = page.locator('button', { hasText: 'Placement Check' });
    if (await placementTabBtn.isVisible()) {
      await placementTabBtn.click();
      await page.waitForTimeout(500);
      await saveShot(skillTreePage, 'r4_placement_calibration_form.png');

      const pushInput = page.locator('input[name="pushupsMax"]');
      if (await pushInput.isVisible()) {
        await pushInput.fill('18');
        await page.fill('input[name="squatsMax"]', '22');
        await page.fill('input[name="plankSec"]', '50');
        await page.click('button[type="submit"]:has-text("Calibrate Placement")');
        await page.waitForTimeout(1000);
      }
    }

    // Navigate back to Body Forge
    const backBtn = page.locator('[data-testid="skill-tree-back-btn"]').first();
    await backBtn.click();
    await expect(skillTreePage).not.toBeVisible();

    // 4. Verify Catalogue DAG badges
    const catalogueTab = page.locator('button[data-testid="tab-catalogue"], button:has-text("Catalogue")').first();
    if (await catalogueTab.isVisible()) {
      await catalogueTab.click();
    }
    await page.waitForSelector('#catalogue-grid-container', { timeout: 15000 });

    // Filter to Chest to bring wall_pushup and one_arm_pushup onto the page cleanly
    await page.click('button[data-testid="catalogue-filter-chest"], button:has-text("chest")');
    await page.waitForTimeout(500);

    const wallPushupBadge = page.locator('#catalogue-dag-badge-wall_pushup, [data-testid="catalogue-dag-badge-wall_pushup"]').first();
    await expect(wallPushupBadge).toBeVisible();
    await expect(wallPushupBadge).toContainText('Active Rung');

    const oneArmPushupBadge = page.locator('#catalogue-dag-badge-one_arm_pushup, [data-testid="catalogue-dag-badge-one_arm_pushup"]').first();
    await expect(oneArmPushupBadge).toBeVisible();
    await expect(oneArmPushupBadge).toContainText('Locked');

    await saveShot(page, 'r4_catalogue_dag_badges.png');
  });
});
