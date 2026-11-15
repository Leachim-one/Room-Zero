import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

test.describe('TG5: Igbo Safe Improvements (Badges, Tone Helper Modal, Personal SRS Deck)', () => {
  test('Verifies unverified badges, Add Item modal diacritics bar, and Personal Igbo SM-2 SRS deck', async ({
    page,
  }) => {
    test.setTimeout(120000);

    const consoleErrors = [];
    const timestamp = Date.now();
    const testUser = {
      name: `TG5 Verify ${timestamp}`,
      email: `tg5_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const artifactDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/tg5'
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

    // Navigate to /languages (defaults to Igbo tab)
    await page.goto('/languages');
    await expect(page.getByRole('button', { name: /Personal Igbo SRS/i })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText(/\+ Personal SRS/i)).toBeVisible();

    // Check Shadowing badge wording (either Unverified — Verify with Native Speaker or Verified)
    await expect(
      page.getByText(/(Unverified — Verify with Native Speaker|Verified)/i).first()
    ).toBeVisible();

    // Bookmark item into Personal SRS from Shadowing header
    await page.getByRole('button', { name: '+ Personal SRS' }).first().click();
    await expect(page.getByRole('button', { name: /Personal Igbo SRS \(1 due\)/i })).toBeVisible({
      timeout: 10000,
    });

    // Open Vocabulary Bank & Add Item modal to verify tone helper bar in modal
    await page.getByRole('button', { name: /Vocabulary Bank/i }).click();
    await page.getByRole('button', { name: /Add Item/i }).click();
    await expect(page.getByText(/Add Igbo Vocabulary Item/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'ị', exact: true }).last()).toBeVisible();
    await page.getByRole('button', { name: 'ị', exact: true }).last().click();
    await page.screenshot({ path: path.join(artifactDir, 'tg5_add_item_diacritics_modal.png') });
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Switch to Personal Igbo SRS Deck & review the due card
    await page.getByRole('button', { name: /Personal Igbo SRS/i }).click();
    await expect(page.getByText(/Personal Igbo SM-2 SRS Deck/i)).toBeVisible();
    await page.getByRole('button', { name: /Reveal Igbo & Tone Breakdown/i }).click();
    await page.screenshot({ path: path.join(artifactDir, 'tg5_personal_igbo_srs.png') });
    await page.getByRole('button', { name: 'Good' }).click();
    await expect(page.getByText(/All saved Igbo SRS cards reviewed for now!/i)).toBeVisible({
      timeout: 10000,
    });

    // Mobile viewport check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(artifactDir, 'tg5_igbo_srs_mobile_390px.png') });

    expect(consoleErrors).toEqual([]);
  });
});
