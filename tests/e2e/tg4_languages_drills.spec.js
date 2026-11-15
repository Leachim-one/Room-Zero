import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('TG4: Drills vs Languages Separation, Dynamic Word Engine, Meaning Lookup & SM-2 SRS', () => {
  test('Verifies cognitive Drills separation, French & English spelling, Meaning/Use Case lookup, and SM-2 Missed Words deck', async ({ page }) => {
    test.setTimeout(120000);

    const consoleErrors = [];
    const timestamp = Date.now();
    const testUser = {
      name: `TG4 Verify ${timestamp}`,
      email: `tg4_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const artifactDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg4'
    );
    if (!fs.existsSync(artifactDir)) fs.mkdirSync(artifactDir, { recursive: true });

    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. Register ephemeral trainee account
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

    // 2. Navigate to /drills and confirm ONLY cognitive non-language tracks exist
    await page.goto('/drills');
    await expect(page.getByRole('button', { name: 'Mental Maths' })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Working Memory' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Logic' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Processing Speed' })).toBeVisible();

    await expect(page.getByRole('button', { name: 'French Spelling' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'English Spelling' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Go to Languages/i })).toBeVisible();

    // Test Working Memory flash & recall UI
    await page.getByRole('button', { name: 'Working Memory' }).click();
    await expect(page.getByText(/Working Memory Span/i)).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(artifactDir, 'tg4_drills_cognitive_only.png') });

    await page.getByRole('button', { name: /Engage Crucible/i }).click();
    await expect(page.locator('input[placeholder*="Recall sequence"]')).toBeVisible({ timeout: 10000 });
    // Cancel cleanly so we can test Logic tab
    await page.getByRole('button', { name: /Cancel Drill/i }).click();

    await page.getByRole('button', { name: 'Logic' }).click();
    await expect(page.getByText(/Logic & Pattern Induction/i)).toBeVisible({ timeout: 15000 });

    // 3. Navigate to /languages
    await page.goto('/languages');
    await expect(page.getByRole('button', { name: /Asụsụ Ịgbò/i })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: /Français/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /English/i })).toBeVisible();

    // Verify French section has no duplicate inline Writing Chamber, links to /writing, and loads Spelling Crucible
    await page.getByRole('button', { name: /Français/i }).click();
    await expect(page.getByRole('link', { name: /Open French Writing Studio/i })).toBeVisible();
    await expect(page.getByText('Written Composition & AI Review')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Start Spelling Session/i })).toBeVisible({ timeout: 30000 });
    await page.screenshot({ path: path.join(artifactDir, 'tg4_languages_french_spelling.png') });

    // Run through English Spelling Crucible (faster deterministic API words via Datamuse)
    await page.getByRole('button', { name: /English/i }).click();
    await expect(page.getByRole('button', { name: /Start Spelling Session/i })).toBeVisible({ timeout: 30000 });
    await page.getByRole('button', { name: /Start Spelling Session/i }).click();

    const spellInput = page.locator('input[placeholder*="Type exact spelling"]');
    await expect(spellInput).toBeVisible({ timeout: 10000 });

    // Submit 8 answers deliberately (wait >100ms per item to respect anti-inhuman-speed check >= 500ms)
    for (let i = 0; i < 8; i += 1) {
      await page.waitForTimeout(120);
      await spellInput.fill('wrongtestword');
      await spellInput.press('Enter');
    }

    await expect(page.getByText(/Session Complete/i)).toBeVisible({ timeout: 25000 });
    await expect(page.getByRole('button', { name: /Meaning \/ Use Case/i }).first()).toBeVisible();

    // Click "Meaning / Use Case" on first answered word
    await page.getByRole('button', { name: /Meaning \/ Use Case/i }).first().click();
    await expect(page.getByText(/Breakdown:/i).first()).toBeVisible({ timeout: 20000 });
    await page.screenshot({ path: path.join(artifactDir, 'tg4_meaning_use_case_result.png') });

    // Check Missed Words SM-2 SRS deck received missed words
    await page.getByRole('button', { name: /Missed Words SRS \d+ due/i }).click();
    await expect(page.getByText(/Missed Words \/\/ SM-2 Spaced Repetition Deck/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Card 1 of/i)).toBeVisible({ timeout: 10000 });

    // Grade one SRS card fail then check next review scheduled & zero error toast
    await page.locator('input[placeholder*="from memory"]').fill('attempt');
    await page.getByRole('button', { name: /Check & Grade/i }).click();
    await expect(page.getByText(/Next review in/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Failed to update spaced repetition schedule/i)).toHaveCount(0);

    // Mobile 390x844 layout check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(artifactDir, 'tg4_srs_mobile_390px.png') });

    expect(consoleErrors).toEqual([]);
  });
});
