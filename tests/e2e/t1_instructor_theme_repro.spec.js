import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('T1: Dashboard Dark Theme Reproduction', () => {
  test('Capture before state of Mentor & Drill Instructor cards in light and dark mode', async ({
    page,
  }) => {
    test.setTimeout(60000);

    const timestamp = Date.now();
    const testUser = {
      name: `T1 Trainee ${timestamp}`,
      email: `t1_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/t1_reproduction');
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
      console.log(`[T1 Repro] Saved ${name}`);
    };

    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Register & go to dashboard
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    // 2. Wait for Dashboard to finish loading
    await page.waitForSelector('h3:has-text("The Mentor")', { timeout: 20000 });

    // Set dark mode first
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    });
    await page.waitForTimeout(500);

    // Locate the cards
    const mentorCard = page.locator('div:has(h3:has-text("The Mentor"))').first();
    const drillCard = page.locator('div:has(h3:has-text("The Drill Instructor"))').first();

    await expect(mentorCard).toBeVisible();
    await expect(drillCard).toBeVisible();

    // Inspect computed styles in dark mode
    const darkStyles = await page.evaluate(() => {
      const mCard = Array.from(document.querySelectorAll('h3')).find(h => h.textContent.includes('The Mentor'))?.closest('.rounded-2xl');
      const dCard = Array.from(document.querySelectorAll('h3')).find(h => h.textContent.includes('The Drill Instructor'))?.closest('.rounded-2xl');

      const getDetails = (el) => {
        if (!el) return null;
        const cs = window.getComputedStyle(el);
        return {
          backgroundColor: cs.backgroundColor,
          color: cs.color,
          borderColor: cs.borderColor,
          classes: el.className,
        };
      };

      return {
        mentor: getDetails(mCard),
        drill: getDetails(dCard),
        docClass: document.documentElement.className,
      };
    });

    console.log('[T1 Repro] Dark Mode Computed Styles:', JSON.stringify(darkStyles, null, 2));
    await saveScreenshot('01_dashboard_mentor_drill_dark_before.png');

    // 3. Switch to light mode
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    });
    await page.waitForTimeout(500);

    const lightStyles = await page.evaluate(() => {
      const mCard = Array.from(document.querySelectorAll('h3')).find(h => h.textContent.includes('The Mentor'))?.closest('.rounded-2xl');
      const dCard = Array.from(document.querySelectorAll('h3')).find(h => h.textContent.includes('The Drill Instructor'))?.closest('.rounded-2xl');

      const getDetails = (el) => {
        if (!el) return null;
        const cs = window.getComputedStyle(el);
        return {
          backgroundColor: cs.backgroundColor,
          color: cs.color,
          borderColor: cs.borderColor,
          classes: el.className,
        };
      };

      return {
        mentor: getDetails(mCard),
        drill: getDetails(dCard),
        docClass: document.documentElement.className,
      };
    });

    console.log('[T1 Repro] Light Mode Computed Styles:', JSON.stringify(lightStyles, null, 2));
    await saveScreenshot('02_dashboard_mentor_drill_light_before.png');
  });
});
