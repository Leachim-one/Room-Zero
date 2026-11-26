import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:5174';
const API_URL = 'http://localhost:5000/api/v1';
const AUDIT_USER = {
  email: 'ui.audit.d1@roomzero.local',
  password: 'AuditPassword123!',
  name: 'Oji Michael',
  timezone: 'Africa/Lagos',
};

const OUT_DIR = path.resolve('design-previews/before');
const METRICS_PATH = path.resolve('reports/d1-audit-metrics.json');

const VIEWPORTS = [
  { key: '360x740', width: 360, height: 740, isMobile: true },
  { key: '390x844', width: 390, height: 844, isMobile: true },
  { key: '430x932', width: 430, height: 932, isMobile: true },
  { key: '768x1024', width: 768, height: 1024, isMobile: false },
  { key: '1440x900', width: 1440, height: 900, isMobile: false },
];

const THEMES = ['dark', 'light'];

async function ensureAuditUserAndSeed() {
  // Try register first; if already exists, login.
  let cookieHeader = '';
  const extractCookie = (res) => {
    const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    if (raw.length) return raw.map((c) => c.split(';')[0]).join('; ');
    const single = res.headers.get('set-cookie');
    return single ? single.split(';')[0] : '';
  };

  let res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: AUDIT_USER.email, password: AUDIT_USER.password }),
  });
  if (!res.ok) {
    res = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(AUDIT_USER),
    });
  }
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Audit user auth failed (${res.status}): ${txt}`);
  }
  cookieHeader = extractCookie(res);

  // Seed lightweight realistic audit fixtures ONLY for ui.audit.d1@roomzero.local if missing
  const headers = { 'Content-Type': 'application/json', Cookie: cookieHeader };
  try {
    // Ensure upcoming Calendar event exists
    const calRes = await fetch(`${API_URL}/calendar/events`, { headers });
    const calJson = await calRes.json();
    const events = calJson?.data?.events || [];
    if (events.length === 0) {
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      await fetch(`${API_URL}/calendar/events`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: 'CS Arrays & Loops Timed Check',
          module: 'cs',
          date: tomorrow,
          time: '09:30',
          durationMin: 45,
          notes: 'Audit sample event for visual calibration',
        }),
      });
      await fetch(`${API_URL}/calendar/events`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: 'Upper Body Push & Pull Block',
          module: 'bodyweight',
          date: tomorrow,
          time: '17:30',
          durationMin: 40,
        }),
      });
    }
    // Seed daily wellbeing check-in if absent so Wellbeing & Dashboard look populated
    await fetch(`${API_URL}/bodyweight/wellbeing/checkin`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        sleepHours: 7.5,
        energy: 4,
        soreness: 3,
        mood: 'focused',
        notes: 'Steady morning block before internship hours.',
      }),
    }).catch(() => {});
  } catch (e) {
    console.warn('Non-fatal seed warning:', e.message);
  }
  return cookieHeader;
}

const SAMPLE_CARDIO_ROUTE = {
  mode: 'loop',
  targetDistanceMeters: 3000,
  distanceMeters: 3020,
  distanceKm: 3.02,
  tolerancePercent: 1,
  estimatedDurationSec: 1208,
  provider: 'valhalla-pedestrian',
  seed: 42,
  coordinates: [
    [6.4474, 3.4723],
    [6.4508, 3.4741],
    [6.4525, 3.4785],
    [6.4494, 3.4812],
    [6.4459, 3.4790],
    [6.4455, 3.4746],
    [6.4474, 3.4723],
  ],
  waypoints: [
    [6.4474, 3.4723],
    [6.4525, 3.4785],
    [6.4459, 3.4790],
    [6.4474, 3.4723],
  ],
  quality: {
    backtrackingRatio: 0.04,
    turnCount: 6,
    pavedPercent: 94,
  },
};

function buildScreens() {
  return [
    { slug: 'auth-login', url: '/login', publicOnly: true, waitFor: 'form' },
    { slug: 'auth-register', url: '/register', publicOnly: true, waitFor: 'form' },
    { slug: 'dashboard', url: '/', waitFor: '[data-testid="crucible-index-card"]' },
    { slug: 'cs-mentor', url: '/cs', waitFor: '[data-testid="cs-today-strip"]' },
    { slug: 'cs-roadmap', url: '/cs?view=roadmap', waitFor: '[data-testid="cs-shell-header"]' },
    { slug: 'cs-build', url: '/cs?view=build', waitFor: '[data-testid="cs-shell-header"]' },
    { slug: 'cs-opportunities', url: '/cs?view=opportunities', waitFor: '[data-testid="cs-opportunities-view"]' },
    {
      slug: 'cs-preferences',
      url: '/cs',
      waitFor: '[data-testid="cs-prefs-btn"]',
      action: async (page) => {
        await page.locator('[data-testid="cs-prefs-btn"]').click();
        await page.waitForTimeout(350);
      },
    },
    { slug: 'drills', url: '/drills', waitFor: '[data-testid="time-pressure-chip"], main' },
    { slug: 'languages-igbo', url: '/languages?lang=ig', waitFor: '[data-testid="languages-page"]' },
    { slug: 'languages-french-spelling', url: '/languages?lang=fr&mode=spelling', waitFor: '[data-testid="languages-page"]' },
    {
      slug: 'languages-french-dictation-story',
      url: '/languages?lang=fr&mode=dictation',
      waitFor: '[data-testid="languages-page"]',
      action: async (page) => {
        await page.waitForTimeout(450);
      },
    },
    {
      slug: 'languages-french-dictation-sentence',
      url: '/languages?lang=fr&mode=dictation',
      waitFor: '[data-testid="languages-page"]',
      action: async (page) => {
        const btn = page.locator('button:has-text("Sentence")').first();
        if (await btn.count()) await btn.click();
        await page.waitForTimeout(450);
      },
    },
    { slug: 'languages-write', url: '/languages?lang=fr&mode=write', waitFor: '[data-testid="french-writing-studio"]' },
    { slug: 'languages-catalogue', url: '/languages?lang=fr&mode=catalogue', waitFor: '[data-testid="languages-page"]' },
    { slug: 'languages-english', url: '/languages?lang=en&mode=spelling', waitFor: '[data-testid="languages-page"]' },
    { slug: 'bodyforge-weekly', url: '/bodyweight/weekly', waitFor: '[data-testid="weekly-split-tab-btn"]' },
    {
      slug: 'bodyforge-workout',
      url: '/bodyweight/weekly',
      waitFor: '[data-testid="workout-chamber-tab-btn"]',
      action: async (page) => {
        await page.locator('[data-testid="workout-chamber-tab-btn"]').click();
        await page.waitForTimeout(600);
      },
    },
    {
      slug: 'bodyforge-catalogue',
      url: '/bodyweight/catalogue',
      waitFor: '#catalogue-grid-container, [data-testid="catalogue-search-input"]',
      action: async (page) => {
        await page.waitForTimeout(500);
      },
    },
    {
      slug: 'bodyforge-catalogue-detail',
      url: '/bodyweight/catalogue/pushup',
      waitFor: '[data-testid="back-to-catalogue-btn"], main',
      action: async (page) => {
        await page.waitForTimeout(500);
      },
    },
    {
      slug: 'bodyforge-cardio-idle',
      url: '/bodyweight/cardio',
      waitFor: '[data-testid="cardio-shell-container"]',
      action: async (page) => {
        await page.evaluate(() => localStorage.removeItem('cardio_safety_dismissed'));
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 15000 });
        await page.waitForTimeout(900);
      },
    },
    {
      slug: 'bodyforge-cardio-locking-route',
      url: '/bodyweight/cardio',
      waitFor: '[data-testid="cardio-shell-container"]',
      action: async (page) => {
        // Replicate coarse 160m GPS + active generated route overlay for O4
        await page.route('**/api/v1/cardio/routes/generate*', async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ success: true, data: { route: SAMPLE_CARDIO_ROUTE } }),
          });
        });
        await page.evaluate(() => {
          localStorage.setItem('cardio_safety_dismissed', 'true');
          navigator.geolocation.getCurrentPosition = (ok) =>
            ok({
              coords: { latitude: 6.4474, longitude: 3.4723, accuracy: 160 },
              timestamp: Date.now(),
            });
          navigator.geolocation.watchPosition = (ok) => {
            ok({
              coords: { latitude: 6.4474, longitude: 3.4723, accuracy: 160 },
              timestamp: Date.now(),
            });
            return 77;
          };
        });
        const reqBtn = page.locator('[data-testid="cardio-request-location-btn"]');
        if (await reqBtn.count()) await reqBtn.click();
        await page.waitForTimeout(450);
        const genBtn = page.locator('[data-testid="cardio-generate-route-btn"]');
        if (await genBtn.count()) await genBtn.click();
        await page.waitForTimeout(1100);
        await page.unroute('**/api/v1/cardio/routes/generate*').catch(() => {});
      },
    },
    {
      slug: 'bodyforge-cardio-running',
      url: '/bodyweight/cardio',
      waitFor: '[data-testid="cardio-shell-container"]',
      action: async (page) => {
        const simBtn = page.locator('[data-testid="cardio-simulate-btn"]');
        if (await simBtn.count()) await simBtn.click();
        await page.waitForTimeout(400);
        const freeBtn = page.locator('[data-testid="cardio-start-free-run-btn"]');
        if (await freeBtn.count()) await freeBtn.click();
        await page.waitForTimeout(900);
      },
    },
    { slug: 'bodyforge-skills-ladders', url: '/bodyweight/skills?view=ladders', waitFor: '[data-testid="skill-tree-page"]' },
    { slug: 'bodyforge-skills-tree', url: '/bodyweight/skills?view=tree', waitFor: '[data-testid="skill-tree-page"]' },
    { slug: 'bodyforge-prs', url: '/bodyweight/progress', waitFor: '[data-testid="prs-volume-tab-btn"]' },
    { slug: 'bodyforge-profile', url: '/bodyweight/profile', waitFor: '[data-testid="profile-goals-tab-btn"]' },
    { slug: 'bodyforge-fuel', url: '/bodyweight/fuel', waitFor: '[data-testid="nutrition-fuel-tab-btn"]' },
    { slug: 'bodyforge-wellbeing', url: '/bodyweight/wellbeing', waitFor: '[data-testid="wellbeing-tab-btn"]' },
    {
      slug: 'bodyforge-checkin-modal',
      url: '/bodyweight/wellbeing',
      waitFor: '[data-testid="daily-checkin-btn"]',
      action: async (page) => {
        await page.locator('[data-testid="daily-checkin-btn"]').click();
        await page.waitForTimeout(400);
      },
    },
    { slug: 'chess-play', url: '/chess', waitFor: '[data-testid="side-white"], main' },
    {
      slug: 'chess-puzzles',
      url: '/chess',
      waitFor: 'button:has-text("Puzzles")',
      action: async (page) => {
        await page.locator('button:has-text("Puzzles")').first().click();
        await page.waitForTimeout(500);
      },
    },
    {
      slug: 'chess-learn',
      url: '/chess',
      waitFor: 'button:has-text("Learn")',
      action: async (page) => {
        await page.locator('button:has-text("Learn")').first().click();
        await page.waitForTimeout(500);
      },
    },
    {
      slug: 'chess-masters',
      url: '/chess',
      waitFor: '[data-testid="tab-masters"]',
      action: async (page) => {
        await page.locator('[data-testid="tab-masters"]').first().click();
        await page.waitForTimeout(450);
      },
    },
    {
      slug: 'chess-style',
      url: '/chess',
      waitFor: 'button:has-text("Style")',
      action: async (page) => {
        await page.locator('button:has-text("Style")').first().click();
        await page.waitForTimeout(450);
      },
    },
    {
      slug: 'chess-history',
      url: '/chess',
      waitFor: 'button:has-text("History")',
      action: async (page) => {
        await page.locator('button:has-text("History")').first().click();
        await page.waitForTimeout(450);
      },
    },
    {
      slug: 'chess-leaks',
      url: '/chess',
      waitFor: 'button:has-text("Leaks")',
      action: async (page) => {
        await page.locator('button:has-text("Leaks")').first().click();
        await page.waitForTimeout(450);
      },
    },
    {
      slug: 'chess-profile',
      url: '/chess',
      waitFor: 'button:has-text("Profile")',
      action: async (page) => {
        await page.locator('button:has-text("Profile")').first().click();
        await page.waitForTimeout(450);
      },
    },
    { slug: 'calendar', url: '/calendar', waitFor: '[data-testid="calendar-page"]' },
    {
      slug: 'calendar-event-modal',
      url: '/calendar',
      waitFor: '[data-testid="calendar-add-event-btn"]',
      action: async (page) => {
        await page.locator('[data-testid="calendar-add-event-btn"]').click();
        await page.waitForTimeout(350);
      },
    },
    { slug: 'settings', url: '/settings', waitFor: '[data-testid="voice-lab-card"], main' },
  ];
}

async function runDomAuditDetector(page, { checkBottomNavOverlap = true } = {}) {
  return await page.evaluate((doBottomCheck) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    function parseRgba(str) {
      const m = str && str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!m) return null;
      return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
    }
    function blend(fg, bg) {
      const a = fg.a;
      return {
        r: fg.r * a + bg.r * (1 - a),
        g: fg.g * a + bg.g * (1 - a),
        b: fg.b * a + bg.b * (1 - a),
        a: 1,
      };
    }
    function lum({ r, g, b }) {
      return [r, g, b]
        .map((c) => {
          const v = c / 255;
          return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        })
        .reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i], 0);
    }
    function contrast(c1, c2) {
      const l1 = lum(c1);
      const l2 = lum(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    function getEffectiveBg(el) {
      const isDark = document.documentElement.classList.contains('dark');
      let acc = isDark ? { r: 7, g: 10, b: 18, a: 1 } : { r: 248, g: 250, b: 252, a: 1 };
      const stack = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        stack.push(cur);
        cur = cur.parentElement;
      }
      stack.reverse();
      for (const node of stack) {
        const bg = parseRgba(getComputedStyle(node).backgroundColor);
        if (bg && bg.a > 0.01) acc = blend(bg, acc);
      }
      return acc;
    }
    function labelOf(el) {
      return (
        el.getAttribute('data-testid') ||
        el.getAttribute('aria-label') ||
        (el.innerText || el.getAttribute('placeholder') || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 40)
      );
    }
    function isVisible(el) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0.5 && r.height > 0.5;
    }

    // 1. Horizontal overflow
    const docOverflowPx = Math.max(0, Math.round(document.documentElement.scrollWidth - vw));
    const overflowingEls = [];
    for (const el of document.querySelectorAll('body *')) {
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 2) {
        // Ignore inside intentional scroll-x containers unless element itself overflows viewport without clipping
        let p = el.parentElement;
        let clippedByScroll = false;
        while (p && p !== document.body) {
          const ps = getComputedStyle(p);
          if (ps.overflowX === 'auto' || ps.overflowX === 'scroll' || ps.overflowX === 'hidden') {
            clippedByScroll = true;
            break;
          }
          p = p.parentElement;
        }
        if (!clippedByScroll && overflowingEls.length < 10) {
          overflowingEls.push({ el: labelOf(el), right: Math.round(r.right), vw });
        }
      }
    }

    // 2. Clipped tabs / truncated text / truncated inputs / squeezed headings
    const clippedTabStrips = [];
    for (const nav of document.querySelectorAll('[role="tablist"], nav')) {
      if (!isVisible(nav)) continue;
      if (nav.scrollWidth > nav.clientWidth + 4) {
        clippedTabStrips.push({
          el: labelOf(nav),
          scrollWidth: Math.round(nav.scrollWidth),
          clientWidth: Math.round(nav.clientWidth),
        });
      }
    }

    const truncatedTexts = [];
    for (const el of document.querySelectorAll('h1,h2,h3,h4,span,p,a,button,div')) {
      if (!isVisible(el)) continue;
      const st = getComputedStyle(el);
      if (el.classList.contains('truncate') || st.textOverflow === 'ellipsis') {
        if (el.scrollWidth > el.clientWidth + 2 && truncatedTexts.length < 15) {
          truncatedTexts.push({ el: labelOf(el), text: (el.innerText || '').trim().slice(0, 50) });
        }
      }
    }

    const truncatedInputs = [];
    for (const inp of document.querySelectorAll('input[placeholder]')) {
      if (!isVisible(inp)) continue;
      const ph = inp.getAttribute('placeholder') || '';
      const r = inp.getBoundingClientRect();
      if (ph.length * 6.8 > r.width - 36) {
        truncatedInputs.push({ el: labelOf(inp), placeholder: ph, width: Math.round(r.width) });
      }
    }

    const squeezedHeadings = [];
    for (const h of document.querySelectorAll('h1, h2, h3')) {
      if (!isVisible(h)) continue;
      const r = h.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(h).lineHeight) || parseFloat(getComputedStyle(h).fontSize) * 1.25;
      const lines = Math.round(r.height / lh);
      if (lines >= 3 && r.width < vw * 0.65) {
        squeezedHeadings.push({ el: labelOf(h), width: Math.round(r.width), lines });
      }
    }

    // 3. Touch targets < 44x44
    const smallTargets = [];
    let totalInteractive = 0;
    for (const el of document.querySelectorAll('a,button,input,select,textarea,[role="button"],[role="tab"]')) {
      if (!isVisible(el)) continue;
      totalInteractive += 1;
      const r = el.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5) {
        if (smallTargets.length < 15) {
          smallTargets.push({ el: labelOf(el), w: Math.round(r.width), h: Math.round(r.height) });
        }
      }
    }

    // 4. Typography < 12px & Contrast < 4.5:1 (normal) / 3.0:1 (large)
    const sub12Fonts = [];
    const contrastFailures = [];
    const aiJargonHits = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seenEls = new Set();
    let node;
    while ((node = walker.nextNode())) {
      const txt = (node.nodeValue || '').trim();
      if (!txt) continue;
      const el = node.parentElement;
      if (!el || seenEls.has(el) || !isVisible(el)) continue;
      seenEls.add(el);
      const st = getComputedStyle(el);
      const fsPx = parseFloat(st.fontSize) || 14;
      if (fsPx < 11.9 && sub12Fonts.length < 15) {
        sub12Fonts.push({ el: labelOf(el), px: Number(fsPx.toFixed(1)), sample: txt.slice(0, 32) });
      }
      const fg = parseRgba(st.color);
      if (fg && fg.a > 0.2) {
        const bg = getEffectiveBg(el);
        const effFg = blend(fg, bg);
        const ratio = contrast(effFg, bg);
        const isBold = parseInt(st.fontWeight, 10) >= 700;
        const threshold = fsPx >= 24 || (fsPx >= 18.66 && isBold) ? 3.0 : 4.5;
        if (ratio < threshold && contrastFailures.length < 15) {
          contrastFailures.push({
            el: labelOf(el),
            ratio: Number(ratio.toFixed(2)),
            threshold,
            px: Number(fsPx.toFixed(1)),
            sample: txt.slice(0, 32),
          });
        }
      }
      if (/\/\/|MODULE\s+0|DAG|XP Ledger|SAFETY PROTOCOL/i.test(txt) && aiJargonHits.length < 10) {
        aiJargonHits.push(txt.slice(0, 50));
      }
    }

    // 5. Overlay intersections (floating/absolute/fixed vs floating & bottom nav vs last content at bottom scroll)
    const overlayOverlaps = [];
    const floaters = [];
    for (const el of document.querySelectorAll('body *')) {
      if (!isVisible(el)) continue;
      const st = getComputedStyle(el);
      if (st.position === 'fixed' || st.position === 'absolute') {
        const tid = el.getAttribute('data-testid') || '';
        const cls = typeof el.className === 'string' ? el.className : '';
        if (
          /route-metrics-hud|gps-status-pill|cardio-coarse-gps-advisory|mobile-bottom-nav/.test(tid) ||
          /maplibregl-ctrl-top-right|maplibregl-ctrl-bottom-right|maplibregl-ctrl-group|maplibregl-ctrl-attrib/.test(cls)
        ) {
          floaters.push({ label: tid || cls.split(' ')[0], r: el.getBoundingClientRect() });
        }
      }
    }
    for (let i = 0; i < floaters.length; i += 1) {
      for (let j = i + 1; j < floaters.length; j += 1) {
        const a = floaters[i].r;
        const b = floaters[j].r;
        const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        if (ix * iy > 16) {
          overlayOverlaps.push({ a: floaters[i].label, b: floaters[j].label, area: Math.round(ix * iy) });
        }
      }
    }

    let bottomNavOverlap = null;
    if (doBottomCheck) {
      const bnav = document.querySelector('[data-testid="mobile-bottom-nav"]');
      if (bnav && isVisible(bnav)) {
        window.scrollTo(0, document.documentElement.scrollHeight);
        const navRect = bnav.getBoundingClientRect();
        const mainEl = document.querySelector('main');
        const mainStyle = mainEl ? getComputedStyle(mainEl) : null;
        const padBottom = mainStyle ? parseFloat(mainStyle.paddingBottom) || 0 : 0;
        // Check if any interactive element in main overlaps navRect while sitting near page bottom
        const occluded = [];
        if (mainEl) {
          for (const el of mainEl.querySelectorAll('button, a, input, select, textarea, h2, h3, p')) {
            if (!isVisible(el)) continue;
            const r = el.getBoundingClientRect();
            const ix = Math.max(0, Math.min(r.right, navRect.right) - Math.max(r.left, navRect.left));
            const iy = Math.max(0, Math.min(r.bottom, navRect.bottom) - Math.max(r.top, navRect.top));
            if (ix > 4 && iy > 4 && r.bottom <= vh + 2 && r.top >= navRect.top - 4) {
              occluded.push({ el: labelOf(el), overlapY: Math.round(iy) });
            }
          }
        }
        window.scrollTo(0, 0);
        if (occluded.length || padBottom < 56) {
          bottomNavOverlap = { navHeight: Math.round(navRect.height), mainPaddingBottom: Math.round(padBottom), occluded: occluded.slice(0, 5) };
        }
      }
    }

    return {
      docOverflowPx,
      overflowingEls,
      clippedTabStrips,
      truncatedTexts,
      truncatedInputs,
      squeezedHeadings,
      totalInteractive,
      smallTargetCount: smallTargets.length,
      smallTargetsSample: smallTargets,
      sub12FontCount: sub12Fonts.length,
      sub12FontsSample: sub12Fonts,
      contrastFailureCount: contrastFailures.length,
      contrastFailuresSample: contrastFailures,
      aiJargonHits,
      overlayOverlaps,
      bottomNavOverlap,
    };
  }, checkBottomNavOverlap);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(METRICS_PATH), { recursive: true });

  console.log('[D1] Ensuring dedicated non-destructive audit user & fixtures...');
  const cookieHeader = await ensureAuditUserAndSeed();
  const cookiePairs = cookieHeader
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((pair) => {
      const idx = pair.indexOf('=');
      return idx > 0 ? { name: pair.slice(0, idx), value: pair.slice(idx + 1), url: API_URL } : null;
    })
    .filter(Boolean);

  const browser = await chromium.launch({ headless: true });
  const screens = buildScreens();
  const allResults = [];

  // Process all 5 viewports in parallel contexts for speed
  await Promise.all(
    VIEWPORTS.map(async (vp) => {
      const vpDir = path.join(OUT_DIR, vp.key);
      fs.mkdirSync(vpDir, { recursive: true });

      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        geolocation: { latitude: 6.4474, longitude: 3.4723, accuracy: 160 },
        permissions: ['geolocation'],
      });
      if (cookiePairs.length) {
        await context.addCookies(
          cookiePairs.map((c) => ({ name: c.name, value: c.value, domain: 'localhost', path: '/' }))
        );
      }

      const authedPage = await context.newPage();
      const publicContext = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
      });
      const publicPage = await publicContext.newPage();

      // Suppress speechSynthesis popups/delays
      const silenceAudio = () => {
        if (window.speechSynthesis) {
          window.speechSynthesis.speak = () => {};
          window.speechSynthesis.cancel = () => {};
        }
      };
      await authedPage.addInitScript(silenceAudio);
      await publicPage.addInitScript(silenceAudio);

      for (const sc of screens) {
        const page = sc.publicOnly ? publicPage : authedPage;
        try {
          await page.goto(`${BASE_URL}${sc.url}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
          if (sc.waitFor) {
            await page.waitForSelector(sc.waitFor, { timeout: 12000 }).catch(() => {});
          }
          await page.waitForTimeout(350);
          if (sc.action) {
            await sc.action(page);
          }

          for (const theme of THEMES) {
            await page.evaluate((t) => {
              document.documentElement.classList.toggle('dark', t === 'dark');
              localStorage.setItem('theme', t);
            }, theme);
            await page.waitForTimeout(180);

            const shotPath = path.join(vpDir, `${theme}-${sc.slug}.png`);
            await page.screenshot({ path: shotPath, fullPage: false });

            const metrics = await runDomAuditDetector(page, { checkBottomNavOverlap: vp.isMobile });
            allResults.push({
              viewport: vp.key,
              theme,
              slug: sc.slug,
              screenshot: path.relative(process.cwd(), shotPath).replace(/\\/g, '/'),
              ...metrics,
            });
          }
        } catch (err) {
          allResults.push({
            viewport: vp.key,
            theme: 'dark',
            slug: sc.slug,
            error: err.message,
          });
        }
      }

      await context.close();
      await publicContext.close();
      console.log(`[D1] Finished viewport ${vp.key} (${screens.length} screens × 2 themes)`);
    })
  );

  await browser.close();

  const summary = {
    generatedAt: new Date().toISOString(),
    viewports: VIEWPORTS.map((v) => v.key),
    themes: THEMES,
    totalScreens: screens.length,
    totalAuditedViews: allResults.length,
    totals: {
      withOverflow: allResults.filter((r) => (r.docOverflowPx || 0) > 0 || (r.overflowingEls?.length || 0) > 0).length,
      withClippedTabs: allResults.filter((r) => (r.clippedTabStrips?.length || 0) > 0).length,
      withSmallTargets: allResults.filter((r) => (r.smallTargetCount || 0) > 0).length,
      withSub12Fonts: allResults.filter((r) => (r.sub12FontCount || 0) > 0).length,
      withContrastFailures: allResults.filter((r) => (r.contrastFailureCount || 0) > 0).length,
      withAiJargon: allResults.filter((r) => (r.aiJargonHits?.length || 0) > 0).length,
      withOverlayOverlaps: allResults.filter((r) => (r.overlayOverlaps?.length || 0) > 0).length,
      withBottomNavIssue: allResults.filter((r) => Boolean(r.bottomNavOverlap)).length,
    },
    results: allResults,
  };

  fs.writeFileSync(METRICS_PATH, JSON.stringify(summary, null, 2));
  console.log('[D1] Audit summary:', JSON.stringify(summary.totals, null, 2));
}

main().catch((err) => {
  console.error('[D1] Fatal error:', err);
  process.exit(1);
});
