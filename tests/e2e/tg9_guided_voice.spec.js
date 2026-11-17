import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg9_voice'
);

test.describe('TG9: Unified One-Tap Guided Start with Autonomous Progression, Captions & Quiet Mode', () => {
  test('Single Guided Start launches hands-free Golden Script player, auto-advances into WORK, and honors Quiet Mode on 390px mobile', async ({ page }) => {
    test.setTimeout(90000);
    if (!fs.existsSync(ARTIFACT_DIR)) {
      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    }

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

    // Confirm legacy standalone voice-player buttons remain gone
    await expect(page.locator('[data-testid="launch-voice-player-btn"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="switch-to-voice-player-btn"]')).toHaveCount(0);

    // Quick-tune first setup to 5s via Voice Settings modal so real clock transition runs fast
    await page.locator('[data-testid="guided-settings-btn"]').first().click();
    await page.locator('[data-testid="setup-first-sec-5"]').click();
    await page.locator('[data-testid="save-guided-settings-btn"]').click();

    // One-tap Guided Start from Weekly Split launches AutomaticWorkoutPlayer immediately
    await page.locator('[data-testid="chamber-guided-start-btn"]').first().click();
    const player = page.locator('[data-testid="automatic-workout-player"]');
    await expect(player).toBeVisible({ timeout: 20000 });

    const muteBtn = page.locator('[data-testid="guided-voice-mute-btn"]');
    const quietBtn = page.locator('[data-testid="context-quiet-mode-toggle"]');
    if ((await quietBtn.innerText()).includes('ON')) {
      await quietBtn.click();
    }
    await expect(muteBtn).toContainText('Voice ON');

    const captionsEl = page.locator('[data-testid="guided-voice-captions"]');
    const phaseBadge = page.locator('[data-testid="guided-phase-badge"]');
    await expect(phaseBadge).toContainText('GET READY', { timeout: 5000 });
    await expect(captionsEl).toContainText('Guided workout started');

    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'tg9_guided_voice_390px.png'),
    });

    // Zero taps: automatically transitions GET READY -> WORK
    await expect(phaseBadge).toContainText('WORK', { timeout: 9000 });
    const spoken = await page.evaluate(() => window.__spokenUtterances);
    expect(spoken.some((line) => line.startsWith('Guided workout started. First exercise:'))).toBe(true);
    expect(spoken).toContain('Go.');

    // Mute & Quiet Mode keep captions visible while speech stays muted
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
