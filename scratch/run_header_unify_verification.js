import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_unify_profile');

if (!fs.existsSync(CHROME_PROFILE)) {
  fs.mkdirSync(CHROME_PROFILE, { recursive: true });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 1;
    this.callbacks = new Map();
    this.eventListeners = new Map();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(e);
      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && this.callbacks.has(msg.id)) {
          const cb = this.callbacks.get(msg.id);
          this.callbacks.delete(msg.id);
          if (msg.error) cb.reject(new Error(msg.error.message));
          else cb.resolve(msg.result);
        } else if (msg.method) {
          const listeners = this.eventListeners.get(msg.method) || [];
          for (const fn of listeners) fn(msg.params);
        }
      };
    });
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const msgId = this.id++;
      this.callbacks.set(msgId, { resolve, reject });
      this.ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  on(event, fn) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event).push(fn);
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

async function sleep(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

async function waitForHeader(client) {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await client.send('Runtime.evaluate', {
        expression: '!!(document.querySelector(\'[data-testid="app-header"]\') || document.querySelector(\'header\'))',
        returnByValue: true,
      });
      if (res.result?.value) return true;
    } catch (e) {}
    await sleep(250);
  }
  const debug = await client.send('Runtime.evaluate', {
    expression: '({ url: window.location.href, title: document.title, bodySnippet: document.body.innerText.slice(0, 300) })',
    returnByValue: true,
  });
  console.error('[waitForHeader Failed Debug]', debug.result?.value);
  throw new Error('Timeout waiting for app-header in DOM!');
}

async function navigateTo(client, path) {
  await client.send('Runtime.evaluate', {
    expression: `
      (() => {
        // Try clicking desktop nav link first, then mobile nav link, or pushState
        const links = Array.from(document.querySelectorAll('a[href="${path}"]'));
        if (links.length > 0) {
          links[0].click();
        } else {
          window.history.pushState({}, '', '${path}');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
      })()
    `,
  });
  await waitForHeader(client);
  await sleep(400);
}

async function captureScreenshot(client, filename, clip = null) {
  const params = { format: 'png' };
  if (clip) params.clip = clip;
  const result = await client.send('Page.captureScreenshot', params);
  const filePath = path.join(ARTIFACT_DIR, filename);
  fs.writeFileSync(filePath, Buffer.from(result.data, 'base64'));
  console.log(`[Screenshot Captured] ${filename}`);
  return filePath;
}

const MEASURE_HEADER_EXPR = `
(() => {
  const toRect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      x: Math.round(r.x),
      y: Math.round(r.y),
      width: Math.round(r.width),
      height: Math.round(r.height)
    };
  };

  const header = document.querySelector('[data-testid="app-header"]') || document.querySelector('header');
  const inner = document.querySelector('[data-testid="header-inner"]') || (header ? header.querySelector('div') : null);
  const logo = document.querySelector('[data-testid="header-logo"]');
  const logoR0 = logo ? logo.querySelector('div:first-child') : null;
  const logoText = logo ? logo.querySelector('div:nth-child(2)') : null;
  const nav = document.querySelector('[data-testid="header-nav"]') || (header ? header.querySelector('nav') : null);

  const navItems = {};
  if (nav) {
    const links = Array.from(nav.querySelectorAll('a'));
    for (const a of links) {
      const href = a.getAttribute('href') || a.innerText.trim();
      navItems[href] = toRect(a);
    }
  }

  const userChip = document.querySelector('[data-testid="user-chip"]');
  const themeToggle = document.querySelector('[data-testid="theme-toggle"]') || document.querySelector('button[aria-label="Toggle theme"]');
  const settingsBtn = document.querySelector('[data-testid="btn-settings"]') || document.querySelector('a[href="/settings"]');
  const logoutBtn = document.querySelector('[data-testid="btn-logout"]') || document.querySelector('button[aria-label="Logout"]');

  const navR = nav ? nav.getBoundingClientRect() : null;
  const chipR = userChip ? userChip.getBoundingClientRect() : null;
  const navCollides = (navR && chipR && window.getComputedStyle(userChip).display !== 'none' && window.getComputedStyle(nav).display !== 'none')
    ? (navR.right > chipR.left)
    : false;

  return {
    header: toRect(header),
    inner: toRect(inner),
    logo: toRect(logo),
    logoR0: toRect(logoR0),
    logoText: toRect(logoText),
    nav: toRect(nav),
    navItems,
    userChip: toRect(userChip),
    themeToggle: toRect(themeToggle),
    settingsBtn: toRect(settingsBtn),
    logoutBtn: toRect(logoutBtn),
    logoWrapped: logoText ? (logoText.getBoundingClientRect().height > 45) : false,
    navRight: navR ? Math.round(navR.right) : 0,
    chipLeft: chipR ? Math.round(chipR.left) : 0,
    navCollides,
    headerClasses: inner ? inner.className : '',
  };
})()
`;

async function main() {
  console.log('=== HEADER-UNIFY Automated Verification & Bounding Box Comparator ===');

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9222',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--no-sandbox',
    '--window-size=1920,1080',
  ]);

  await sleep(2500);

  // Connect DB and register user
  const { connectDB } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/config/db.js');
  await connectDB();
  const { registerUser } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/auth.service.js');

  const email = `header_unify_${Date.now()}@roomzero.io`;
  await registerUser({
    name: 'Precision Scholar',
    email,
    password: 'Password123!',
    timezone: 'Africa/Lagos',
  });
  console.log('Registered user:', email);

  try {
    const newTargetRes = await fetch('http://localhost:9222/json/new?about:blank', { method: 'PUT' });
    const target = await newTargetRes.json();
    const client = new CDPClient(target.webSocketDebuggerUrl);
    await client.connect();

    await client.send('Page.enable');
    await client.send('Runtime.enable');

    const consoleErrors = [];
    client.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        const text = params.args.map((a) => a.value || JSON.stringify(a)).join(' ');
        if (!text.includes('AudioContext') && !text.includes('favicon')) {
          consoleErrors.push(text);
          console.error('[Console Error]', text);
        }
      }
    });

    // Login via UI
    await client.send('Page.navigate', { url: 'http://localhost:5173/login' });
    await sleep(2000);

    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const emailInput = document.querySelector('input[type="email"]');
          const passInput = document.querySelector('input[type="password"]');
          if (emailInput && passInput) {
            const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
            nativeSetter.call(emailInput, ${JSON.stringify(email)});
            emailInput.dispatchEvent(new Event('input', { bubbles: true }));
            emailInput.dispatchEvent(new Event('change', { bubbles: true }));
            nativeSetter.call(passInput, 'Password123!');
            passInput.dispatchEvent(new Event('input', { bubbles: true }));
            passInput.dispatchEvent(new Event('change', { bubbles: true }));
            document.querySelector('form')?.requestSubmit();
          }
        })()
      `,
    });

    for (let i = 0; i < 20; i++) {
      await sleep(500);
      const cur = await client.send('Runtime.evaluate', {
        expression: 'window.location.pathname',
        returnByValue: true,
      });
      if (cur.result.value !== '/login') break;
    }

    const testRoutes = [
      { name: 'Dashboard', path: '/' },
      { name: 'CS Track', path: '/cs' },
      { name: 'Drills', path: '/drills' },
      { name: 'Languages', path: '/languages' },
      { name: 'Body Forge', path: '/bodyweight' },
      { name: 'Chess Lab (Play)', path: '/chess' },
      { name: 'Writing', path: '/writing' },
      { name: 'Stats', path: '/stats' },
      { name: 'Settings', path: '/settings' },
    ];

    const viewports = [
      { width: 1920, height: 1080, name: '1920x1080', mobile: false },
      { width: 1440, height: 900, name: '1440x900', mobile: false },
      { width: 1366, height: 768, name: '1366x768', mobile: false },
      { width: 1280, height: 800, name: '1280x800', mobile: false },
      { width: 1100, height: 800, name: '1100x800', mobile: false },
      { width: 1024, height: 768, name: '1024x768', mobile: false },
      { width: 820, height: 1180, name: '820x1180', mobile: false },
      { width: 390, height: 844, name: '390x844', mobile: true },
      { width: 360, height: 740, name: '360x740', mobile: true },
    ];

    const themes = ['dark', 'light'];

    for (const theme of themes) {
      console.log(`\n========================================`);
      console.log(`TESTING THEME: ${theme.toUpperCase()}`);
      console.log(`========================================`);

      // Set theme on html class
      await client.send('Runtime.evaluate', {
        expression: `
          (() => {
            if (${theme === 'dark'}) {
              document.documentElement.classList.add('dark');
            } else {
              document.documentElement.classList.remove('dark');
            }
          })()
        `,
      });

      for (const vp of viewports) {
        console.log(`\n--- Viewport: ${vp.name} (${theme}) ---`);
        await client.send('Emulation.setDeviceMetricsOverride', {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: vp.mobile ? 2 : 1,
          mobile: vp.mobile,
        });
        await sleep(400);

        // 1. Visit reference route /chess
        await navigateTo(client, '/chess');

        const refRes = await client.send('Runtime.evaluate', {
          expression: MEASURE_HEADER_EXPR,
          returnByValue: true,
        });
        const ref = refRes.result.value;

        if (!ref.header || !ref.inner) {
          throw new Error(`Failed to read header on reference route /chess at ${vp.name}!`);
        }

        console.log(`[Reference /chess] header height: ${ref.header.height}px, inner: width=${ref.inner.width}px x=${ref.inner.x}px, logo: width=${ref.logo.width}px wrapped=${ref.logoWrapped}, navRight=${ref.navRight} chipLeft=${ref.chipLeft}`);

        if (ref.logoWrapped) {
          throw new Error(`Logo is wrapped on reference route /chess at ${vp.name}!`);
        }
        if (ref.navCollides) {
          throw new Error(`FAIL: Nav collided with user chip on reference /chess at ${vp.name}! (navRight=${ref.navRight} > chipLeft=${ref.chipLeft})`);
        }

        // 2. Visit every other route and compare bounding boxes against /chess
        for (const route of testRoutes) {
          await navigateTo(client, route.path);

          const actualRes = await client.send('Runtime.evaluate', {
            expression: MEASURE_HEADER_EXPR,
            returnByValue: true,
          });
          const actual = actualRes.result.value;

          if (!actual.header || !actual.inner) {
            throw new Error(`Failed to find header on ${route.name} (${route.path}) at ${vp.name}!`);
          }

          if (actual.logoWrapped) {
            throw new Error(`FAIL: Logo wrapped on route ${route.name} (${route.path}) at ${vp.name}!`);
          }
          if (actual.navCollides) {
            throw new Error(`FAIL: Nav collided with user chip on ${route.name} (${route.path}) at ${vp.name}!`);
          }

          // Compare Header bounding box
          assertDiff(`${route.name} vs Chess -> header.height`, actual.header.height, ref.header.height, 1);
          assertDiff(`${route.name} vs Chess -> header.width`, actual.header.width, ref.header.width, 1);
          assertDiff(`${route.name} vs Chess -> header.y`, actual.header.y, ref.header.y, 1);

          // Compare Inner container bounding box
          assertDiff(`${route.name} vs Chess -> inner.x`, actual.inner.x, ref.inner.x, 1);
          assertDiff(`${route.name} vs Chess -> inner.width`, actual.inner.width, ref.inner.width, 1);
          assertDiff(`${route.name} vs Chess -> inner.height`, actual.inner.height, ref.inner.height, 1);

          // Compare Logo bounding box
          assertDiff(`${route.name} vs Chess -> logo.x`, actual.logo.x, ref.logo.x, 1);
          assertDiff(`${route.name} vs Chess -> logo.y`, actual.logo.y, ref.logo.y, 1);
          assertDiff(`${route.name} vs Chess -> logo.width`, actual.logo.width, ref.logo.width, 1);
          assertDiff(`${route.name} vs Chess -> logo.height`, actual.logo.height, ref.logo.height, 1);

          // Compare User Chip (if visible at this viewport)
          if (ref.userChip && actual.userChip) {
            assertDiff(`${route.name} vs Chess -> userChip.x`, actual.userChip.x, ref.userChip.x, 1);
            assertDiff(`${route.name} vs Chess -> userChip.y`, actual.userChip.y, ref.userChip.y, 1);
            assertDiff(`${route.name} vs Chess -> userChip.height`, actual.userChip.height, ref.userChip.height, 1);
          }

          // Compare Action buttons (Theme, Settings, Logout)
          assertDiff(`${route.name} vs Chess -> themeToggle.x`, actual.themeToggle.x, ref.themeToggle.x, 1);
          assertDiff(`${route.name} vs Chess -> themeToggle.y`, actual.themeToggle.y, ref.themeToggle.y, 1);

          assertDiff(`${route.name} vs Chess -> settingsBtn.x`, actual.settingsBtn.x, ref.settingsBtn.x, 1);
          assertDiff(`${route.name} vs Chess -> settingsBtn.y`, actual.settingsBtn.y, ref.settingsBtn.y, 1);

          assertDiff(`${route.name} vs Chess -> logoutBtn.x`, actual.logoutBtn.x, ref.logoutBtn.x, 1);
          assertDiff(`${route.name} vs Chess -> logoutBtn.y`, actual.logoutBtn.y, ref.logoutBtn.y, 1);

          // Compare Nav item positions (except active state width difference)
          if (!vp.mobile && ref.nav && actual.nav) {
            assertDiff(`${route.name} vs Chess -> nav.x`, actual.nav.x, ref.nav.x, 1);
            assertDiff(`${route.name} vs Chess -> nav.y`, actual.nav.y, ref.nav.y, 1);
          }

          process.stdout.write(`✔ ${route.name.padEnd(18)} MATCHES CHESS EXACTLY (<= 1px)\n`);
        }
      }
    }

    // ─────────────────────────────────────────────────────────────
    // TEST 3: Chess Lab Sub-Tabs Check
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Testing Chess Lab Sub-Tabs ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(400);

    // Make sure we are on /chess and get reference
    await navigateTo(client, '/chess');
    const chessRefRes = await client.send('Runtime.evaluate', {
      expression: MEASURE_HEADER_EXPR,
      returnByValue: true,
    });
    const chessRef = chessRefRes.result.value;

    const chessSubTabs = ['puzzles', 'learn', 'style', 'history', 'leaks', 'profile'];
    for (const tab of chessSubTabs) {
      await client.send('Runtime.evaluate', {
        expression: `
          (() => {
            const btns = Array.from(document.querySelectorAll('.chess-tab-btn'));
            const btn = btns.find(b => b.innerText.toLowerCase().includes('${tab}'));
            if (btn) btn.click();
          })()
        `,
      });
      await sleep(400);

      const tabRes = await client.send('Runtime.evaluate', {
        expression: MEASURE_HEADER_EXPR,
        returnByValue: true,
      });
      const tabData = tabRes.result.value;
      if (tabData.logoWrapped) {
        throw new Error(`Logo wrapped on Chess sub-tab ${tab}!`);
      }
      assertDiff(`Chess tab ${tab} -> inner.x`, tabData.inner.x, chessRef.inner.x, 1);
      assertDiff(`Chess tab ${tab} -> logo.x`, tabData.logo.x, chessRef.logo.x, 1);
      console.log(`✔ Chess Sub-Tab: ${tab.padEnd(10)} matches unified header`);
    }

    // ─────────────────────────────────────────────────────────────
    // TEST 4: Capture AFTER screenshots for Body Forge, Stats, Chess
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Capturing AFTER Screenshots at 1440x900 (Dark) ---');
    await client.send('Runtime.evaluate', {
      expression: `document.documentElement.classList.add('dark');`,
    });

    await navigateTo(client, '/bodyweight');
    await captureScreenshot(client, 'header_after_body_forge.png', { x: 0, y: 0, width: 1440, height: 100, scale: 1 });

    await navigateTo(client, '/stats');
    await captureScreenshot(client, 'header_after_stats.png', { x: 0, y: 0, width: 1440, height: 100, scale: 1 });

    await navigateTo(client, '/chess');
    await captureScreenshot(client, 'header_after_chess.png', { x: 0, y: 0, width: 1440, height: 100, scale: 1 });

    // Capture Mobile Header (390x844)
    console.log('\n--- Capturing Mobile Screenshots at 390x844 (Dark) ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(400);
    await captureScreenshot(client, 'header_mobile_390x844.png', { x: 0, y: 0, width: 390, height: 120, scale: 2 });

    await navigateTo(client, '/bodyweight');
    await captureScreenshot(client, 'header_after_body_forge_mobile.png', { x: 0, y: 0, width: 390, height: 120, scale: 2 });

    await navigateTo(client, '/stats');
    await captureScreenshot(client, 'header_after_stats_mobile.png', { x: 0, y: 0, width: 390, height: 120, scale: 2 });

    // ─────────────────────────────────────────────────────────────
    // TEST 5: Rapid Tab Switching Flicker & Shift Test
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Testing Rapid Tab Switching (Flicker & Zero Shift) ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(300);

    const switchRoutes = ['/', '/cs', '/drills', '/languages', '/bodyweight', '/chess', '/writing', '/stats', '/settings'];
    const positions = [];

    for (const r of switchRoutes) {
      await navigateTo(client, r);
      const res = await client.send('Runtime.evaluate', {
        expression: `
          (() => {
            const h = document.querySelector('[data-testid="app-header"]') || document.querySelector('header');
            const inner = document.querySelector('[data-testid="header-inner"]') || (h ? h.querySelector('div') : null);
            const logo = document.querySelector('[data-testid="header-logo"]');
            const rH = h?.getBoundingClientRect();
            const rI = inner?.getBoundingClientRect();
            const rL = logo?.getBoundingClientRect();
            return {
              route: '${r}',
              headerY: rH?.y,
              headerHeight: rH?.height,
              innerX: rI?.x,
              innerWidth: rI?.width,
              logoX: rL?.x,
            };
          })()
        `,
        returnByValue: true,
      });
      positions.push(res.result.value);
    }

    console.log('Rapid Switch Positions:');
    const first = positions[0];
    for (const p of positions) {
      console.log(`  ${p.route.padEnd(12)} -> headerY=${p.headerY} hHeight=${p.headerHeight} innerX=${p.innerX} logoX=${p.logoX}`);
      assertDiff(`Rapid switch ${p.route} headerY`, p.headerY, first.headerY, 0);
      assertDiff(`Rapid switch ${p.route} headerHeight`, p.headerHeight, first.headerHeight, 0);
      assertDiff(`Rapid switch ${p.route} innerX`, p.innerX, first.innerX, 0);
      assertDiff(`Rapid switch ${p.route} logoX`, p.logoX, first.logoX, 0);
    }
    console.log('✔ All 9 routes hold IDENTICAL (0px shift) header coordinates during rapid switching!');

    console.log('\n--- Verification Summary ---');
    console.log(`Total console errors: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      console.error('Errors:', consoleErrors);
      throw new Error(`Encountered ${consoleErrors.length} browser console errors!`);
    }

    console.log('✅ ALL HEADER-UNIFY CHECKS PASSED PERFECTLY!');
    client.close();
  } catch (err) {
    console.error('Fatal in test:', err);
    process.exit(1);
  } finally {
    chrome.kill('SIGKILL');
    process.exit(0);
  }
}

function assertDiff(label, actual, expected, maxDiff = 1) {
  const diff = Math.abs(actual - expected);
  if (diff > maxDiff) {
    throw new Error(`ASSERTION FAILED [${label}]: actual=${actual}, expected=${expected}, diff=${diff}px exceeds limit of ${maxDiff}px!`);
  }
}

main().catch(console.error);
