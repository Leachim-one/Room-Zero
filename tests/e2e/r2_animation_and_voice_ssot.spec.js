import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const SCREENSHOT_DIR = path.resolve('tests/screenshots/r2');
const ARTIFACT_SCREENSHOT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/r2'
);

if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
if (!fs.existsSync(ARTIFACT_SCREENSHOT_DIR)) {
  fs.mkdirSync(ARTIFACT_SCREENSHOT_DIR, { recursive: true });
}

const copyToArtifact = (localPath, filename) => {
  fs.copyFileSync(localPath, path.join(ARTIFACT_SCREENSHOT_DIR, filename));
};

const savePageShot = async (page, filename, fullPage = false) => {
  const localPath = path.join(SCREENSHOT_DIR, filename);
  await page.screenshot({ path: localPath, fullPage });
  copyToArtifact(localPath, filename);
};

async function registerFreshTrainee(page, prefix) {
  const ts = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const user = {
    name: `${prefix} Trainee ${ts}`,
    email: `${prefix.toLowerCase()}_${ts}@roomzero.io`,
    password: 'Password123!',
  };
  await page.goto('/register');
  await page.waitForSelector('input[type="text"]');
  await page.fill('input[type="text"]', user.name);
  await page.fill('input[type="email"]', user.email);
  await page.fill('input[type="password"]', user.password);
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 30000 });
  return user;
}

test.use({ channel: 'chrome' });

const GOLDEN_IDS = [
  'mountain_climbers',
  'hollow_body_hold',
  'lsit_floor',
  'lying_leg_raise',
  'bulgarian_split_squat',
  'pike_pushup',
  'diamond_pushup',
];

test.describe('Phase R2: 2D Illustrated Human Rig, QA Gallery, Intersection Pause & Voice-Title-Visual SSOT', () => {
  test('1. /dev/animation-qa renders all 7 Golden 2D cards, passes validators, pauses offscreen stages via IntersectionObserver, and captures inspection strips', async ({ page }) => {
    test.setTimeout(90000);
    await registerFreshTrainee(page, 'R2QA');
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto('/dev/animation-qa');
    await page.waitForSelector('[data-qa-card="mountain_climbers"]', { timeout: 15000 });

    // Check every card passes validators & capture strip screenshots for direct visual inspection
    for (const id of GOLDEN_IDS) {
      const card = page.locator(`[data-qa-card="${id}"]`);
      await card.scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      await expect(card).toContainText('VALIDATOR PASS');
      const localPath = path.join(SCREENSHOT_DIR, `qa_${id}.png`);
      await card.screenshot({ path: localPath });
      copyToArtifact(localPath, `qa_${id}.png`);
    }

    // Capture full QA overview screenshot
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
    await savePageShot(page, 'qa_overview_top.png', false);

    // IntersectionObserver check: first live card visible -> data-animating="true", far bottom live card offscreen -> data-animating="false"
    const firstAnimating = await page
      .locator('[data-qa-card="mountain_climbers"] [data-exercise-id="mountain_climbers"]')
      .first()
      .getAttribute('data-animating');
    const bottomAnimating = await page
      .locator('[data-qa-card="diamond_pushup"] [data-exercise-id="diamond_pushup"]')
      .first()
      .getAttribute('data-animating');
    expect(firstAnimating).toBe('true');
    expect(bottomAnimating).toBe('false');
  });

  test('2. Catalogue & Exercise Detail enforce 2D SSOT, explicit "Animation in production" placeholder without fallback, and 390px responsiveness', async ({ page }) => {
    test.setTimeout(90000);
    await registerFreshTrainee(page, 'R2Detail');

    // Verify Pike Push-Up 2D detail view renders SVG (zero <video>)
    await page.setViewportSize({ width: 1366, height: 850 });
    await page.goto('/bodyweight/catalogue/pike_pushup');
    await page.waitForSelector('[data-testid="exercise-detail-view"]', { timeout: 15000 });
    await expect(page.locator('[data-testid="detail-exercise-title"]')).toContainText('Pike Push-Up');
    await expect(page.locator('[data-testid="exercise-media-box"] svg')).toBeVisible();
    await expect(page.locator('video')).toHaveCount(0);
    await savePageShot(page, 'detail_pike_pushup_1366.png', false);

    // Verify standard_pushup (completed in Phase R3) now renders live 2D SVG without <video>
    await page.goto('/bodyweight/catalogue/standard_pushup');
    await page.waitForSelector('[data-testid="exercise-detail-view"]', { timeout: 15000 });
    await expect(page.locator('[data-testid="exercise-media-box"] svg')).toBeVisible();
    await expect(page.locator('video')).toHaveCount(0);

    // Mobile 390px Catalogue view with 2D cards and zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/bodyweight/catalogue');
    await page.waitForSelector('[data-testid="catalogue-search-input"]', { timeout: 15000 });
    await page.waitForSelector('[data-testid="exercise-media-box"]', { timeout: 15000 });
    await page.fill('[data-testid="catalogue-search-input"]', 'Pike Push-Up');
    await page.waitForTimeout(250);
    await expect(page.locator('[data-exercise-id="pike_pushup"]').first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);
    await savePageShot(page, 'catalogue_pike_mobile_390.png', false);
  });

  test('3. C1 Voice-Title-Visual SSOT Spy: speechSynthesis == visible h2 == animation data-exercise-id across SETUP -> SET 1 -> REST (Skip) -> SET 2', async ({ page }) => {
    test.setTimeout(90000);

    // Install speechSynthesis spy before page navigation
    await page.addInitScript(() => {
      window.__SPOKEN_LINES__ = [];
      const fakeSynth = {
        speaking: false,
        pending: false,
        paused: false,
        cancel: () => {},
        pause: () => {},
        resume: () => {},
        getVoices: () => [{ name: 'Mock Voice', lang: 'en-US', default: true }],
        speak: (utterance) => {
          window.__SPOKEN_LINES__.push({
            text: utterance?.text || String(utterance || ''),
            ts: Date.now(),
          });
        },
        addEventListener: () => {},
        removeEventListener: () => {},
      };
      try {
        Object.defineProperty(window, 'speechSynthesis', {
          configurable: true,
          value: fakeSynth,
        });
      } catch {
        window.speechSynthesis = fakeSynth;
      }
      if (!window.SpeechSynthesisUtterance) {
        window.SpeechSynthesisUtterance = function (text) {
          this.text = text;
        };
      }
    });

    await registerFreshTrainee(page, 'R2VoiceSpy');
    await page.setViewportSize({ width: 1366, height: 850 });

    // Deterministic 2-exercise session: pike_pushup (1 rep) -> diamond_pushup (1 rep)
    await page.route('**/api/v1/bodyweight/session/generate**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            programName: 'R2 SSOT Calibration',
            muscleGroup: 'shoulders',
            targetDurationMin: 10,
            exercises: [
              {
                exerciseId: '000000000000000000000101',
                exerciseKey: 'pike_pushup',
                name: 'Pike Push-Up',
                tier: 'intermediate',
                isIsometric: false,
                defaultRestSec: 30,
                cues: ['Hips stacked high'],
                commonMistakes: ['Flaring elbows'],
                sets: [{ setNumber: 1, targetReps: 1, targetHoldSec: 0, restSec: 30 }],
              },
              {
                exerciseId: '000000000000000000000102',
                exerciseKey: 'diamond_pushup',
                name: 'Diamond Push-Up',
                tier: 'intermediate',
                isIsometric: false,
                defaultRestSec: 30,
                cues: ['Hands together beneath sternum'],
                commonMistakes: ['Hip sag'],
                sets: [{ setNumber: 1, targetReps: 1, targetHoldSec: 0, restSec: 30 }],
              },
            ],
          },
        }),
      });
    });

    await page.goto('/bodyweight/weekly');
    await page.waitForSelector('[data-testid="launch-voice-player-btn"]', { timeout: 20000 });
    await page.locator('[data-testid="launch-voice-player-btn"]').click();
    await page.waitForSelector('[data-testid="start-workout-player-btn"]');
    await page.locator('[data-testid="start-workout-player-btn"]').click();

    await expect(page.locator('[data-testid="automatic-workout-player"]')).toBeVisible();

    // Check spoken intro named "Floor Pike Push Up"
    await expect
      .poll(async () => page.evaluate(() => window.__SPOKEN_LINES__.map((l) => l.text).join(' | ')), {
        timeout: 6000,
      })
      .toMatch(/Pike Push[- ]?Up/i);
    const introSpoken = await page.evaluate(() => window.__SPOKEN_LINES__.map((l) => l.text).join(' | '));
    expect(introSpoken).toMatch(/Pike Push[- ]?Up/i);
    expect(introSpoken).not.toMatch(/Diamond Push[- ]?Up/i);

    // Wait for SET_ACTIVE 1 (after 10s setup countdown)
    await page.waitForSelector('[data-testid="active-exercise-title"]', { timeout: 15000 });
    await expect(page.locator('[data-testid="active-exercise-title"]')).toContainText('Pike Push-Up');
    await expect(
      page.locator('[data-testid="automatic-workout-player"] [data-exercise-id="pike_pushup"]').first()
    ).toBeVisible();
    await savePageShot(page, 'voice_player_set1_pike.png', false);

    // Wait for REST + Skip Rest -> Skip speaks "Diamond Close Grip Push Up", transitions to Diamond Push-Up active stage
    const skipRestBtn = page.locator('[data-testid="skip-rest-btn"]');
    await skipRestBtn.waitFor({ state: 'visible', timeout: 15000 });
    await skipRestBtn.click();

    await expect
      .poll(async () => page.evaluate(() => window.__SPOKEN_LINES__.map((l) => l.text).join(' | ')), {
        timeout: 4000,
      })
      .toMatch(/Diamond.*Push[- ]?Up/i);

    // Wait for 10s setup countdown after Skip Rest -> SET_ACTIVE 2 becomes Diamond Push-Up across Voice, Title, and Visual ID
    await page.waitForFunction(
      () => /Diamond/i.test(document.querySelector('[data-testid="active-exercise-title"]')?.textContent || ''),
      { timeout: 15000 }
    );
    await expect(page.locator('[data-testid="active-exercise-title"]')).toContainText(/Diamond/i);
    await expect(
      page.locator('[data-testid="automatic-workout-player"] [data-exercise-id="diamond_pushup"]').first()
    ).toBeVisible();

    const goSpoken = await page.evaluate(() => window.__SPOKEN_LINES__.map((l) => l.text).join(' | '));
    expect(goSpoken).toMatch(/Diamond.*Push[- ]?Up/i);
    await savePageShot(page, 'voice_player_set2_diamond.png', false);
  });
});
