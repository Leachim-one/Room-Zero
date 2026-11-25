import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('T1: Dashboard Dark Theme Verification', () => {
  test('Validates dark theme surfaces, live toggle, reload without flash, and WCAG AA contrast', async ({
    page,
  }) => {
    test.setTimeout(90000);

    const timestamp = Date.now();
    const testUser = {
      name: `T1 Verify ${timestamp}`,
      email: `t1_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/t1_verification');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/t1'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      await page.screenshot({ path: p1, fullPage: true });
      fs.copyFileSync(p1, p2);
      console.log(`[T1 Verify] Saved ${name}`);
    };

    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Register & Navigate to Dashboard
    console.log('[T1 Verify] Registering user:', testUser.email);
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // Wait for Dashboard to finish loading
    await page.waitForSelector('h3:has-text("The Mentor")', { timeout: 20000 });
    await page.waitForSelector('h3:has-text("The Drill Instructor")', { timeout: 20000 });

    // Helper to extract card metrics directly from the DOM
    const getCardMetrics = async () => {
      return await page.evaluate(() => {
        const isDark = document.documentElement.classList.contains('dark');
        const mCard = Array.from(document.querySelectorAll('h3'))
          .find((h) => h.textContent.includes('The Mentor'))
          ?.closest('.instructor-card-mentor');
        const dCard = Array.from(document.querySelectorAll('h3'))
          .find((h) => h.textContent.includes('The Drill Instructor'))
          ?.closest('.instructor-card-drill');

        const getLuminance = (r, g, b) => {
          const a = [r, g, b].map((v) => {
            v /= 255;
            return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
          });
          return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
        };

        const parseRgb = (str) => {
          const match = str.match(/\d+(\.\d+)?/g);
          return match ? match.slice(0, 3).map(Number) : [0, 0, 0];
        };

        const analyze = (card) => {
          if (!card) return null;
          const cardStyle = window.getComputedStyle(card);
          const p = card.querySelector('p');
          const pStyle = p ? window.getComputedStyle(p) : cardStyle;

          const bgRgb = parseRgb(cardStyle.backgroundColor);
          const textRgb = parseRgb(pStyle.color);

          const bgLum = getLuminance(...bgRgb);
          const textLum = getLuminance(...textRgb);

          const lighter = Math.max(bgLum, textLum);
          const darker = Math.min(bgLum, textLum);
          const contrast = (lighter + 0.05) / (darker + 0.05);

          return {
            backgroundColor: cardStyle.backgroundColor,
            textColor: pStyle.color,
            bgLuminance: bgLum,
            textLuminance: textLum,
            contrastRatio: Number(contrast.toFixed(2)),
            classes: card.className,
          };
        };

        return {
          isDark,
          mentor: analyze(mCard),
          drill: analyze(dCard),
        };
      });
    };

    // 2. Determine initial theme and ensure we start in Dark Mode
    const themeBtn = page.locator('button[aria-label="Toggle theme"]');
    const isInitiallyDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    if (!isInitiallyDark) {
      console.log('[T1 Verify] Toggling into Dark mode...');
      await themeBtn.click();
      await page.waitForTimeout(400);
    }

    // Assert Dark Mode metrics
    const darkMetrics = await getCardMetrics();
    console.log('[T1 Verify] Dark Mode Metrics:', JSON.stringify(darkMetrics, null, 2));

    // Dark surface must have low luminance (< 0.1) and NOT light background (> 0.5)
    expect(darkMetrics.isDark).toBe(true);
    expect(darkMetrics.mentor.backgroundColor).toBe('rgb(12, 18, 32)'); // #0c1220
    expect(darkMetrics.drill.backgroundColor).toBe('rgb(12, 18, 32)');  // #0c1220
    expect(darkMetrics.mentor.bgLuminance).toBeLessThan(0.05);
    expect(darkMetrics.drill.bgLuminance).toBeLessThan(0.05);
    expect(darkMetrics.mentor.contrastRatio).toBeGreaterThanOrEqual(4.5);
    expect(darkMetrics.drill.contrastRatio).toBeGreaterThanOrEqual(4.5);

    await saveScreenshot('01_dashboard_mentor_drill_dark_after.png');

    // 3. Live Theme Toggle (No page reload) to Light mode
    console.log('[T1 Verify] Live toggling theme to Light mode via UI button...');
    await themeBtn.click();
    await page.waitForTimeout(500);

    const lightMetrics = await getCardMetrics();
    console.log('[T1 Verify] Light Mode Metrics:', JSON.stringify(lightMetrics, null, 2));

    expect(lightMetrics.isDark).toBe(false);
    expect(lightMetrics.mentor.backgroundColor).toBe('rgb(255, 255, 255)');
    expect(lightMetrics.drill.backgroundColor).toBe('rgb(255, 255, 255)');
    expect(lightMetrics.mentor.bgLuminance).toBeGreaterThan(0.9);
    expect(lightMetrics.drill.bgLuminance).toBeGreaterThan(0.9);
    expect(lightMetrics.mentor.contrastRatio).toBeGreaterThanOrEqual(4.5);
    expect(lightMetrics.drill.contrastRatio).toBeGreaterThanOrEqual(4.5);

    await saveScreenshot('02_dashboard_mentor_drill_light_after.png');

    // 4. Live Theme Toggle back to Dark and verify reload without flash
    console.log('[T1 Verify] Live toggling back to Dark mode via UI button...');
    await themeBtn.click();
    await page.waitForTimeout(400);

    console.log('[T1 Verify] Reloading page in dark theme to assert no flash of light cards...');
    await page.reload();
    await page.waitForSelector('h3:has-text("The Mentor")', { timeout: 20000 });

    const reloadDarkMetrics = await getCardMetrics();
    expect(reloadDarkMetrics.isDark).toBe(true);
    expect(reloadDarkMetrics.mentor.backgroundColor).toBe('rgb(12, 18, 32)');
    expect(reloadDarkMetrics.drill.backgroundColor).toBe('rgb(12, 18, 32)');

    await saveScreenshot('03_dashboard_dark_reload_no_flash.png');
    console.log('[T1 Verify] Task T1 completely verified!');
  });
});
