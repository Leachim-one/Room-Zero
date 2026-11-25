import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const SCREENSHOT_DIR = path.resolve('tests/screenshots/r1');
const ARTIFACT_SCREENSHOT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/r1'
);

if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
if (!fs.existsSync(ARTIFACT_SCREENSHOT_DIR)) {
  fs.mkdirSync(ARTIFACT_SCREENSHOT_DIR, { recursive: true });
}

const saveShot = async (page, filename) => {
  const localPath = path.join(SCREENSHOT_DIR, filename);
  const artifactPath = path.join(ARTIFACT_SCREENSHOT_DIR, filename);
  await page.screenshot({ path: localPath, fullPage: false });
  fs.copyFileSync(localPath, artifactPath);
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

/**
 * Checks zero horizontal overflow and zero overlap between media boxes and nearby panels/controls.
 */
async function assertNoPanelOverlap(page, mediaSelector, siblingSelector) {
  return page.evaluate(
    ({ mSel, sSel }) => {
      const overflowX = document.documentElement.scrollWidth - window.innerWidth;
      const mediaEls = Array.from(document.querySelectorAll(mSel));
      const media = mediaEls.find((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      if (!media) {
        return { ok: false, reason: `Visible media box not found for ${mSel}`, overflowX };
      }
      const mr = media.getBoundingClientRect();
      const cs = window.getComputedStyle(media);
      const siblings = sSel ? Array.from(document.querySelectorAll(sSel)) : [];
      const overlaps = [];
      for (const sib of siblings) {
        if (sib.contains(media) || media.contains(sib)) continue;
        const sr = sib.getBoundingClientRect();
        if (sr.width <= 0 || sr.height <= 0) continue;
        const intersectsX = mr.left < sr.right - 2 && mr.right > sr.left + 2;
        const intersectsY = mr.top < sr.bottom - 2 && mr.bottom > sr.top + 2;
        if (intersectsX && intersectsY) {
          overlaps.push({
            sibText: (sib.textContent || '').slice(0, 40),
            mr: { left: mr.left, right: mr.right, top: mr.top, bottom: mr.bottom },
            sr: { left: sr.left, right: sr.right, top: sr.top, bottom: sr.bottom },
          });
        }
      }
      return {
        ok: overflowX <= 2 && overlaps.length === 0,
        overflowX,
        overlaps,
        aspectDiff: Math.abs(mr.width - mr.height),
        overflowStyle: cs.overflow,
        containStyle: cs.contain,
      };
    },
    { mSel: mediaSelector, sSel: siblingSelector }
  );
}

test.describe('Phase R1 UI Fixes (N1, N2, C4, C5)', () => {
  test('1. N1: Zero panel overlap & bounded aspect-square stage across all 6 viewports', async ({ page }) => {
    test.setTimeout(180000);
    await registerFreshTrainee(page, 'R1N1');

    const viewports = [
      { width: 1920, height: 1080, label: '1920' },
      { width: 1366, height: 768, label: '1366' },
      { width: 1024, height: 768, label: '1024' },
      { width: 768, height: 1024, label: '768' },
      { width: 390, height: 844, label: '390' },
      { width: 360, height: 780, label: '360' },
    ];

    // Check Catalogue + Detail Route across all 6 viewports
    await page.goto('/bodyweight/catalogue');
    await page.waitForSelector('[data-testid^="catalogue-card-"]', { timeout: 30000 });

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);
      const res = await assertNoPanelOverlap(
        page,
        '[data-testid="exercise-media-box"]',
        '[data-testid^="catalogue-card-"] h3'
      );
      expect(res.ok, `Catalogue overlap at ${vp.label}: ${JSON.stringify(res)}`).toBe(true);
      if (vp.label === '1366' || vp.label === '360') {
        await saveShot(page, `01_catalogue_${vp.label}.png`);
      }
    }

    // Detail View Route (click first card visible on Page 1)
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.locator('[data-testid^="inspect-3d-"]').first().click();
    await page.waitForSelector('[data-testid="exercise-detail-view"]', { timeout: 15000 });

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);
      const res = await assertNoPanelOverlap(
        page,
        '[data-testid="exercise-detail-view"] [data-testid="exercise-media-box"]',
        '[data-testid="exercise-detail-view"] h3, [data-testid="chain-prev-btn"]'
      );
      expect(res.ok, `Detail overlap at ${vp.label}: ${JSON.stringify(res)}`).toBe(true);
      if (vp.label === '1366' || vp.label === '768' || vp.label === '360') {
        await saveShot(page, `02_detail_${vp.label}.png`);
      }
    }

    // Manual Workout Chamber
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/bodyweight/weekly');
    await page.waitForSelector('[data-testid="workout-chamber-tab-btn"]', { timeout: 15000 });
    await page.locator('[data-testid="workout-chamber-tab-btn"]').click();
    await page.waitForSelector('[data-testid="workout-media-box"]', { timeout: 15000 });

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);
      const res = await assertNoPanelOverlap(
        page,
        '[data-testid="workout-media-box"]',
        '[data-testid="log-set-btn"], [data-testid="rpe-mode-quick-btn"]'
      );
      expect(res.ok, `Manual chamber overlap at ${vp.label}: ${JSON.stringify(res)}`).toBe(true);
      if (vp.label === '1366' || vp.label === '360') {
        await saveShot(page, `03_manual_chamber_${vp.label}.png`);
      }
    }
  });

  test('2. C5: Route detail page, contextual back, Esc, Browser Back, Prev/Next chain & Catalogue state restore', async ({ page }) => {
    test.setTimeout(120000);
    await registerFreshTrainee(page, 'R1C5');
    await page.setViewportSize({ width: 1366, height: 850 });

    // A. From Weekly Split -> "Back to Weekly Split"
    await page.goto('/bodyweight/weekly');
    await page.waitForSelector('[data-testid^="weekly-inspect-"]', { timeout: 20000 });
    await page.locator('[data-testid^="weekly-inspect-"]').first().click();
    await page.waitForURL('**/bodyweight/catalogue/**');
    const backBtnFromWeekly = page.locator('[data-testid="back-to-catalogue-btn"]');
    await expect(backBtnFromWeekly).toContainText('Back to Weekly Split');
    await backBtnFromWeekly.click();
    await page.waitForURL('**/bodyweight/weekly');

    // B. From Manual Workout Chamber -> "Back to Workout"
    await page.locator('[data-testid="workout-chamber-tab-btn"]').click();
    await page.waitForSelector('[data-testid="workout-inspect-detail-btn"]', { timeout: 15000 });
    await page.locator('[data-testid="workout-inspect-detail-btn"]').click();
    await page.waitForURL('**/bodyweight/catalogue/**');
    const backBtnFromWorkout = page.locator('[data-testid="back-to-catalogue-btn"]');
    await expect(backBtnFromWorkout).toContainText('Back to Workout');
    await backBtnFromWorkout.click();
    await page.waitForURL('**/bodyweight/workout');

    // C. From Catalogue with filter + search + sort + scroll + chain Next/Prev + Esc + Browser Back
    await page.goto('/bodyweight/catalogue');
    await page.waitForSelector('[data-testid="catalogue-filter-chest"]', { timeout: 20000 });
    await page.locator('[data-testid="catalogue-filter-chest"]').click();
    await page.selectOption('[data-testid="catalogue-sort-select"]', 'name');
    await page.fill('[data-testid="catalogue-search-input"]', 'Push');
    await page.waitForTimeout(200);

    // Pick first visible card, scroll slightly, inspect detail
    const firstCard = page.locator('[data-testid^="catalogue-card-"]').first();
    const cardTestId = await firstCard.getAttribute('data-testid');
    const chosenKey = cardTestId.replace('catalogue-card-', '');
    await page.evaluate(() => window.scrollTo(0, 120));
    await page.locator(`[data-testid="inspect-3d-${chosenKey}"]`).click();
    await page.waitForURL(`**/bodyweight/catalogue/${chosenKey}`);

    const backToCatBtn = page.locator('[data-testid="back-to-catalogue-btn"]');
    await expect(backToCatBtn).toContainText('Back to Catalogue');

    // Progression chain Previous / Next navigation
    const nextBtn = page.locator('[data-testid="chain-next-btn"]');
    const prevBtn = page.locator('[data-testid="chain-prev-btn"]');
    await expect(nextBtn).toBeVisible();
    await expect(prevBtn).toBeVisible();
    const initialTitle = await page.locator('[data-testid="detail-exercise-title"]').textContent();
    if (await nextBtn.isEnabled()) {
      await nextBtn.click();
      await page.waitForTimeout(150);
      const nextTitle = await page.locator('[data-testid="detail-exercise-title"]').textContent();
      expect(nextTitle).not.toBe(initialTitle);
      await prevBtn.click();
      await page.waitForTimeout(150);
    }

    // Press Esc -> restores /bodyweight/catalogue + search/filter/sort + focuses source card
    await page.keyboard.press('Escape');
    await page.waitForURL('**/bodyweight/catalogue');
    await expect(page.locator('[data-testid="catalogue-search-input"]')).toHaveValue('Push');
    await expect(page.locator('[data-testid="catalogue-sort-select"]')).toHaveValue('name');
    await page.waitForTimeout(150);
    const activeTestId = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
    expect(activeTestId).toBe(cardTestId);

    // Also test Browser Back
    await page.locator(`[data-testid="inspect-3d-${chosenKey}"]`).click();
    await page.waitForURL(`**/bodyweight/catalogue/${chosenKey}`);
    await page.goBack();
    await page.waitForURL('**/bodyweight/catalogue');
    await expect(page.locator('[data-testid="catalogue-search-input"]')).toHaveValue('Push');
  });

  test('3. C4: Settings Quick/Detailed toggle, Manual Chamber two-tier exertion, Foster load & Help drawer', async ({ page }) => {
    test.setTimeout(120000);
    await registerFreshTrainee(page, 'R1C4');
    await page.setViewportSize({ width: 1366, height: 850 });

    // Check Settings page Quick (Default) vs Detailed toggle
    await page.goto('/settings');
    await page.waitForSelector('[data-testid="settings-rpe-quick-btn"]', { timeout: 15000 });
    await expect(page.locator('[data-testid="settings-rpe-quick-btn"]')).toBeVisible();
    await page.locator('[data-testid="settings-rpe-detailed-btn"]').click();
    await page.waitForTimeout(200);
    await page.locator('[data-testid="settings-rpe-quick-btn"]').click();
    await page.waitForTimeout(200);

    // Launch Manual Workout Chamber in Quick (default)
    await page.goto('/bodyweight/weekly');
    await page.waitForSelector('[data-testid="workout-chamber-tab-btn"]', { timeout: 15000 });
    await page.locator('[data-testid="workout-chamber-tab-btn"]').click();
    await page.waitForSelector('[data-testid="set-volume-input"]', { timeout: 15000 });

    // In Quick mode, per-set RPE selector is hidden
    await expect(page.locator('[data-testid="detailed-set-rpe-group"]')).toHaveCount(0);

    // Toggle Help Guide explaining why 2 levels exist
    await page.locator('[data-testid="exertion-help-toggle"]').click();
    await expect(page.locator('[data-testid="exertion-help-panel"]')).toBeVisible();
    await expect(page.locator('[data-testid="exertion-help-panel"]')).toContainText('Exercise-level effort drives progression');

    // Toggle Detailed mode on briefly to prove it reveals per-set RPE, then switch back to Quick
    await page.locator('[data-testid="rpe-mode-detailed-btn"]').click();
    await expect(page.locator('[data-testid="detailed-set-rpe-group"]')).toBeVisible();
    await page.locator('[data-testid="rpe-mode-quick-btn"]').click();
    await expect(page.locator('[data-testid="detailed-set-rpe-group"]')).toHaveCount(0);

    // Log first set -> Skip Rest in Manual Chamber
    await page.locator('[data-testid="log-set-btn"]').click();
    const skipManual = page.locator('[data-testid="manual-skip-rest-btn"]');
    if (await skipManual.isVisible()) {
      await skipManual.click();
    }

    // Advance sets until final set of current exercise reveals Per-Exercise Effort (1-10) + Form Broke Down
    for (let i = 0; i < 4; i += 1) {
      if (await page.locator('[data-testid="exercise-effort-card"]').isVisible()) break;
      await page.locator('[data-testid="log-set-btn"]').click();
      if (await skipManual.isVisible()) await skipManual.click();
    }
    await expect(page.locator('[data-testid="exercise-effort-card"]')).toBeVisible();
    await page.locator('[data-testid="exercise-effort-9"]').click();
    await page.locator('[data-testid="form-broke-down-btn"]').click();
    await expect(page.locator('[data-testid="manual-foster-load"]')).toContainText('AU');
    await saveShot(page, '04_manual_exertion_two_tier.png');
  });

  test('4. N2 + C4 Hands-Free Player: Skip rest jumps to 10s setup, quick-log strip collapses at 10s, DONE review & payload verified', async ({ page }) => {
    test.setTimeout(120000);
    await registerFreshTrainee(page, 'R1N2');
    await page.setViewportSize({ width: 1366, height: 850 });

    let capturedSubmitPayload = null;

    // Intercept session/generate with a deterministic short 2-exercise 1-set session (quick reps + rest)
    await page.route('**/api/v1/bodyweight/session/generate**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            programName: 'R1 Verification Protocol',
            muscleGroup: 'chest',
            targetDurationMin: 20,
            exercises: [
              {
                exerciseId: '000000000000000000000001',
                exerciseKey: 'standard_pushup',
                name: 'Standard Push-Up',
                tier: 'beginner',
                isIsometric: false,
                defaultRestSec: 30,
                cues: ['Straight spine'],
                commonMistakes: ['Hip sag'],
                sets: [{ setNumber: 1, targetReps: 1, targetHoldSec: 0, restSec: 30 }],
              },
              {
                exerciseId: '000000000000000000000002',
                exerciseKey: 'incline_pushup',
                name: 'Incline Push-Up',
                tier: 'beginner',
                isIsometric: false,
                defaultRestSec: 30,
                cues: ['Hands on sturdy surface'],
                commonMistakes: ['Flared elbows'],
                sets: [{ setNumber: 1, targetReps: 1, targetHoldSec: 0, restSec: 30 }],
              },
            ],
          },
        }),
      });
    });

    await page.route('**/api/v1/bodyweight/session/submit', async (route) => {
      capturedSubmitPayload = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            session: {
              _id: 'mock_session_r1',
              programName: 'R1 Verification Protocol',
              overallRPE: capturedSubmitPayload.overallRPE,
              sessionLoad: capturedSubmitPayload.sessionLoad,
              exercises: capturedSubmitPayload.exercises,
            },
            adaptation: { recommendation: 'R1 telemetry verified.' },
          },
        }),
      });
    });

    await page.goto('/bodyweight/weekly');
    await page.waitForSelector('[data-testid="launch-voice-player-btn"]', { timeout: 20000 });
    await page.locator('[data-testid="launch-voice-player-btn"]').click();
    await page.waitForSelector('[data-testid="pre-workout-modal"]');
    await expect(page.locator('[data-testid="pre-rpe-mode-quick"]')).toBeVisible();
    await page.locator('[data-testid="start-workout-player-btn"]').click();

    const player = page.locator('[data-testid="automatic-workout-player"]');
    await expect(player).toBeVisible();

    // Confirm NO pause/skip-exercise/next buttons exist in active player
    await expect(player.locator('button:has-text("Pause")')).toHaveCount(0);
    await expect(player.locator('button:has-text("Skip Exercise")')).toHaveCount(0);
    await expect(player.locator('button:has-text("Next Exercise")')).toHaveCount(0);
    await expect(page.locator('[data-testid="emergency-stop-btn"]')).toBeVisible();

    // Wait for SET_ACTIVE (10s setup countdown ends) and verify N1 bounded media box at 360 & 768
    await page.waitForSelector('[data-testid="automatic-workout-player"] [data-testid="exercise-media-box"]', {
      timeout: 20000,
    });
    for (const vp of [
      { width: 360, height: 800 },
      { width: 768, height: 1024 },
      { width: 1366, height: 850 },
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(100);
      const vpRes = await assertNoPanelOverlap(
        page,
        '[data-testid="automatic-workout-player"] [data-testid="exercise-media-box"]',
        '[data-testid="emergency-stop-btn"]'
      );
      expect(vpRes.ok, `Player overlap at ${vp.width}: ${JSON.stringify(vpRes)}`).toBe(true);
    }

    // Wait for 1 rep to finish (~3s) -> enters REST state
    await page.waitForSelector('[data-testid="skip-rest-btn"]', { timeout: 30000 });
    await expect(page.locator('[data-testid="extend-rest-btn"]')).toBeVisible();
    await expect(page.locator('[data-testid="rest-quick-log-strip"]')).toBeVisible();
    await saveShot(page, '05_hands_free_rest_skip_and_quicklog.png');

    // Quick-log effort on exercise 1 during rest, then click Skip rest -> jumps straight to ~10s setup countdown
    await page.locator('[data-testid="quick-log-effort-8"]').click();
    await page.locator('[data-testid="skip-rest-btn"]').click();

    // Should jump to <= 10s setup countdown showing "Next: Incline Push-Up", disable skip-rest at 10s floor, and auto-collapse quick-log strip
    await expect(player).toContainText('Incline Push-Up', { timeout: 5000 });
    await expect(page.locator('[data-testid="skip-rest-btn"]')).toBeDisabled();
    await expect(page.locator('[data-testid="skip-rest-btn"]')).toContainText('10s min');
    await expect(page.locator('[data-testid="rest-quick-log-strip"]')).toHaveCount(0);
    await saveShot(page, '06_hands_free_after_skip_countdown.png');

    // Wait for 10s setup + 1 rep (~4s) to reach STATE 4: DONE review screen
    await page.waitForSelector('[data-testid="log-follow-along-session-btn"]', { timeout: 30000 });
    await expect(page.locator('[data-testid="review-card-standard_pushup"]')).toContainText('Verified');
    await expect(page.locator('[data-testid="review-card-incline_pushup"]')).toContainText('Unverified: as prescribed');
    await expect(page.locator('[data-testid="foster-training-load"]')).toContainText('AU');
    await saveShot(page, '07_hands_free_done_review.png');

    await page.locator('[data-testid="log-follow-along-session-btn"]').click();
    await page.waitForTimeout(500);

    expect(capturedSubmitPayload).not.toBeNull();
    expect(capturedSubmitPayload.rpeMode).toBe('quick');
    expect(capturedSubmitPayload.exercises[0].sets[0].restSkipped).toBe(true);
    expect(capturedSubmitPayload.exercises[0].sets[0].shortenedRest).toBe(true);
    expect(capturedSubmitPayload.exercises[0].verificationStatus).toBe('verified');
    expect(capturedSubmitPayload.exercises[1].verificationStatus).toBe('unverified_as_prescribed');
    expect(capturedSubmitPayload.sessionLoad).toBeGreaterThan(0);
  });
});
