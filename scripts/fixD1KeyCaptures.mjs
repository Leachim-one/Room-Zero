import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:5174';
const API_URL = 'http://localhost:5000/api/v1';
const AUDIT_USER = { email: 'ui.audit.d1@roomzero.local', password: 'AuditPassword123!' };
const VIEWPORTS = [
  { key: '360x740', width: 360, height: 740, isMobile: true },
  { key: '390x844', width: 390, height: 844, isMobile: true },
  { key: '430x932', width: 430, height: 932, isMobile: true },
  { key: '768x1024', width: 768, height: 1024, isMobile: false },
  { key: '1440x900', width: 1440, height: 900, isMobile: false },
];

const ROUTE_DATA = {
  routeId: 'audit_loop_42',
  mode: 'loop',
  targetMeters: 3000,
  distanceMeters: 3020,
  distanceKm: 3.02,
  tolerancePercent: 1,
  estimatedDurationSec: 1208,
  provider: 'valhalla-pedestrian',
  seed: 42,
  geometry: {
    type: 'LineString',
    coordinates: [
      [3.4723, 6.4474],
      [3.4741, 6.4508],
      [3.4785, 6.4525],
      [3.4812, 6.4494],
      [3.4790, 6.4459],
      [3.4746, 6.4455],
      [3.4723, 6.4474],
    ],
  },
  bbox: [3.4723, 6.4455, 3.4812, 6.4525],
  metrics: { backtrackingRatio: 0.04, turnCount: 6, pavedPercent: 94 },
};

async function main() {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(AUDIT_USER),
  });
  const rawCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
  const cookies = rawCookies
    .map((c) => c.split(';')[0])
    .filter(Boolean)
    .map((nv) => {
      const idx = nv.indexOf('=');
      return idx > 0 ? { name: nv.slice(0, idx), value: nv.slice(idx + 1), domain: 'localhost', path: '/' } : null;
    })
    .filter(Boolean);

  const browser = await chromium.launch({ headless: true });
  let cardioCollision390 = null;
  let dictationMetrics390 = null;
  let skillTreeMetrics390 = null;

  await Promise.all(
    VIEWPORTS.map(async (vp) => {
      const vpDir = path.resolve('design-previews/before', vp.key);
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        geolocation: { latitude: 6.4474, longitude: 3.4723, accuracy: 160 },
        permissions: ['geolocation'],
      });
      await ctx.addCookies(cookies);
      const page = await ctx.newPage();
      await page.addInitScript(() => {
        if (window.speechSynthesis) {
          window.speechSynthesis.speak = () => {};
          window.speechSynthesis.cancel = () => {};
        }
      });

      const snap = async (slug) => {
        for (const theme of ['dark', 'light']) {
          await page.evaluate((t) => {
            document.documentElement.classList.toggle('dark', t === 'dark');
            localStorage.setItem('theme', t);
          }, theme);
          await page.waitForTimeout(180);
          await page.screenshot({ path: path.join(vpDir, `${theme}-${slug}.png`) });
        }
      };

      // 1. Cardio active route + 160m coarse GPS overlays (O4) + Safety card (O5)
      await page.route('**/api/v1/cardio/routes/generate*', (r) =>
        r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: ROUTE_DATA }) })
      );
      await page.goto(`${BASE_URL}/bodyweight/cardio`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="cardio-shell-container"]', { timeout: 15000 });
      await page.evaluate(() => {
        localStorage.removeItem('cardio_safety_dismissed');
        navigator.geolocation.getCurrentPosition = (ok) =>
          ok({ coords: { latitude: 6.4474, longitude: 3.4723, accuracy: 160 }, timestamp: Date.now() });
        navigator.geolocation.watchPosition = (ok) => {
          ok({ coords: { latitude: 6.4474, longitude: 3.4723, accuracy: 160 }, timestamp: Date.now() });
          return 7;
        };
      });
      if (await page.locator('[data-testid="cardio-request-location-btn"]').count()) {
        await page.locator('[data-testid="cardio-request-location-btn"]').click();
        await page.waitForTimeout(450);
      }
      if (await page.locator('[data-testid="cardio-generate-route-btn"]').count()) {
        await page.locator('[data-testid="cardio-generate-route-btn"]').click();
      }
      await page.waitForSelector('[data-testid="route-metrics-hud"]', { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(900);
      await page.locator('[data-testid="cardio-vector-map-root"]').scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(250);
      await snap('bodyforge-cardio-locking-route');

      if (vp.key === '390x844') {
        cardioCollision390 = await page.evaluate(() => {
          const mapRoot = document.querySelector('[data-testid="cardio-vector-map-root"]');
          if (!mapRoot) return null;
          const mapRect = mapRoot.getBoundingClientRect();
          const sels = [
            ['route-metrics-hud', '[data-testid="route-metrics-hud"]'],
            ['cardio-route-scrub-bar', '[data-testid="cardio-route-scrub-bar"]'],
            ['gps-status-pill', '[data-testid="gps-status-pill"]'],
            ['cardio-coarse-gps-advisory', '[data-testid="cardio-coarse-gps-advisory"]'],
            ['right-controls', '[data-testid="cardio-recenter-btn"]', true],
            ['attribution', 'a[href*="openfreemap"]', true],
          ];
          const boxes = sels
            .map(([name, sel, parent]) => {
              const el = mapRoot.querySelector(sel);
              if (!el) return null;
              const target = parent ? el.parentElement : el;
              const r = target.getBoundingClientRect();
              return { name, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) };
            })
            .filter(Boolean);
          const overlaps = [];
          for (let i = 0; i < boxes.length; i += 1) {
            for (let j = i + 1; j < boxes.length; j += 1) {
              const a = boxes[i], b = boxes[j];
              const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x));
              const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y));
              if (ix * iy > 0) overlaps.push({ a: a.name, b: b.name, overlapW: ix, overlapH: iy, areaPx: ix * iy });
            }
          }
          const safetyEl = document.querySelector('[data-testid="cardio-safety-card"]');
          const safetyH3 = safetyEl?.querySelector('h3');
          let safetyMetrics = null;
          if (safetyH3) {
            const sr = safetyH3.getBoundingClientRect();
            const lh = parseFloat(getComputedStyle(safetyH3).lineHeight) || 20;
            safetyMetrics = { width: Math.round(sr.width), height: Math.round(sr.height), approxLines: Math.round(sr.height / lh) };
          }
          return {
            mapBox: { w: Math.round(mapRect.width), h: Math.round(mapRect.height) },
            boxes,
            overlaps,
            safetyHeader: safetyMetrics,
          };
        });
      }

      // Road Safety card view (O5)
      const safety = page.locator('[data-testid="cardio-safety-card"]');
      if (await safety.count()) {
        await safety.scrollIntoViewIfNeeded();
        await page.waitForTimeout(250);
        await snap('bodyforge-cardio-safety');
      }
      await page.unroute('**/api/v1/cardio/routes/generate*').catch(() => {});

      // 2. Skill Tree Ladders & Tree (O2)
      await page.goto(`${BASE_URL}/bodyweight/skills?view=ladders`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="skill-tree-view-ladders"]', { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(450);
      await page.locator('[data-testid="skill-tree-page"]').scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(250);
      await snap('bodyforge-skills-ladders');
      if (vp.key === '390x844') {
        skillTreeMetrics390 = await page.evaluate(() => {
          const backBtn = document.querySelector('[data-testid="skill-tree-back-btn"]');
          const h2 = document.querySelector('[data-testid="skill-tree-page"] h2');
          const tabs = [...document.querySelectorAll('[data-testid^="skill-tree-view-"]')].map((b) => ({
            text: b.innerText.trim(),
            w: Math.round(b.getBoundingClientRect().width),
            h: Math.round(b.getBoundingClientRect().height),
          }));
          const hr = h2?.getBoundingClientRect();
          const lh = h2 ? parseFloat(getComputedStyle(h2).lineHeight) || 24 : 24;
          return {
            backBtn: backBtn ? { w: Math.round(backBtn.getBoundingClientRect().width), h: Math.round(backBtn.getBoundingClientRect().height) } : null,
            heading: hr ? { width: Math.round(hr.width), height: Math.round(hr.height), approxLines: Math.round(hr.height / lh) } : null,
            tabs,
          };
        });
      }
      if (await page.locator('[data-testid="skill-tree-view-tree"]').count()) {
        await page.locator('[data-testid="skill-tree-view-tree"]').click();
        await page.waitForTimeout(450);
        await snap('bodyforge-skills-tree');
      }

      // 3. French Dictation Story & Sentence loaded state (O6)
      await page.goto(`${BASE_URL}/languages?lang=fr&mode=dictation`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('textarea', { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(450);
      await page.locator('h3').first().scrollIntoViewIfNeeded().catch(() => {});
      await snap('languages-french-dictation-story');
      if (vp.key === '390x844') {
        dictationMetrics390 = await page.evaluate(() => {
          const btns = [...document.querySelectorAll('button')];
          const accents = btns
            .filter((b) => /^[éèêàâçôûùîïœ]$/.test(b.innerText.trim()))
            .map((b) => {
              const r = b.getBoundingClientRect();
              return { char: b.innerText.trim(), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
            });
          const rowYs = [...new Set(accents.map((a) => a.y))];
          const audioBtns = btns
            .filter((b) => /Play Normal|Play Slow|Stop/i.test(b.innerText))
            .map((b) => {
              const r = b.getBoundingClientRect();
              return { label: b.innerText.trim(), w: Math.round(r.width), h: Math.round(r.height) };
            });
          const lvlBtns = btns
            .filter((b) => /^L[1-5]$/.test(b.innerText.trim()))
            .map((b) => ({ label: b.innerText.trim(), w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }));
          return { accentRowCount: rowYs.length, accentsPerRow: rowYs.map((y) => accents.filter((a) => a.y === y).length), accentKeySize: accents[0] ? `${accents[0].w}x${accents[0].h}` : null, audioBtns, lvlBtns };
        });
      }
      const sentBtn = page.locator('button:has-text("Sentence")').first();
      if (await sentBtn.count()) {
        await sentBtn.click();
        await page.waitForTimeout(450);
        await snap('languages-french-dictation-sentence');
      }

      // 4. Catalogue cards scrolled view (O3 blank box on dark)
      await page.goto(`${BASE_URL}/bodyweight/catalogue`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#catalogue-grid-container', { timeout: 15000 }).catch(() => {});
      await page.locator('[data-testid="catalogue-search-input"]').scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(300);
      await snap('bodyforge-catalogue');

      await ctx.close();
    })
  );

  await browser.close();
  const detailPath = path.resolve('reports/d1-key-measurements.json');
  fs.writeFileSync(
    detailPath,
    JSON.stringify({ cardioCollision390, dictationMetrics390, skillTreeMetrics390 }, null, 2)
  );
  console.log(JSON.stringify({ cardioCollision390, dictationMetrics390, skillTreeMetrics390 }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
