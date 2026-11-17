import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/w3_verification'
);

test.describe('W3: Zero-Tap Autonomous Workout Chamber Full E2E Suite', () => {
  test('Full zero-tap multi-exercise progression, +15s rest, skip rest, refresh resume, and mobile layout', async ({ page }) => {
    test.setTimeout(120000);
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

    await page.addInitScript(() => {
      window.__spokenUtterances = [];
      class MockUtterance {
        constructor(text) {
          this.text = text;
          this.rate = 1;
          this.pitch = 1;
          this.volume = 1;
        }
      }
      window.SpeechSynthesisUtterance = MockUtterance;
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          speaking: false,
          pending: false,
          cancel: () => {},
          getVoices: () => [],
          speak: (u) => {
            window.__spokenUtterances.push(u.text);
            if (typeof u.onend === 'function') setTimeout(() => u.onend(), 10);
          },
        },
      });
    });

    const consoleErrors = [];
    const ts = Date.now();
    const userEmail = `tg11_w3_${ts}@roomzero.io`;

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://localhost:5174/register');
    await page.waitForSelector('input[type="text"]');
    await page.locator('input[type="text"]').first().fill(`W3 HandsFree ${ts}`);
    await page.locator('input[type="email"]').fill(userEmail);
    await page.locator('input[type="password"]').fill('Password123!');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL('http://localhost:5174/', { timeout: 40000 });

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.clock.install();
    await page.goto('http://localhost:5174/bodyweight');
    await page.waitForSelector('[data-testid="chamber-guided-start-btn"]', { timeout: 25000 });

    // One-tap Guided Start
    await page.locator('[data-testid="chamber-guided-start-btn"]').first().click();
    const player = page.locator('[data-testid="automatic-workout-player"]');
    await expect(player).toBeVisible({ timeout: 20000 });
    await expect(player).toHaveAttribute('data-player-state', 'SETUP_COUNTDOWN');

    // Verify 390px zero horizontal overflow during player
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(mobileOverflow).toBe(false);

    // Ensure Quiet Mode is OFF for voice test
    const quietBtn = page.locator('[data-testid="context-quiet-mode-toggle"]');
    if ((await quietBtn.innerText()).includes('ON')) {
      await quietBtn.click();
    }

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'w3_mobile_get_ready.png') });

    // Advance virtual clock across default 10s get-ready countdown with ZERO taps
    for (let i = 0; i < 11; i += 1) {
      await page.clock.runFor(1000);
    }
    await expect(player).toHaveAttribute('data-player-state', 'SET_ACTIVE');
    const titleWork = await page.locator('[data-testid="active-exercise-title"]').innerText();
    const figKeyWork = await player.locator('[data-exercise-id]').first().getAttribute('data-exercise-id');
    expect(titleWork.length).toBeGreaterThan(2);
    expect(figKeyWork).toBeTruthy();

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'w3_mobile_work.png') });

    // Fast-forward cleanly through Set 1 active reps with ZERO clicks until REST begins
    let enteredRest = false;
    for (let step = 0; step < 90; step += 1) {
      await page.clock.runFor(1000);
      const state = await player.getAttribute('data-player-state');
      if (state === 'REST') {
        enteredRest = true;
        break;
      }
    }
    expect(enteredRest).toBe(true);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'w3_mobile_rest.png') });

    // Test +15s Rest Extension
    const beforeExtendSec = Number(await page.locator('[data-testid="rest-countdown-number"]').innerText());
    await page.locator('[data-testid="extend-rest-btn"]').click();
    await page.clock.runFor(250);
    const afterExtendSec = Number(await page.locator('[data-testid="rest-countdown-number"]').innerText());
    expect(afterExtendSec).toBeGreaterThanOrEqual(beforeExtendSec + 13);

    // Test Skip Rest -> jumps to floor & speaks Skipping rest. -> counts down -> Set 2 auto-starts
    await page.locator('[data-testid="skip-rest-btn"]').click();
    for (let step = 0; step < 12; step += 1) {
      await page.clock.runFor(1000);
      const state = await player.getAttribute('data-player-state');
      if (state === 'SET_ACTIVE') break;
    }
    await expect(player).toHaveAttribute('data-player-state', 'SET_ACTIVE');

    // Reload recovery test: reload browser while active checkpoint exists -> Resume Workout banner appears!
    await page.reload();
    const resumeBanner = page.locator('[data-testid="resume-workout-banner"]');
    await expect(resumeBanner).toBeVisible({ timeout: 25000 });
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'w3_mobile_resume_banner.png') });
    await page.locator('[data-testid="resume-checkpoint-btn"]').click();
    await expect(player).toBeVisible({ timeout: 15000 });

    // Zero-tap fast-forward remainder of session all the way to DONE!
    let reachedDone = false;
    for (let step = 0; step < 260; step += 1) {
      await page.clock.runFor(5000);
      const state = await player.getAttribute('data-player-state');
      if (state === 'DONE') {
        reachedDone = true;
        break;
      }
    }
    expect(reachedDone).toBe(true);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'w3_mobile_done_review.png') });

    // Verify zero console errors & verify Golden Script utterances contain zero weird symbols/labels
    const speechLog = await page.evaluate(() => window.__bfSpeechLog || []);
    expect(speechLog.length).toBeGreaterThan(5);
    for (const entry of speechLog) {
      expect(entry.text).not.toMatch(/[*_#`~|·•→=+]|Setup:|pectoralis|\bRPE\b|\d+s\b|\d+x\d+|\.\.\./i);
    }

    expect(consoleErrors).toEqual([]);
  });
});
