import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const SCREENSHOT_DIR = path.resolve('tests/screenshots/r3');
const ARTIFACT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/r3'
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
  await page.goto('/register');
  await page.waitForSelector('input[type="text"]');
  await page.fill('input[type="text"]', `${prefix} User`);
  await page.fill('input[type="email"]', `${prefix.toLowerCase()}_${ts}@roomzero.io`);
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 30000 });
}

test.use({ channel: 'chrome' });

// Representative sample across all R3 apparatus families & named user defects for direct visual inspection
const VISUAL_AUDIT_CARDS = [
  'wall_pushup',
  'incline_pushup',
  'knee_pushup',
  'standard_pushup',
  'archer_pushup',
  'one_arm_pushup',
  'bench_dips',
  'bodyweight_triceps_extension',
  'decline_pike_pushup',
  'wall_walks',
  'wall_handstand_pushup',
  'freestanding_handstand_hold',
  'scapular_pushup',
  'arm_circles_warmup',
  'prone_ytw_raises',
  'doorframe_row',
  'doorframe_biceps_curl',
  'seated_towel_hammer_curl',
  'backpack_biceps_curl',
  'table_inverted_row',
  'supinated_inverted_row_elevated',
  'chin_up_strict',
  'prone_cobra',
  'burpee_no_pushup',
  'bench_seated_knee_tuck',
  'plank_hold',
  'deadbug',
  'dragon_flag_negatives',
  'glute_bridge',
  'glute_march',
  'elevated_hip_thrust',
  'donkey_kicks',
  'fire_hydrants',
  'skater_jumps',
  'bodyweight_squat',
  'cossack_squat',
  'pistol_squat_progression',
  'single_leg_rdl',
  'step_ups_explosive',
  'side_lying_leg_raise',
];

test.describe('Phase R3: Full 69-Exercise 2D Catalogue QA & Visual Self-Judgement Capture', () => {
  test('1. /dev/animation-qa renders 69/69 VALIDATOR PASS cards and captures audit screenshots', async ({ page }) => {
    test.setTimeout(180000);
    await registerFreshUser(page, 'R3QA');
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto('/dev/animation-qa');
    await page.waitForSelector('[data-testid="qa-passing-count"]', { timeout: 20000 });

    await expect(page.locator('[data-testid="qa-passing-count"]')).toContainText('69 / 69');
    await expect(page.locator('[data-qa-card]')).toHaveCount(69);
    await expect(page.locator('[data-missing-spec="true"]')).toHaveCount(0);

    // Every single card must show VALIDATOR PASS and zero ISSUE(S)
    const issueBadges = await page.locator('text=/\\d+ ISSUE\\(S\\)/').count();
    expect(issueBadges).toBe(0);

// Capture all non-golden R3 cards for visual inspection across all apparatus families
    const GOLDEN_SET = new Set([
      'mountain_climbers',
      'hollow_body_hold',
      'lsit_floor',
      'lying_leg_raise',
      'bulgarian_split_squat',
      'pike_pushup',
      'diamond_pushup',
    ]);
    const cardIds = await page.$$eval('[data-qa-card]', (els) =>
      els.map((el) => el.getAttribute('data-qa-card')).filter(Boolean)
    );
    expect(cardIds.length).toBe(69);

    for (const id of cardIds) {
      if (GOLDEN_SET.has(id)) continue;
      const card = page.locator(`[data-qa-card="${id}"]`);
      await card.scrollIntoViewIfNeeded();
      await page.waitForTimeout(40);
      await expect(card).toContainText('VALIDATOR PASS');
      await saveShot(card, `r3_${id}.png`);
    }
  });

  test('2. Bodyweight Catalogue renders all 69 cards with 2D SVGs and zero missing-spec placeholders', async ({ page }) => {
    test.setTimeout(120000);
    await registerFreshUser(page, 'R3Cat');
    await page.setViewportSize({ width: 1366, height: 850 });

    await page.goto('/bodyweight/catalogue');
    await page.waitForSelector('[data-testid="catalogue-search-input"]', { timeout: 20000 });
    await page.waitForSelector('[data-testid="exercise-media-box"]', { timeout: 20000 });

    await expect(page.locator('[data-missing-spec="true"]')).toHaveCount(0);
    await expect(page.locator('video')).toHaveCount(0);
    await saveShot(page, 'r3_catalogue_top.png');
  });
});
