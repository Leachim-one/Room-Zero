import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = path.resolve(
  'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg5_batches'
);

const BATCH_FILTERS = [
  { key: 'golden', file: 'tg5_batch_golden.png', expectedMinCount: 7 },
  { key: 'legs', file: 'tg5_batch_legs.png', expectedMinCount: 16 },
  { key: 'core', file: 'tg5_batch_core.png', expectedMinCount: 5 },
  { key: 'pull', file: 'tg5_batch_pull.png', expectedMinCount: 17 },
  { key: 'push', file: 'tg5_batch_push.png', expectedMinCount: 24 },
];

test.describe('TG5: Full 69-Exercise Batch Contact Sheets Verification', () => {
  test('Captures batch views across golden, legs, core, pull, push with 0 failures', async ({ page }) => {
    test.setTimeout(90000);
    if (!fs.existsSync(ARTIFACT_DIR)) {
      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    }

    const consoleErrors = [];
    const ts = Date.now();
    const userEmail = `tg5_batches_${ts}@roomzero.io`;

    await page.goto('http://localhost:5174/register');
    await page.waitForSelector('input[type="text"]');
    await page.locator('input[type="text"]').first().fill(`TG5 Batches ${ts}`);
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

    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.goto('http://localhost:5174/dev/animation-qa');
    await page.waitForSelector('[data-testid="qa-filter-golden"]', { timeout: 25000 });

    for (const batch of BATCH_FILTERS) {
      await page.locator(`[data-testid="qa-filter-${batch.key}"]`).click();
      await page.waitForTimeout(300);
      await page.screenshot({
        path: path.join(ARTIFACT_DIR, batch.file),
      });
    }

    // Verify 69 / 69 pass in QA dashboard header and cards rendered
    const passingText = await page.locator('[data-testid="qa-passing-count"]').innerText();
    expect(passingText).toContain('69 / 69');
    await expect(page.locator('[data-qa-card]').first()).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
