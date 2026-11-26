import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:5174';
const OUT_DIR = path.resolve('design-previews/after');
const QA_REPORT_PATH = path.resolve('reports/d3-qa-report.json');

const ALL_SLUGS = [
  'auth-login',
  'auth-register',
  'dashboard',
  'cs-mentor',
  'cs-roadmap',
  'cs-build',
  'cs-opportunities',
  'cs-preferences',
  'drills',
  'languages-igbo',
  'languages-french-main',
  'languages-english-main',
  'languages-french-dictation-story',
  'languages-french-dictation-sentence',
  'languages-write',
  'languages-catalogue',
  'languages-missed-words',
  'bodyforge-weekly',
  'bodyforge-workout-setup',
  'bodyforge-workout-active',
  'bodyforge-workout-rest',
  'bodyforge-workout-summary',
  'bodyforge-catalogue',
  'bodyforge-catalogue-detail',
  'bodyforge-skills-ladders',
  'bodyforge-skills-tree',
  'bodyforge-prs',
  'bodyforge-profile',
  'bodyforge-fuel',
  'bodyforge-wellbeing',
  'bodyforge-checkin-modal',
  'bodyforge-cardio-idle',
  'bodyforge-cardio-locking-gps',
  'bodyforge-cardio-running',
  'bodyforge-cardio-fullscreen',
  'chess-play',
  'chess-puzzles',
  'chess-learn',
  'chess-masters',
  'chess-style',
  'chess-history',
  'chess-leaks',
  'chess-profile',
  'calendar-month',
  'calendar-event-editor',
  'settings-features',
  'settings-telegram',
  'settings-voicelab',
  'states-empty-loading-error',
  'patterns-modal-sheet',
];

const KEY_LIGHT_SLUGS = new Set([
  'auth-login',
  'dashboard',
  'cs-mentor',
  'languages-french-dictation-story',
  'languages-write',
  'languages-igbo',
  'drills',
  'bodyforge-weekly',
  'bodyforge-catalogue',
  'bodyforge-cardio-idle',
  'bodyforge-cardio-locking-gps',
  'bodyforge-skills-ladders',
  'chess-play',
  'chess-learn',
  'calendar-month',
  'settings-features',
]);

const TIGHT_360_SLUGS = [
  'bodyforge-weekly',
  'bodyforge-skills-ladders',
  'bodyforge-skills-tree',
  'bodyforge-catalogue',
  'bodyforge-cardio-idle',
  'bodyforge-cardio-locking-gps',
  'bodyforge-cardio-running',
  'languages-french-dictation-story',
  'languages-french-dictation-sentence',
  'languages-write',
  'languages-french-main',
  'cs-mentor',
  'chess-play',
  'dashboard',
];

const TASKS = [
  ...ALL_SLUGS.map((slug) => ({ viewport: '390x844', w: 390, h: 844, mob: true, theme: 'dark', slug })),
  ...[...KEY_LIGHT_SLUGS].map((slug) => ({ viewport: '390x844', w: 390, h: 844, mob: true, theme: 'light', slug })),
  ...TIGHT_360_SLUGS.map((slug) => ({ viewport: '360x740', w: 360, h: 740, mob: true, theme: 'dark', slug })),
  ...ALL_SLUGS.map((slug) => ({ viewport: '1440x900', w: 1440, h: 900, mob: false, theme: 'dark', slug })),
  ...[...KEY_LIGHT_SLUGS].map((slug) => ({ viewport: '1440x900', w: 1440, h: 900, mob: false, theme: 'light', slug })),
];

async function runQaOnPage(page, targetW, isMob) {
  return await page.evaluate(({ tw, mobile }) => {
    const docOverflow = Math.max(0, Math.round(document.documentElement.scrollWidth - tw));
    const isVis = (el) => {
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0.5 && r.height > 0.5;
    };

    // 1. Touch targets >= 44x44
    const smallTargets = [];
    for (const el of document.querySelectorAll('a,button,input,select,textarea,[role=tab],[role=radio],[role=switch]')) {
      if (!isVis(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5) {
        smallTargets.push({
          label: (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 32),
          w: Math.round(r.width),
          h: Math.round(r.height),
        });
      }
    }

    // 2. Typography >= 12px, Contrast >= 4.5:1 (3.0:1 large), & Form controls >= 16px
    function parseRgba(str) {
      const m = str && str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!m) return null;
      return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
    }
    function blend(fg, bg) {
      const a = fg.a;
      return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
    }
    function lum({ r, g, b }) {
      return [r, g, b].map((c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i], 0);
    }
    function cr(c1, c2) { const l1 = lum(c1), l2 = lum(c2); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
    const rootTheme = document.querySelector('.rz-ds-root')?.getAttribute('data-rz-theme') || 'dark';
    const canvasRgb = rootTheme === 'dark' ? { r: 18, g: 17, b: 16, a: 1 } : { r: 247, g: 245, b: 240, a: 1 };
    function effBg(el) {
      let acc = { ...canvasRgb };
      const stack = [];
      let cur = el;
      while (cur && cur.nodeType === 1) { stack.push(cur); cur = cur.parentElement; }
      stack.reverse();
      for (const n of stack) {
        const bg = parseRgba(getComputedStyle(n).backgroundColor);
        if (bg && bg.a > 0.01) acc = blend(bg, acc);
      }
      return acc;
    }

    const sub12 = [];
    const smallInputs = [];
    const contrastFailures = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    let node;
    while ((node = walker.nextNode())) {
      const txt = (node.nodeValue || '').trim();
      if (!txt) continue;
      const el = node.parentElement;
      if (!el || seen.has(el) || !isVis(el) || el.closest('svg') || el.disabled) continue;
      seen.add(el);
      const st = getComputedStyle(el);
      const fs = parseFloat(st.fontSize) || 16;
      if (fs < 11.9) {
        sub12.push({ text: txt.slice(0, 28), px: Number(fs.toFixed(1)) });
      }
      const fg = parseRgba(st.color);
      if (fg && fg.a > 0.2) {
        const bg = effBg(el);
        const ratio = cr(blend(fg, bg), bg);
        const bold = parseInt(st.fontWeight, 10) >= 700;
        const thr = fs >= 24 || (fs >= 18.66 && bold) ? 3.0 : 4.5;
        if (ratio < thr) contrastFailures.push({ text: txt.slice(0, 28), ratio: Number(ratio.toFixed(2)), thr });
      }
    }
    for (const inp of document.querySelectorAll('input[type="text"],input[type="email"],input[type="password"],input:not([type]),select,textarea')) {
      if (!isVis(inp)) continue;
      const fs = parseFloat(getComputedStyle(inp).fontSize) || 16;
      if (fs < 15.9) smallInputs.push({ label: inp.getAttribute('aria-label') || inp.id || inp.tagName, px: fs });
    }

    // 3. Overlay bounding-box collisions inside Cardio & sticky bars
    const overlayOverlaps = [];
    const mapFloaters = [
      document.querySelector('[data-testid="cardio-clean-status-strip"]'),
      document.querySelector('[data-testid="cardio-clean-coarse-note"]'),
      document.querySelector('[data-testid="cardio-map-controls"]'),
      document.querySelector('[data-testid="cardio-clean-attribution"]'),
    ].filter((el) => el && isVis(el));
    for (let i = 0; i < mapFloaters.length; i += 1) {
      for (let j = i + 1; j < mapFloaters.length; j += 1) {
        const a = mapFloaters[i].getBoundingClientRect();
        const b = mapFloaters[j].getBoundingClientRect();
        const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        if (ix * iy > 4) {
          overlayOverlaps.push({
            a: mapFloaters[i].getAttribute('data-testid'),
            b: mapFloaters[j].getAttribute('data-testid'),
            areaPx: Math.round(ix * iy),
          });
        }
      }
    }

    // 4. Desktop top nav unclipped check & Bottom nav clearance check
    const desktopNav = document.querySelector('.rz-desktop-nav');
    const desktopNavClipped = desktopNav && isVis(desktopNav) ? desktopNav.scrollWidth > desktopNav.clientWidth + 2 : false;

    let bottomNavIssue = null;
    if (mobile) {
      const bnav = document.querySelector('[data-testid="ds-mobile-bottom-nav"]');
      if (bnav && isVis(bnav)) {
        const main = document.querySelector('main');
        const hasOpenModalOrSheet = Boolean(document.querySelector('[role="dialog"]'));
        if (main && !hasOpenModalOrSheet && !document.querySelector('.rz-shell-chess-lock')) {
          window.scrollTo(0, document.documentElement.scrollHeight);
          const navRect = bnav.getBoundingClientRect();
          const lastChildren = [...main.querySelectorAll('button, a, section, input, textarea')].filter(isVis);
          const occluded = [];
          for (const el of lastChildren) {
            // Sticky bar itself should sit *above* navRect, never inside it
            const r = el.getBoundingClientRect();
            const ix = Math.max(0, Math.min(r.right, navRect.right) - Math.max(r.left, navRect.left));
            const iy = Math.max(0, Math.min(r.bottom, navRect.bottom) - Math.max(r.top, navRect.top));
            if (ix > 4 && iy > 4 && r.bottom <= window.innerHeight + 2 && r.top >= navRect.top - 2) {
              occluded.push((el.innerText || el.tagName).trim().slice(0, 28));
            }
          }
          window.scrollTo(0, 0);
          if (occluded.length) bottomNavIssue = occluded.slice(0, 4);
        }
      }
    }

    return {
      overflowPx: docOverflow,
      smallTargetCount: smallTargets.length,
      smallTargetsSample: smallTargets.slice(0, 6),
      sub12Count: sub12.length,
      sub12Sample: sub12.slice(0, 6),
      smallInputCount: smallInputs.length,
      contrastFailureCount: contrastFailures.length,
      contrastFailuresSample: contrastFailures.slice(0, 6),
      overlayOverlaps,
      desktopNavClipped,
      bottomNavIssue,
    };
  }, { tw: targetW, mobile: isMob });
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });

  // Group by viewport+theme so contexts reuse loaded pages fast
  const groups = new Map();
  for (const t of TASKS) {
    const gk = `${t.viewport}-${t.theme}`;
    if (!groups.has(gk)) groups.set(gk, []);
    groups.get(gk).push(t);
  }

  const allQa = [];
  await Promise.all(
    [...groups.values()].map(async (batch) => {
      const { viewport, w, h, mob, theme } = batch[0];
      const vpDir = path.join(OUT_DIR, viewport);
      fs.mkdirSync(vpDir, { recursive: true });
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mob });
      const page = await ctx.newPage();

      for (const task of batch) {
        const url = `${BASE_URL}/dev/preview/${task.slug}?theme=${theme}`;
        await page.goto(url, { waitUntil: 'networkidle', timeout: 25000 });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(180);

        const qa = await runQaOnPage(page, w, mob);
        const shotPath = path.join(vpDir, `${theme}-${task.slug}.png`);
        await page.screenshot({ path: shotPath, fullPage: false });

        allQa.push({
          viewport,
          theme,
          slug: task.slug,
          screenshot: path.relative(process.cwd(), shotPath).replace(/\\/g, '/'),
          ...qa,
        });
      }
      await ctx.close();
      console.log(`[D3] Finished ${viewport} ${theme} (${batch.length} screens)`);
    })
  );

  await browser.close();

  const failures = allQa.filter(
    (r) =>
      r.overflowPx > 0 ||
      r.smallTargetCount > 0 ||
      r.sub12Count > 0 ||
      r.smallInputCount > 0 ||
      r.contrastFailureCount > 0 ||
      r.overlayOverlaps.length > 0 ||
      r.desktopNavClipped ||
      Boolean(r.bottomNavIssue)
  );

  const summary = {
    generatedAt: new Date().toISOString(),
    totalRenderedViews: allQa.length,
    failureCount: failures.length,
    failures,
    results: allQa,
  };
  fs.writeFileSync(QA_REPORT_PATH, JSON.stringify(summary, null, 2));
  console.log(`[D3] Rendered ${allQa.length} preview views. QA Failures: ${failures.length}`);
  if (failures.length) {
    console.log(JSON.stringify(failures.slice(0, 12), null, 2));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
