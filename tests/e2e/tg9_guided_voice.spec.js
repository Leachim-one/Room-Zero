import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg9_voice'
);

test.describe('TG9: Unified Guided Start with Voice ON by Default, Countdown & Captions', () => {
  test('Single Guided Start speaks intro + 3-2-1 countdown, shows live captions, and honors Quiet Mode on 390px mobile', async ({ page }) => {
    test.setTimeout(90000);
    if (!fs.existsSync(ARTIFACT_DIR)) {
      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    }

    // Mock speechSynthesis cleanly before page load to capture every utterance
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
          cancel: () => {},
          getVoices: () => [],
          speak: (u) => {
            window.__spokenUtterances.push(u.text);
            if (typeof u.onend === 'function') setTimeout(() => u.onend(), 20);
          },
        },
      });
    });

    const consoleErrors = [];
    const ts = Date.now();
    const userEmail = `tg9_voice_${ts}@roomzero.io`;

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://localhost:5174/register');
    await page.waitForSelector('input[type="text"]');
    await page.locator('input[type="text"]').first().fill(`TG9 Voice ${ts}`);
    await page.locator('input[type="email"]').fill(userEmail);
    await page.locator('input[type="password"]').fill('Password123!');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL('http://localhost:5174/', { timeout: 40000 });

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await page.goto('http://localhost:5174/bodyweight');
    await page.waitForSelector('[data-testid="chamber-guided-start-btn"]', { timeout: 25000 });

    // Confirm legacy standalone voice-player buttons are gone
    await expect(page.locator('[data-testid="launch-voice-player-btn"]')).toHaveCount(0);

    // Click unified Guided Start from Weekly Split to enter Workout Chamber
    await page.locator('[data-testid="chamber-guided-start-btn"]').click();
    await expect(page.locator('[data-testid="switch-to-voice-player-btn"]')).toHaveCount(0);

    const muteBtn = page.locator('[data-testid="guided-voice-mute-btn"]');
    await expect(muteBtn).toBeVisible({ timeout: 20000 });

    // Ensure Quiet Mode OFF so default Voice ON state is directly tested
    const quietBtn = page.locator('[data-testid="context-quiet-mode-toggle"]');
    if ((await quietBtn.innerText()).includes('ON')) {
      await quietBtn.click();
    }
    await expect(muteBtn).toContainText('Voice ON');

    // Click Guided Start inside Workout Chamber -> Intro then Countdown 3-2-1
    await page.locator('[data-testid="chamber-guided-start-btn"]').click();
    const captionsEl = page.locator('[data-testid="guided-voice-captions"]');
    const phaseBadge = page.locator('[data-testid="guided-phase-badge"]');
    await expect(phaseBadge).toContainText('INTRO', { timeout: 5000 });
    await expect(captionsEl).toContainText('Starting');

    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'tg9_guided_voice_390px.png'),
    });

    // Wait briefly into countdown stage and confirm speech utterances recorded
    await expect(phaseBadge).toContainText('COUNTDOWN', { timeout: 5000 });
    const spoken = await page.evaluate(() => window.__spokenUtterances);
    expect(spoken.length).toBeGreaterThanOrEqual(2);
    expect(spoken[0]).toContain('Starting');

    // Test inline Mute + Quiet Mode defaulting speech to muted with captions active
    await muteBtn.click();
    await expect(muteBtn).toContainText('Muted');
    await muteBtn.click();
    await expect(muteBtn).toContainText('Voice ON');

    await quietBtn.click();
    await expect(muteBtn).toContainText('Muted');
    await expect(captionsEl).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
