import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg1_slice'
);

const SLICE_EXERCISES = [
  {
    id: 'bodyweight_squat',
    primary: ['quadriceps', 'glutes'],
    secondary: ['hamstrings', 'adductors', 'erector_spinae', 'rectus_abdominis', 'calves'],
  },
  {
    id: 'wall_pushup',
    primary: ['pectorals', 'triceps', 'anterior_deltoid'],
    secondary: ['rectus_abdominis', 'rhomboids_mid_back', 'calves'],
  },
  {
    id: 'towel_door_row',
    primary: ['lats', 'rhomboids_mid_back', 'biceps'],
    secondary: ['posterior_deltoid', 'forearms', 'erector_spinae', 'rectus_abdominis'],
  },
];

async function measureRafFps(page, durationMs = 1200) {
  return page.evaluate((ms) => {
    return new Promise((resolve) => {
      let frames = 0;
      const start = performance.now();
      function step(now) {
        frames += 1;
        if (now - start >= ms) {
          const elapsedSec = (now - start) / 1000;
          resolve(Number((frames / elapsedSec).toFixed(1)));
        } else {
          requestAnimationFrame(step);
        }
      }
      requestAnimationFrame(step);
    });
  }, durationMs);
}

test.describe('TG1: Anatomical 2D Rig Vertical Slice Contact Sheets, Controls, Recording & FPS', () => {
  test('Generates 10-frame + Start/Mid/End contact sheets, records motion video, and passes 4x CPU throttle >=55 fps', async ({
    browser,
  }) => {
    test.setTimeout(120000);
    if (!fs.existsSync(ARTIFACT_DIR)) {
      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    }

    const consoleErrors = [];
    const ts = Date.now();
    const userEmail = `tg1_slice_${ts}@roomzero.io`;

    // Clean up any leftover temp Playwright raw video files in ARTIFACT_DIR
    for (const file of fs.readdirSync(ARTIFACT_DIR)) {
      if (file.startsWith('page@') && file.endsWith('.webm')) {
        try { fs.unlinkSync(path.join(ARTIFACT_DIR, file)); } catch {}
      }
    }

    // Use explicit video recording context saved into artifacts folder
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      recordVideo: { dir: ARTIFACT_DIR, size: { width: 1280, height: 800 } },
    });
    const page = await context.newPage();

    // 1. Register ephemeral user cleanly (expected unauthenticated 401 session probe on /register ignored)
    await page.goto('http://localhost:5174/register');
    await page.waitForSelector('input[type="text"]');
    await page.locator('input[type="text"]').first().fill(`TG1 Slice ${ts}`);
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

    // 2. Navigate to Animation QA Gallery
    await page.goto('http://localhost:5174/dev/animation-qa');
    await page.waitForSelector('[data-testid="qa-passing-count"]', { timeout: 25000 });

    const filterInput = page.locator('input[placeholder*="Filter by id"]');

    for (const ex of SLICE_EXERCISES) {
      await filterInput.fill(ex.id);
      const card = page.locator(`[data-qa-card="${ex.id}"]`);
      await expect(card).toBeVisible({ timeout: 10000 });
      await expect(card.getByText('VALIDATOR PASS')).toBeVisible();

      // Let live animation run smoothly for motion capture
      await page.waitForTimeout(1600);

      // Capture close-up Contact Sheet (live stage + Start/Mid/End + F1..F10)
      await card.screenshot({
        path: path.join(ARTIFACT_DIR, `${ex.id}_contact_sheet.png`),
      });

      // Verify SVG muscle highlights match spec muscles strictly
      const musclesFound = await card.locator('svg').first().evaluate((svg) => {
        const primary = new Set();
        const secondary = new Set();
        svg.querySelectorAll('[data-muscle]').forEach((el) => {
          const m = el.getAttribute('data-muscle');
          const role = el.getAttribute('data-muscle-role');
          if (m && role === 'primary') primary.add(m);
          if (m && role === 'secondary') secondary.add(m);
        });
        return {
          primary: [...primary].sort(),
          secondary: [...secondary].sort(),
        };
      });
      expect(musclesFound.primary).toEqual([...ex.primary].sort());
      expect(musclesFound.secondary).toEqual([...ex.secondary].sort());

      // Test interactive slow-mo (0.25x), scrub & contraction pulse variation
      const liveStage = card.locator(`[data-exercise-id="${ex.id}"]`).first();
      await liveStage.getByRole('button', { name: '0.25x' }).click();
      await liveStage.getByRole('button', { name: 'Start' }).click();
      const cStart = Number(await liveStage.getAttribute('data-contraction'));
      await liveStage.getByRole('button', { name: 'Mid' }).click();
      const cMid = Number(await liveStage.getAttribute('data-contraction'));
      expect(cMid, `${ex.id} contraction should intensify at mid/peak hold`).toBeGreaterThan(cStart);

      // Restore playing at 1x for smooth recording transition
      await liveStage.getByRole('button', { name: '1x' }).click();
      await liveStage.getByTestId('stage-play-pause-btn').click();
    }

    // Capture storageState after contact sheet & video capture, then close video context cleanly
    const storageState = await context.storageState();
    const videoObj = page.video();
    await context.close();

    if (videoObj) {
      const rawVideoPath = await videoObj.path();
      const targetVideoPath = path.join(ARTIFACT_DIR, 'tg1_vertical_slice_motion.webm');
      if (fs.existsSync(rawVideoPath)) {
        fs.copyFileSync(rawVideoPath, targetVideoPath);
        fs.unlinkSync(rawVideoPath);
      }
    }

    // 3. Part B: Clean non-recording context for honest Desktop & 4x CPU Mobile FPS + Reduced Motion checks
    const perfContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      storageState,
    });
    const perfPage = await perfContext.newPage();
    perfPage.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    perfPage.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await perfPage.goto('http://localhost:5174/dev/animation-qa');
    await perfPage.waitForSelector('[data-testid="qa-passing-count"]', { timeout: 25000 });
    await perfPage.locator('input[placeholder*="Filter by id"]').fill('bodyweight_squat');
    await perfPage.waitForTimeout(300);

    const desktopFps = await measureRafFps(perfPage, 1200);
    console.log(`DESKTOP_FPS=${desktopFps}`);
    expect(desktopFps, `Desktop FPS ${desktopFps} < 55`).toBeGreaterThanOrEqual(55);

    // 4. Measure Mobile (390x844) + 4x CPU Throttle FPS without VP8 screencast contention
    await perfPage.setViewportSize({ width: 390, height: 844 });
    const cdp = await perfContext.newCDPSession(perfPage);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await perfPage.waitForTimeout(300);
    const mobile4xFps = await measureRafFps(perfPage, 1200);
    console.log(`MOBILE_390_4X_CPU_FPS=${mobile4xFps}`);
    expect(mobile4xFps, `Mobile 4x CPU FPS ${mobile4xFps} < 55`).toBeGreaterThanOrEqual(55);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

    // 5. Verify Reduced Motion shows t=0 first frame + manual Play toggle
    await perfPage.emulateMedia({ reducedMotion: 'reduce' });
    await perfPage.waitForTimeout(200);
    const squatCard = perfPage.locator('[data-qa-card="bodyweight_squat"]');
    const squatLive = squatCard.locator('[data-exercise-id="bodyweight_squat"]').first();
    await expect(squatLive).toHaveAttribute('data-reduced-motion', 'true');
    await expect(squatLive).toHaveAttribute('data-animating', 'false');
    await squatLive.getByTestId('reduced-motion-play-btn').click();
    await expect(squatLive).toHaveAttribute('data-animating', 'true');

    await perfContext.close();

    expect(consoleErrors).toEqual([]);
  });
});
