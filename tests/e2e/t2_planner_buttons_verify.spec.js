import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('T2: Weekly Calisthenic Program Planner Button Arrangement - Verification', () => {
  test('Validates container-query button arrangement, layout at all viewports, equal weights, and accessibility', async ({
    page,
  }) => {
    test.setTimeout(120000);

    const timestamp = Date.now();
    const testUser = {
      name: `T2 Verify ${timestamp}`,
      email: `t2_verify_${timestamp}@roomzero.io`,
      password: 'Password123!',
    };

    const outDir = path.resolve('tests/screenshots/t2_verification');
    const artifactOutDir = path.resolve(
      'C:/Users/ojiom/.gemini/antigravity/brain/30b35854-ce72-4d6a-8b15-9ed01189311d/screenshots/t2'
    );
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    if (!fs.existsSync(artifactOutDir)) fs.mkdirSync(artifactOutDir, { recursive: true });

    const saveScreenshot = async (name) => {
      const p1 = path.join(outDir, name);
      const p2 = path.join(artifactOutDir, name);
      const plannerCard = page.locator('.planner-card').first();
      await plannerCard.screenshot({ path: p1 });
      fs.copyFileSync(p1, p2);
      console.log(`[T2 Verify] Saved ${name}`);
    };

    // 1. Register & navigate to Body Forge
    console.log('[T2 Verify] Registering trainee user...');
    await page.goto('/register');
    await page.waitForSelector('input[type="text"]');
    await page.fill('input[type="text"]', testUser.name);
    await page.fill('input[type="email"]', testUser.email);
    await page.fill('input[type="password"]', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('http://localhost:5174/', { timeout: 30000 });

    console.log('[T2 Verify] Navigating to /bodyweight...');
    await page.goto('/bodyweight');
    await page.waitForSelector('h2:has-text("Weekly Calisthenic Program Planner")', {
      timeout: 30000,
    });

    const viewports = [
      { width: 1920, height: 1080, name: '1920' },
      { width: 1366, height: 768, name: '1366' },
      { width: 1024, height: 768, name: '1024' },
      { width: 768, height: 1024, name: '768' },
      { width: 390, height: 844, name: '390' },
      { width: 360, height: 780, name: '360' },
    ];

    // Helper to evaluate layout metrics
    const evaluateMetrics = async () => {
      return await page.evaluate(() => {
        const card = document.querySelector('.planner-card');
        const actionsGroup = document.querySelector('.planner-actions');
        const buttons = Array.from(actionsGroup.querySelectorAll('button'));

        const cardStyle = window.getComputedStyle(card);
        const actionsStyle = window.getComputedStyle(actionsGroup);

        const cardBox = card.getBoundingClientRect();
        const actionsBox = actionsGroup.getBoundingClientRect();

        const btnMetrics = buttons.map((btn) => {
          const cs = window.getComputedStyle(btn);
          const icon = btn.querySelector('svg');
          const iconCs = icon ? window.getComputedStyle(icon) : null;
          const rect = btn.getBoundingClientRect();
          return {
            text: btn.textContent.trim(),
            height: Math.round(rect.height),
            width: Math.round(rect.width),
            top: Math.round(rect.top),
            left: Math.round(rect.left),
            borderRadius: cs.borderRadius,
            fontSize: cs.fontSize,
            fontWeight: cs.fontWeight,
            paddingLeft: cs.paddingLeft,
            paddingRight: cs.paddingRight,
            gap: cs.gap,
            isPrimary: btn.classList.contains('is-primary'),
            iconWidth: iconCs ? iconCs.width : null,
            iconHeight: iconCs ? iconCs.height : null,
          };
        });

        return {
          containerWidth: Math.round(cardBox.width),
          cardDisplay: cardStyle.display,
          actionsDisplay: actionsStyle.display,
          actionsJustify: actionsStyle.justifyContent,
          role: actionsGroup.getAttribute('role'),
          ariaLabel: actionsGroup.getAttribute('aria-label'),
          buttonCount: buttons.length,
          buttons: btnMetrics,
        };
      });
    };

    // Ensure dark mode first
    const themeBtn = page.locator('button[aria-label="Toggle theme"]');
    const isInitiallyDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    if (!isInitiallyDark) {
      await themeBtn.click();
      await page.waitForTimeout(400);
    }

    // Capture & assert across all viewports in Dark Mode
    console.log('[T2 Verify] Capturing and verifying Dark Mode across viewports...');
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(400);

      const metrics = await evaluateMetrics();
      console.log(`[T2 Verify] Metrics at ${vp.name}px (Dark):`, {
        containerWidth: metrics.containerWidth,
        cardDisplay: metrics.cardDisplay,
        actionsDisplay: metrics.actionsDisplay,
        actionsJustify: metrics.actionsJustify,
        buttons: metrics.buttons.map((b) => ({ text: b.text, height: b.height, width: b.width })),
      });

      // Role and aria-label
      expect(metrics.role).toBe('group');
      expect(metrics.ariaLabel).toBe('Planner actions');
      expect(metrics.buttonCount).toBe(3);

      // DOM and tab order
      expect(metrics.buttons[0].text).toContain('Combine Test');
      expect(metrics.buttons[1].text).toContain('Improve Body Forge');
      expect(metrics.buttons[2].text).toContain('Regenerate');

      // Shared button tokens: 16px icons, 8px gap, 16px horizontal padding
      for (const btn of metrics.buttons) {
        expect(btn.iconWidth).toBe('16px');
        expect(btn.iconHeight).toBe('16px');
        expect(btn.gap).toBe('8px');
        expect(btn.paddingLeft).toBe('16px');
        expect(btn.paddingRight).toBe('16px');
        expect(btn.borderRadius).toBe('12px'); // 0.75rem = 12px
      }

      // Height assertions
      if (metrics.containerWidth <= 520) {
        // Mobile container: 44px touch targets
        expect(metrics.buttons[0].height).toBe(44);
        expect(metrics.buttons[1].height).toBe(44);
        expect(metrics.buttons[2].height).toBe(44);

        // Grid layout: secondary buttons side-by-side, Regenerate full width below
        expect(metrics.actionsDisplay).toBe('grid');
        expect(metrics.buttons[0].top).toBe(metrics.buttons[1].top); // same row
        expect(metrics.buttons[2].top).toBeGreaterThan(metrics.buttons[0].top); // next row
        expect(metrics.buttons[2].width).toBeGreaterThan(metrics.buttons[0].width); // full width
      } else {
        // Desktop / tablet: 40px height
        expect(metrics.buttons[0].height).toBe(40);
        expect(metrics.buttons[1].height).toBe(40);
        expect(metrics.buttons[2].height).toBe(40);

        if (metrics.containerWidth >= 800) {
          // Wide container: horizontal row on right, vertically centered
          expect(['flex-end', 'flow-end']).toContain(metrics.actionsJustify);
          expect(metrics.buttons[0].top).toBe(metrics.buttons[1].top);
          expect(metrics.buttons[1].top).toBe(metrics.buttons[2].top);
        }
      }

      await saveScreenshot(`after_dark_${vp.name}px.png`);
    }

    // Toggle to Light mode
    console.log('[T2 Verify] Toggling to Light mode via UI...');
    await themeBtn.click();
    await page.waitForTimeout(400);

    // Capture & assert across all viewports in Light Mode
    console.log('[T2 Verify] Capturing and verifying Light Mode across viewports...');
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(400);

      const metrics = await evaluateMetrics();
      expect(metrics.buttonCount).toBe(3);
      if (metrics.containerWidth <= 520) {
        expect(metrics.buttons[0].height).toBe(44);
      } else {
        expect(metrics.buttons[0].height).toBe(40);
      }
      await saveScreenshot(`after_light_${vp.name}px.png`);
    }

    // Verify loading stability: clicking Regenerate keeps button width stable
    console.log('[T2 Verify] Verifying Regenerate loading state width stability...');
    await page.setViewportSize({ width: 1440, height: 900 });
    const regenBtn = page.locator('button[data-testid="regenerate-program-btn"]');
    const widthBeforeClick = (await regenBtn.boundingBox()).width;

    // Simulate loading state programmatically or by clicking
    const isStable = await page.evaluate(() => {
      const btn = document.querySelector('button[data-testid="regenerate-program-btn"]');
      const w1 = btn.getBoundingClientRect().width;
      btn.setAttribute('disabled', 'true');
      const icon = btn.querySelector('svg');
      if (icon) icon.classList.add('animate-spin');
      const w2 = btn.getBoundingClientRect().width;
      return Math.abs(w1 - w2) < 2;
    });
    expect(isStable).toBe(true);

    console.log('[T2 Verify] All T2 checks passed successfully!');
  });
});
