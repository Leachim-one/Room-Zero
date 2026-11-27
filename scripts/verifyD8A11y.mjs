import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:5174';
const OUT_DIR = path.resolve('reports/screenshots/d8');
fs.mkdirSync(OUT_DIR, { recursive: true });

const ROUTES = [
  '/',
  '/cs',
  '/drills',
  '/languages?lang=fr&mode=dictation',
  '/bodyweight/weekly',
  '/bodyweight/catalogue',
  '/bodyweight/skills',
  '/bodyweight/cardio',
  '/chess',
  '/calendar',
  '/settings',
];

async function setTheme(page, theme) {
  await page.evaluate((targetTheme) => {
    const isDark = document.documentElement.classList.contains('dark');
    if (targetTheme === 'light' && isDark) {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('rz_theme', 'light');
    } else if (targetTheme === 'dark' && !isDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('rz_theme', 'dark');
    }
  }, theme);
  await page.waitForTimeout(450);
}

async function auditPageDOM(page, route, theme, viewportWidth) {
  return page.evaluate(({ route, theme, viewportWidth }) => {
    function parseRgba(str) {
      const m = String(str || '').match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)/i);
      if (!m) return null;
      return {
        r: Number(m[1]),
        g: Number(m[2]),
        b: Number(m[3]),
        a: m[4] === undefined ? 1 : Number(m[4]),
      };
    }

    function composite(fg, bg) {
      const a = fg.a ?? 1;
      if (a >= 0.999) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
      return {
        r: fg.r * a + bg.r * (1 - a),
        g: fg.g * a + bg.g * (1 - a),
        b: fg.b * a + bg.b * (1 - a),
        a: 1,
      };
    }

    function relLuminance({ r, g, b }) {
      const lin = [r, g, b].map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    }

    function contrastRatio(c1, c2) {
      const l1 = relLuminance(c1);
      const l2 = relLuminance(c2);
      const lighter = Math.max(l1, l2);
      const darker = Math.min(l1, l2);
      return (lighter + 0.05) / (darker + 0.05);
    }

    function resolveEffectiveBg(el) {
      const layers = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const st = getComputedStyle(cur);
        const bg = parseRgba(st.backgroundColor);
        if (bg && bg.a > 0) layers.push(bg);
        cur = cur.parentElement;
      }
      const bodyBg = parseRgba(getComputedStyle(document.body).backgroundColor) || { r: 18, g: 17, b: 16, a: 1 };
      let acc = { r: bodyBg.r, g: bodyBg.g, b: bodyBg.b, a: 1 };
      for (let i = layers.length - 1; i >= 0; i--) {
        acc = composite(layers[i], acc);
      }
      return acc;
    }

    function hasOwnVisibleText(el) {
      for (const n of el.childNodes) {
        if (n.nodeType === 3 && n.textContent.trim().length > 0) return true;
      }
      return false;
    }

    function isVisibleEl(el) {
      if (!el || el.nodeType !== 1) return false;
      if (el.closest('.sr-only, [aria-hidden="true"]')) return false;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) < 0.05) return false;
      if (parseFloat(st.width) === 0 || parseFloat(st.height) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0.5 && r.height > 0.5;
    }

    const contrastFailures = [];
    const tinyFontViolations = [];
    const inputFontViolations = [];
    const smallTouchTargets = [];

    const visibleTexts = [];
    for (const el of document.querySelectorAll('body *')) {
      if (!isVisibleEl(el)) continue;
      if (el.closest('svg, .maplibregl-ctrl-attrib')) continue;
      const st = getComputedStyle(el);
      const fontSize = parseFloat(st.fontSize || '16');

      if (hasOwnVisibleText(el)) {
        const txt = Array.from(el.childNodes)
          .filter((n) => n.nodeType === 3)
          .map((n) => n.textContent.trim())
          .join(' ')
          .trim();
        if (txt) {
          visibleTexts.push(txt);
          const isChessSquareNotation = Boolean(el.closest('[data-square]')) && /^(?:[a-h]|[1-8])$/i.test(txt);
          if (fontSize < 11.9 && !isChessSquareNotation) {
            tinyFontViolations.push({
              tag: el.tagName.toLowerCase(),
              fontSize: Number(fontSize.toFixed(2)),
              text: txt.slice(0, 50),
              cls: String(el.className || '').slice(0, 70),
            });
          }

          const fgRaw = parseRgba(st.color);
          if (fgRaw && fgRaw.a > 0) {
            const bg = resolveEffectiveBg(el);
            const fg = composite(fgRaw, bg);
            const ratio = contrastRatio(fg, bg);
            const fw = parseInt(st.fontWeight || '400', 10) || 400;
            const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fw >= 700);
            const threshold = isLarge ? 3.0 : 4.5;
            if (ratio < threshold - 0.05) {
              contrastFailures.push({
                tag: el.tagName.toLowerCase(),
                ratio: Number(ratio.toFixed(2)),
                threshold,
                fontSize: Number(fontSize.toFixed(1)),
                fg: st.color,
                bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
                text: txt.slice(0, 45),
                testId: el.getAttribute('data-testid') || '',
              });
            }
          }
        }
      }

      // Form inputs >= 16px on mobile
      if (viewportWidth < 768 && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) {
        const type = (el.getAttribute('type') || '').toLowerCase();
        if (!['checkbox', 'radio', 'range', 'color', 'file', 'hidden'].includes(type)) {
          if (fontSize < 15.9) {
            inputFontViolations.push({
              tag: el.tagName.toLowerCase(),
              type,
              fontSize: Number(fontSize.toFixed(2)),
              placeholder: el.getAttribute('placeholder') || el.getAttribute('aria-label') || '',
            });
          }
        }
      }
    }

    // Touch targets on mobile (390px)
    if (viewportWidth < 768) {
      const interactive = document.querySelectorAll('header button, header a[href], nav button, nav a[href], main button, main [role="tab"], main [role="switch"]');
      for (const el of interactive) {
        if (!isVisibleEl(el)) continue;
        if (el.closest('svg')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 43.5 || r.height < 43.5) {
          smallTouchTargets.push({
            tag: el.tagName.toLowerCase(),
            w: Math.round(r.width),
            h: Math.round(r.height),
            text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40),
            testId: el.getAttribute('data-testid') || '',
            cls: String(el.className || '').slice(0, 70),
          });
        }
      }
    }

    // Jargon / dev microcopy scan (only visible UI copy, ignoring .sr-only E2E selector hooks)
    const bodyText = visibleTexts.join('\n');
    const textWithoutUrls = bodyText.replace(/https?:\/\/\S+/gi, '');
    const slashMatch = textWithoutUrls.match(/(?:^|\s)[^\n]*\/\/[^\n]*/m);
    const hasDag = /\bDAG\b/.test(textWithoutUrls);
    const hasXpLedger = /\bXP\s+Ledger\b/i.test(textWithoutUrls);

    return {
      route,
      theme,
      viewportWidth,
      contrastFailureCount: contrastFailures.length,
      contrastFailures: contrastFailures.slice(0, 15),
      tinyFontCount: tinyFontViolations.length,
      tinyFontViolations: tinyFontViolations.slice(0, 10),
      inputFontCount: inputFontViolations.length,
      inputFontViolations: inputFontViolations.slice(0, 10),
      smallTouchCount: smallTouchTargets.length,
      smallTouchTargets: smallTouchTargets.slice(0, 15),
      jargon: {
        slashDecoration: slashMatch ? slashMatch[0].trim().slice(0, 80) : null,
        hasDag,
        hasXpLedger,
      },
    };
  }, { route, theme, viewportWidth });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const externalFontRequests = [];
  const allReports = [];
  const failures = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      permissions: ['geolocation'],
      geolocation: { latitude: 6.625, longitude: 3.361, accuracy: 18 },
    });
    const page = await context.newPage();

    page.on('request', (req) => {
      const url = req.url();
      if (/fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit\.net|cdnjs\.cloudflare|unpkg\.com|cdn\.jsdelivr/i.test(url)) {
        externalFontRequests.push(url);
      }
    });

    // Register ephemeral test user
    const ts = Date.now();
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('input[type="password"]', { timeout: 15000 });
    await page.getByPlaceholder('Kiyotaka').fill(`D8 Audit ${ts}`);
    await page.getByPlaceholder('trainee@roomzero.org').fill(`d8_audit_${ts}@roomzero.test`);
    await page.locator('input[type="password"]').fill('TestPass123!');
    await page.getByRole('button', { name: /Begin Training/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('/register'), { timeout: 25000 });
    await page.waitForSelector('[data-testid="app-header"]', { timeout: 15000 });

    // Audit every route in Dark & Light at 390x844 (mobile touch + inputs + contrast) and Dark at 1440x900
    for (const route of ROUTES) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="app-header"]', { timeout: 15000 });
      await page.waitForTimeout(route.includes('cardio') ? 750 : 400);

      for (const theme of ['dark', 'light']) {
        await setTheme(page, theme);
        const res = await auditPageDOM(page, route, theme, 390);
        allReports.push(res);
        if (res.contrastFailureCount > 0) failures.push(`${route} [390 ${theme}] contrast: ${JSON.stringify(res.contrastFailures)}`);
        if (res.tinyFontCount > 0) failures.push(`${route} [390 ${theme}] <12px font: ${JSON.stringify(res.tinyFontViolations)}`);
        if (res.inputFontCount > 0) failures.push(`${route} [390 ${theme}] <16px input: ${JSON.stringify(res.inputFontViolations)}`);
        if (res.smallTouchCount > 0) failures.push(`${route} [390 ${theme}] <44px touch: ${JSON.stringify(res.smallTouchTargets)}`);
        if (res.jargon.slashDecoration || res.jargon.hasDag || res.jargon.hasXpLedger) {
          failures.push(`${route} [390 ${theme}] jargon: ${JSON.stringify(res.jargon)}`);
        }
      }

      // Desktop 1440px dark contrast audit
      await page.setViewportSize({ width: 1440, height: 900 });
      await setTheme(page, 'dark');
      const dRes = await auditPageDOM(page, route, 'dark', 1440);
      allReports.push(dRes);
      if (dRes.contrastFailureCount > 0) failures.push(`${route} [1440 dark] contrast: ${JSON.stringify(dRes.contrastFailures)}`);
      if (dRes.tinyFontCount > 0) failures.push(`${route} [1440 dark] <12px font: ${JSON.stringify(dRes.tinyFontViolations)}`);
    }

    // Keyboard Tab focus ring + Escape dismissal on BottomSheet
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="mobile-nav-more"]', { timeout: 15000 });
    await page.waitForSelector('[data-testid="dashboard-open-mentor-btn"]', { timeout: 15000 }).catch(() => {});
    await setTheme(page, 'dark');
    await page.getByTestId('mobile-nav-more').focus();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, 'd8-focus-ring-390.png') });
    await page.getByTestId('mobile-nav-more').click();
    await page.waitForTimeout(250);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    const sheetStillOpen = await page.getByTestId('mobile-nav-more-sheet').isVisible().catch(() => false);
    if (sheetStillOpen) {
      failures.push('Escape key did not close mobile-nav-more-sheet');
    }

    // Capture Light & Dark proof screenshots on Dashboard & Dictation
    await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="dashboard-open-mentor-btn"]', { timeout: 15000 }).catch(() => {});
    await setTheme(page, 'light');
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(OUT_DIR, 'd8-dashboard-390-light.png') });

    await page.goto(`${BASE_URL}/languages?lang=fr&mode=dictation`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="lang-tab-fr"]', { timeout: 15000 });
    await setTheme(page, 'dark');
    await page.waitForTimeout(750);
    await page.screenshot({ path: path.join(OUT_DIR, 'd8-dictation-390-dark.png') });

    // Reduced motion context check
    const rmCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded' });
    await rmPage.waitForSelector('button[type="submit"]', { timeout: 15000 });
    const rmDurations = await rmPage.evaluate(() => {
      const btn = document.querySelector('button[type="submit"]');
      const st = getComputedStyle(btn);
      return {
        transitionDuration: st.transitionDuration,
        animationDuration: st.animationDuration,
      };
    });
    await rmCtx.close();

    if (externalFontRequests.length > 0) {
      failures.push(`External font/CDN requests detected: ${JSON.stringify(externalFontRequests)}`);
    }

    console.log(JSON.stringify({
      auditedViews: allReports.length,
      externalFontRequests,
      reducedMotionSample: rmDurations,
      failureCount: failures.length,
      failures,
    }, null, 2));

    if (failures.length > 0) {
      throw new Error(`D8 accessibility audit failed:\n${failures.join('\n')}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
