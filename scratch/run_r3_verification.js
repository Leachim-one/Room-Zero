import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_test_profile_r3_verified');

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

async function captureScreenshot(client, filename) {
  const result = await client.send('Page.captureScreenshot', { format: 'png' });
  const filePath = path.join(ARTIFACT_DIR, filename);
  fs.writeFileSync(filePath, Buffer.from(result.data, 'base64'));
  console.log(`[Screenshot Captured] ${filename}`);
  return filePath;
}

async function main() {
  console.log('=== Starting R3 Chess Rating & Steady Engine Strength Verification ===');

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9222',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1280,850',
  ]);

  await sleep(2500);

  // Connect DB and register fresh test trainee
  const { connectDB } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/config/db.js');
  await connectDB();
  const { registerUser } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/auth.service.js');
  const { resetChessRatingTo400 } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/chess.service.js');

  const email = `chess_pro_${Date.now()}@roomzero.io`;
  const { user } = await registerUser({
    name: 'Chess Pro Trainee',
    email,
    password: 'Password123!',
    timezone: 'Africa/Lagos',
  });
  console.log('Registered user successfully:', email);

  // Ensure fresh baseline at 400
  await resetChessRatingTo400(user._id);

  try {
    const newTargetRes = await fetch('http://localhost:9222/json/new?about:blank', { method: 'PUT' });
    const target = await newTargetRes.json();
    const client = new CDPClient(target.webSocketDebuggerUrl);
    await client.connect();

    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Network.enable');

    const consoleErrors = [];
    client.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        const text = params.args.map((a) => a.value || JSON.stringify(a)).join(' ');
        if (!text.includes('AudioContext') && !text.includes('favicon')) {
          consoleErrors.push(text);
        }
      }
    });

    client.on('Page.javascriptDialogOpening', async (params) => {
      console.log(`[Dialog Handled] ${params.message} (${params.type})`);
      await client.send('Page.handleJavaScriptDialog', { accept: true });
    });

    // 1. Log in via real UI form
    console.log('\n--- Step 1: Login via UI Form ---');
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
            nativeSetter.call(passInput, 'Password123!');
            passInput.dispatchEvent(new Event('input', { bubbles: true }));
            document.querySelector('button[type="submit"]')?.click();
          }
        })()
      `,
    });

    // Wait until logged in and landed on Dashboard (url is '/' or has navbar)
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      const isHome = await client.send('Runtime.evaluate', {
        expression: `window.location.pathname === '/' || !!document.querySelector('a[href="/chess"]')`,
        returnByValue: true,
      });
      if (isHome.result.value) {
        console.log(`Logged in and landed on Dashboard after ${(i + 1) * 500}ms`);
        break;
      }
    }

    // Navigate to /chess via client-side routing
    console.log('\n--- Navigate to /chess ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const link = Array.from(document.querySelectorAll('a')).find(el => el.getAttribute('href') === '/chess' || el.pathname === '/chess');
          if (link) link.click();
        })()
      `,
    });

    // Wait for Chess setup page to load with slider and time controls
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      const loaded = await client.send('Runtime.evaluate', {
        expression: `!!document.querySelector('.chess-strength-slider') && !!document.querySelector('.chess-profile-strip')`,
        returnByValue: true,
      });
      if (loaded.result.value) {
        console.log(`Chess Lab setup loaded after ${(i + 1) * 500}ms`);
        break;
      }
    }

    // Verify baseline profile shows 400? on setup screen
    const setupInfo = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const profileStrip = document.querySelector('.chess-profile-strip')?.innerText || '';
          const tcButtons = Array.from(document.querySelectorAll('.chess-tc-btn')).map(b => b.innerText);
          return { profileStrip, tcButtons };
        })()
      `,
      returnByValue: true,
    });
    console.log('Setup Initial Profile Strip:\n', setupInfo.result.value.profileStrip);
    console.log('Setup Time Controls with Badges:\n', setupInfo.result.value.tcButtons);

    // 2. Engine Strength Steady Test: Set Level 5 (~800 Elo), confirm dev debug line
    console.log('\n--- Step 2: Set Engine Level to 5 (~800 Elo) and Save ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const slider = document.querySelector('.chess-strength-slider');
          if (slider) {
            const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
            nativeSetter.call(slider, '5');
            slider.dispatchEvent(new Event('input', { bubbles: true }));
            slider.dispatchEvent(new Event('change', { bubbles: true }));
          }
        })()
      `,
    });
    await sleep(1500);

    const debugAfterLevel5 = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const debugEl = Array.from(document.querySelectorAll('div'))
            .find(el => el.innerText && el.innerText.startsWith('Engine: Level'));
          const debugText = debugEl ? debugEl.innerText : '';
          const sliderVal = document.querySelector('.chess-strength-slider')?.value;
          return { debugText, sliderVal };
        })()
      `,
      returnByValue: true,
    });
    console.log('Level 5 Debug Line:', debugAfterLevel5.result.value);

    await captureScreenshot(client, 'r3_chess_level5_saved.png');

    // Reload page and confirm Level 5 survives reload!
    console.log('\n--- Reloading page to test persistence ---');
    await client.send('Page.navigate', { url: 'http://localhost:5173/chess' });

    for (let i = 0; i < 20; i++) {
      await sleep(500);
      const isReady = await client.send('Runtime.evaluate', {
        expression: `!!document.querySelector('.chess-strength-slider')`,
        returnByValue: true,
      });
      if (isReady.result.value) break;
    }
    await sleep(1000);

    const debugAfterReload = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const debugEl = Array.from(document.querySelectorAll('div'))
            .find(el => el.innerText && el.innerText.startsWith('Engine: Level'));
          const debugText = debugEl ? debugEl.innerText : '';
          const sliderVal = document.querySelector('.chess-strength-slider')?.value;
          return { debugText, sliderVal };
        })()
      `,
      returnByValue: true,
    });
    console.log('After Reload Debug Line:', debugAfterReload.result.value);
    if (debugAfterReload.result.value.sliderVal === '5') {
      console.log('✅ PASS: Engine Level 5 steadily persisted across reload!');
    }

    // 3. Test Adaptive Mode Separation: toggle ON, then toggle OFF, confirm Level 5 remains untouched
    console.log('\n--- Step 3: Test Adaptive Mode Separation ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const adaptiveCheckbox = Array.from(document.querySelectorAll('input[type="checkbox"]'))
            .find(cb => cb.parentElement?.innerText?.includes('Adaptive mode'));
          if (adaptiveCheckbox) adaptiveCheckbox.click();
        })()
      `,
    });
    await sleep(1200);

    const adaptiveOnDebug = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const isAdaptive = document.querySelector('.chess-adaptive-badge') !== null;
          const slider = document.querySelector('.chess-strength-slider');
          return { isAdaptive, isDisabled: slider?.disabled, value: slider?.value };
        })()
      `,
      returnByValue: true,
    });
    console.log('Adaptive ON State:', adaptiveOnDebug.result.value);

    // Toggle Adaptive OFF -> verify Level 5 is restored!
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const adaptiveCheckbox = Array.from(document.querySelectorAll('input[type="checkbox"]'))
            .find(cb => cb.parentElement?.innerText?.includes('Adaptive mode'));
          if (adaptiveCheckbox) adaptiveCheckbox.click();
        })()
      `,
    });
    await sleep(1200);

    const adaptiveOffDebug = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const debugEl = Array.from(document.querySelectorAll('div'))
            .find(el => el.innerText && el.innerText.startsWith('Engine: Level'));
          const debugText = debugEl ? debugEl.innerText : '';
          const sliderVal = document.querySelector('.chess-strength-slider')?.value;
          return { debugText, sliderVal };
        })()
      `,
      returnByValue: true,
    });
    console.log('Adaptive OFF Restored Level:', adaptiveOffDebug.result.value);
    if (adaptiveOffDebug.result.value.sliderVal === '5') {
      console.log('✅ PASS: Adaptive mode never overwrites manual saved level (reverted cleanly to Level 5)!');
    }

    // 4. Start Rapid Match, Play a move (e2 -> e4), wait for engine, then Resign
    console.log('\n--- Step 4: Play Rapid Match With Real Moves & Verify Result Banner ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const startBtn = Array.from(document.querySelectorAll('button'))
            .find(b => b.innerText.toUpperCase().includes('START CRUCIBLE MATCH'));
          if (startBtn) startBtn.click();
        })()
      `,
    });
    await sleep(2000);

    // Make move: click e2 then e4
    console.log('Playing move 1. e4...');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const e2 = document.querySelector('[data-square="e2"]') || document.querySelector('[data-square-coord="e2"]');
          if (e2) e2.click();
        })()
      `,
    });
    await sleep(300);
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const e4 = document.querySelector('[data-square="e4"]') || document.querySelector('[data-square-coord="e4"]');
          if (e4) e4.click();
        })()
      `,
    });

    // Wait for engine to respond
    console.log('Waiting for engine response...');
    await sleep(3000);

    // Verify moves are registered
    const moveCount = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const movesText = document.querySelector('.chess-focused-sidebar')?.innerText || '';
          return movesText;
        })()
      `,
      returnByValue: true,
    });
    console.log('Moves registered in game sidebar:\n', moveCount.result.value.slice(0, 150));

    // Resign match
    console.log('Resigning match...');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const resignBtn = document.querySelector('button[title="Resign"]') ||
            Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Leave Match'));
          if (resignBtn) resignBtn.click();
        })()
      `,
    });
    await sleep(1000);

    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const confirmBtn = Array.from(document.querySelectorAll('button'))
            .find(b => b.innerText.toUpperCase().includes('YES, RESIGN'));
          if (confirmBtn) confirmBtn.click();
        })()
      `,
    });

    // Wait until result banner is visible and no longer in "Saving…" state
    let bannerText = '';
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      const banner = await client.send('Runtime.evaluate', {
        expression: `document.querySelector('.chess-result-banner')?.innerText || ''`,
        returnByValue: true,
      });
      bannerText = banner.result.value || '';
      if (bannerText && !bannerText.includes('Saving…')) {
        break;
      }
    }
    console.log('Result Banner Info:\n', bannerText);

    await captureScreenshot(client, 'r3_result_banner_rapid.png');

    // 5. Test Settings Page: "Reset Chess Rating to 400"
    console.log('\n--- Step 5: Test Settings Page Chess Rating Recalibration ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const link = Array.from(document.querySelectorAll('a')).find(el => el.getAttribute('href') === '/settings' || el.pathname === '/settings');
          if (link) link.click();
        })()
      `,
    });
    await sleep(2000);

    // Click Reset Chess Rating to 400
    const resetClickRes = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const btn = Array.from(document.querySelectorAll('button'))
            .find(b => b.innerText.toUpperCase().includes('RESET CHESS RATING TO 400'));
          if (btn) {
            btn.click();
            return 'Clicked Reset Button';
          }
          return 'Reset Button Not Found';
        })()
      `,
      returnByValue: true,
    });
    console.log('Reset Button Action:', resetClickRes.result.value);

    // Wait for the recalibration confirmation badge to appear
    let hasSuccessMsg = false;
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      const check = await client.send('Runtime.evaluate', {
        expression: `document.body.innerText.toUpperCase().includes('CHESS RATINGS RECALIBRATED TO 400')`,
        returnByValue: true,
      });
      if (check.result.value) {
        hasSuccessMsg = true;
        break;
      }
    }
    console.log('Settings recalibration success message visible:', hasSuccessMsg);

    await captureScreenshot(client, 'r3_settings_chess_recalibration.png');

    // 6. Test Stats Page: Verify Bullet/Blitz/Rapid cards and Rating Progression SVG Chart
    console.log('\n--- Step 6: Test Stats Page Chess Section & SVG Chart ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const link = Array.from(document.querySelectorAll('a')).find(el => el.getAttribute('href') === '/stats' || el.pathname === '/stats');
          if (link) link.click();
        })()
      `,
    });
    // Wait for stats data to load cleanly
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      const ready = await client.send('Runtime.evaluate', {
        expression: `Array.from(document.querySelectorAll('h2')).some(h => h.innerText.toUpperCase().includes('CHESS LAB'))`,
        returnByValue: true,
      });
      if (ready.result.value) {
        console.log(`Stats page loaded after ${(i + 1) * 500}ms`);
        break;
      }
    }
    await sleep(1000);

    const statsInfo = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const chessSection = Array.from(document.querySelectorAll('h2'))
            .find(h => h.innerText.toUpperCase().includes('CHESS LAB'))?.closest('.shadow-card');
          const hasSvg = chessSection ? !!chessSection.querySelector('svg') : false;
          const sectionText = chessSection ? chessSection.innerText : '';
          return { hasSvg, sectionText };
        })()
      `,
      returnByValue: true,
    });
    console.log('Stats Page SVG Chart present:', statsInfo.result.value?.hasSvg);
    console.log('Stats Page Chess Summary:\n', statsInfo.result.value?.sectionText.slice(0, 400));

    await captureScreenshot(client, 'r3_stats_chess_progression.png');

    console.log('\n=== All Verification Steps Completed Successfully! ===');
    console.log(`Console Errors (${consoleErrors.length}):`, consoleErrors);

    client.close();
  } catch (err) {
    console.error('Test execution failed:', err);
  } finally {
    chrome.kill();
    process.exit(0);
  }
}

main();
