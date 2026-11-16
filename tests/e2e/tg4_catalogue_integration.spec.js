import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg4_catalogue'
);

test.describe('TG4: Catalogue & Detail Anatomical UI Integration', () => {
  test('Catalogue cards & detail view animate with muscle/prop parity, view toggle, isolation, speed/scrub, dark theme & zero overflow', async ({
    page,
  }) => {
    test.setTimeout(90000);
    if (!fs.existsSync(ARTIFACT_DIR)) {
      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    }

    const consoleErrors = [];
    const ts = Date.now();
    const userEmail = `tg4_ui_${ts}@roomzero.io`;

    // 1. Register ephemeral user
    await page.goto('http://localhost:5174/register');
    await page.waitForSelector('input[type="text"]');
    await page.locator('input[type="text"]').first().fill(`TG4 User ${ts}`);
    await page.locator('input[type="email"]').fill(userEmail);
    await page.locator('input[type="password"]').fill('Password123!');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL('http://localhost:5174/', { timeout: 25000 });

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    // Enable dark theme cleanly via html class if not default
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('http://localhost:5174/bodyweight/catalogue');
    await page.waitForSelector('[data-testid="catalogue-search-input"]', { timeout: 25000 });
    await page.evaluate(() => document.documentElement.classList.add('dark'));

    // Check desktop 1440px horizontal overflow
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(desktopOverflow, '1440px desktop catalogue should have zero horizontal overflow').toBe(false);

    // Filter cleanly to check slice cards across batches
    const searchInput = page.locator('[data-testid="catalogue-search-input"]');

    // Verify wall_pushup card parity (Wall + Floor, Pecs + Triceps + Anterior Deltoid + Stabilizers)
    await searchInput.fill('Wall Push-Up');
    const wallCard = page.locator('[data-testid="catalogue-card-wall_pushup"]');
    await expect(wallCard).toBeVisible({ timeout: 10000 });
    await wallCard.scrollIntoViewIfNeeded();
    const wallStage = wallCard.locator('[data-exercise-id="wall_pushup"][data-animating]').first();
    await expect(wallStage).toHaveAttribute('data-animating', 'true', { timeout: 10000 });

    const wallCardParity = await wallCard.evaluate((card) => {
      const chips = [...card.querySelectorAll('[data-testid="card-muscles-wall_pushup"] [data-muscle-chip]')]
        .map((el) => `${el.getAttribute('data-muscle-role')}:${el.getAttribute('data-muscle-chip')}`)
        .sort();
      const svgMuscles = [...card.querySelectorAll('svg [data-muscle]')]
        .map((el) => `${el.getAttribute('data-muscle-role')}:${el.getAttribute('data-muscle')}`)
        .sort();
      const props = [...card.querySelectorAll('[data-testid="card-props-wall_pushup"] [data-prop-chip]')]
        .map((el) => el.getAttribute('data-prop-chip'))
        .sort();
      return { chips, svgMuscles, props };
    });
    expect(wallCardParity.chips).toEqual(wallCardParity.svgMuscles);
    expect(wallCardParity.props).toEqual(['floor', 'wall']);

    // Also check towel_door_row card props & muscles parity
    await searchInput.fill('Towel-in-Door');
    const towelCard = page.locator('[data-testid="catalogue-card-towel_door_row"]');
    await expect(towelCard).toBeVisible({ timeout: 10000 });
    const towelProps = await towelCard.evaluate((card) =>
      [...card.querySelectorAll('[data-testid="card-props-towel_door_row"] [data-prop-chip]')].map((el) =>
        el.getAttribute('data-prop-chip')
      ).sort()
    );
    expect(towelProps).toEqual(['doorframe', 'floor', 'towel']);

    // Clear search and capture Desktop 1440px Catalogue screenshot
    await searchInput.fill('');
    await page.waitForSelector('[data-testid="catalogue-card-bodyweight_squat"]', { timeout: 10000 });
    await page.waitForTimeout(300);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'tg4_catalogue_1440px.png'),
    });

    // Mobile 360px & 390px overflow + dark theme check
    for (const mobileW of [360, 390]) {
      await page.setViewportSize({ width: mobileW, height: 844 });
      await page.waitForTimeout(200);
      const mobOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(mobOverflow, `${mobileW}px catalogue must have zero horizontal overflow`).toBe(false);
    }
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'tg4_catalogue_390px.png'),
    });

    // Switch back to 1440px and open Detail view for wall_pushup
    await page.setViewportSize({ width: 1440, height: 900 });
    await searchInput.fill('Wall Push-Up');
    await page.locator('[data-testid="inspect-3d-wall_pushup"]').click();

    const detailView = page.locator('[data-testid="exercise-detail-view"]');
    await expect(detailView).toBeVisible({ timeout: 15000 });

    const detailStage = detailView.locator('[data-exercise-id="wall_pushup"][data-animating]').first();
    await expect(detailStage).toHaveAttribute('data-animating', 'true', { timeout: 10000 });
    await expect(detailView.locator('[data-testid="detail-muscle-legend"]')).toBeVisible();
    await expect(detailView.locator('[data-testid="detail-props-list"]')).toBeVisible();
    await expect(detailView.locator('[data-testid="detail-adaptive-tags"]')).toBeVisible();

    // Verify Detail muscle legend matches stage [data-muscle] 100%
    const detailMusclesParity = await detailView.evaluate((root) => {
      const legend = [...root.querySelectorAll('[data-testid="detail-muscle-legend"] [data-muscle-chip]')]
        .map((el) => `${el.getAttribute('data-muscle-role')}:${el.getAttribute('data-muscle-chip')}`)
        .sort();
      const stage = [...root.querySelectorAll('[data-exercise-id="wall_pushup"] svg [data-muscle]')]
        .map((el) => `${el.getAttribute('data-muscle-role')}:${el.getAttribute('data-muscle')}`)
        .sort();
      return { legend, stage };
    });
    expect(detailMusclesParity.legend).toEqual(detailMusclesParity.stage);

    // Interactive muscle isolation toggle
    await detailView.locator('[data-testid="detail-muscle-legend"] [data-muscle-chip="pectorals"]').click();
    const isolatedList = await detailStage.evaluate((st) =>
      [...st.querySelectorAll('svg [data-muscle]')].map((el) => el.getAttribute('data-muscle'))
    );
    expect(isolatedList).toEqual(['pectorals']);
    await detailView.locator('[data-testid="detail-reset-isolation-btn"]').click();

    // Side / Front view toggle
    await expect(detailStage).toHaveAttribute('data-view', 'side');
    await detailStage.getByTestId('stage-view-toggle-btn').click();
    await expect(detailStage).toHaveAttribute('data-view', 'front');
    await detailStage.getByTestId('stage-view-toggle-btn').click();
    await expect(detailStage).toHaveAttribute('data-view', 'side');

    // Speed, Start & Mid scrub controls
    await detailStage.getByRole('button', { name: '0.25x' }).click();
    await detailStage.getByRole('button', { name: 'Start' }).click();
    const cStart = Number(await detailStage.getAttribute('data-contraction'));
    await detailStage.getByRole('button', { name: 'Mid' }).click();
    const cMid = Number(await detailStage.getAttribute('data-contraction'));
    expect(cMid).toBeGreaterThan(cStart);
    await detailStage.getByRole('button', { name: '1x' }).click();
    await detailStage.getByTestId('stage-play-pause-btn').click();

    await page.waitForTimeout(250);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'tg4_detail_1440px.png'),
    });

    // Mobile 390px Detail view screenshot & zero overflow check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    const detailOverflow390 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(detailOverflow390, '390px detail view must have zero horizontal overflow').toBe(false);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'tg4_detail_390px.png'),
    });

    // Reduced motion check: paused on first frame until manual Play
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(200);
    await expect(detailStage).toHaveAttribute('data-reduced-motion', 'true');
    await expect(detailStage).toHaveAttribute('data-animating', 'false');
    await detailStage.getByTestId('reduced-motion-play-btn').click();
    await expect(detailStage).toHaveAttribute('data-animating', 'true');

    expect(consoleErrors).toEqual([]);
  });
});
