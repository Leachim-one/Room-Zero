import { chromium } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const SCREENSHOT_DIR = path.resolve('tests/screenshots/bf2');

async function capture() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 850 },
    colorScheme: 'dark',
  });
  const page = await context.newPage();

  const ts = Date.now();
  await page.goto('http://localhost:5174/register');
  await page.fill('input[type="text"]', `Trainee ${ts}`);
  await page.fill('input[type="email"]', `trainee_${ts}@example.com`);
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:5174/', { timeout: 10000 });

  await page.goto('http://localhost:5174/bodyweight');
  await page.waitForSelector('[data-testid="launch-voice-player-btn"]');

  // Intercept generate session to return a rapid test session with 1 exercise, 2 sets (each 2s hold, 15s rest)
  await page.route('**/api/v1/bodyweight/session/generate*', async (route) => {
    const json = {
      success: true,
      data: {
        muscleGroup: 'core',
        programName: 'Plank Hold Active Trial',
        targetDurationMin: 5,
        exercises: [
          {
            exerciseKey: 'plank_hold',
            name: 'Plank Hold',
            isIsometric: true,
            tier: 'beginner',
            sets: [
              { setNumber: 1, targetHoldSec: 2, actualHoldSec: 0, completed: false, restSec: 15 },
              { setNumber: 2, targetHoldSec: 2, actualHoldSec: 0, completed: false, restSec: 15 },
            ],
          },
        ],
      },
    };
    await route.fulfill({ json });
  });

  // Launch Voice Player
  await page.click('[data-testid="launch-voice-player-btn"]');
  await page.waitForSelector('[data-testid="start-workout-player-btn"]');
  await page.click('[data-testid="start-workout-player-btn"]');

  // Wait for setup countdown (10s) to finish and set to start
  console.log('Waiting for set to start...');
  await page.waitForSelector('text=Hold Remaining', { timeout: 15000 });
  console.log('Set started. Holding for 2s...');

  // Wait for set to finish (2s) -> transitions into REST!
  console.log('Waiting for REST state...');
  await page.waitForSelector('text=Rest & Recovery Interval', { timeout: 8000 });
  console.log('REST state active!');

  // Capture REST state
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05_player_rest_countdown.png') });

  // Click +15s Rest Extension
  const extendBtn = page.locator('[data-testid="extend-rest-btn"]');
  await extendBtn.click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06_player_rest_extended_plus15.png') });

  // Wait for set 2 (hold 2s) to run and finish -> transitions into DONE!
  console.log('Waiting for workout completion (DONE state)...');
  await page.waitForSelector('text=Workout Complete // Great Work', { timeout: 40000 });
  console.log('DONE state reached!');

  // Capture DONE state (Follow-Along Per-Exercise Survey)
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07_player_done_survey.png') });

  // Click Mostly for Plank Hold
  await page.click('button:has-text("Mostly")');
  // Fill notes
  await page.fill('input[placeholder*="Clean lockout"]', 'Hands-free automatic follow-along completed flawlessly.');

  // Save & Complete Habit
  await page.click('[data-testid="log-follow-along-session-btn"]');
  await page.waitForSelector('text=Workout Logged // Crucible Auto-Completed', { timeout: 10000 });
  console.log('Session logged successfully!');

  // Capture final completion summary
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08_player_summary_modal.png') });

  await browser.close();
  console.log('All additional screenshots captured successfully.');
}

capture().catch(console.error);
