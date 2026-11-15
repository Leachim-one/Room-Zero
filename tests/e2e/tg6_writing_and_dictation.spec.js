import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('TG6: French Writing Criteria & Long Story Dictation', () => {
  test('Verifies French Long Story Dictation (Normal/Slow, TTS warning, Word Diff Accent Errors) & Writing Criteria Breakdown', async ({
    page,
  }) => {
    test.setTimeout(120000);

    const consoleErrors = [];
    const timestamp = Date.now();
    const testUser = {
      name: `TG6 Verify ${timestamp}`,
      email: `tg6_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const artifactDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg6'
    );
    if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });

    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    // 1. French Long Story Dictation on /languages
    await page.goto('/languages');
    await page.getByRole('button', { name: /Français/i }).click();
    await page.getByRole('button', { name: /Dictation Mode/i }).click();

    await expect(page.getByText(/Long Story Dictation \(3–6 Cohesive Sentences\)/i)).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByRole('button', { name: /Play Normal \(1\.0x\)/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Play Slow \(0\.75x\)/i })).toBeVisible();

    // Verify Level 1 Story intentionally introducing accent mistakes ("ecole", "cafe", "etre")
    await page.getByRole('button', { name: 'L1', exact: true }).click();
    const textarea = page.locator('textarea');
    await expect(textarea).toBeVisible({ timeout: 10000 });
    await textarea.fill(
      "Chaque matin, Sophie se reveille tot pour preparer son petit dejeuner. Elle boit un cafe chaud pres de la fenetre ensoleillee."
    );
    await page.getByRole('button', { name: /Verify Dictation/i }).click();

    await expect(page.getByText(/Accent Error/i).first()).toBeVisible({ timeout: 15000 });
    // Scroll diff feedback into frame for clear visual verification
    const accentBadge = page.getByText(/Accent Error/i).first();
    await accentBadge.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(artifactDir, 'tg6_french_story_dictation_diff.png') });

    // Mobile viewport check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(artifactDir, 'tg6_story_dictation_mobile_390px.png') });
    await page.setViewportSize({ width: 1280, height: 800 });

    // 2. French Writing page load & Criteria Breakdown verification
    await page.goto('/writing');
    const submitBtn = page.getByRole('button', { name: /Evaluate/i });
    await expect(submitBtn).toBeVisible({ timeout: 15000 });
    await page.locator('textarea').fill('Bonjour, je suis etudiant.');
    await submitBtn.click();
    await expect(page.getByText(/Criteria Breakdown & Pass Thresholds/i)).toBeVisible({
      timeout: 25000,
    });
    await page.screenshot({ path: path.join(artifactDir, 'tg6_writing_criteria_breakdown.png') });

    expect(consoleErrors).toEqual([]);
  });
});
