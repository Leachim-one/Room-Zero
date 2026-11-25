import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_step2_profile');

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
  console.log('=== STEP 2 VERIFICATION: Solid 3D Human Push-Up Biomechanics ===');

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9222',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--no-sandbox',
    '--window-size=1920,1080',
  ]);

  await sleep(2500);

  const email = `step2_verified_${Date.now()}@roomzero.io`;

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

    // 1. Register & Authenticate User via localhost:5000 API
    console.log('\n--- Registering Trainee Athlete ---');
    await client.send('Page.navigate', { url: 'http://localhost:5173/' });
    await sleep(1500);

    const regRes = await client.send('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `
        (async () => {
          const res = await fetch('http://localhost:5000/api/v1/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              name: 'Atlas Athlete',
              email: ${JSON.stringify(email)},
              password: 'Password123!',
              timezone: 'Africa/Lagos'
            })
          });
          return await res.json();
        })()
      `,
    });
    console.log('[Registration Result]:', regRes.result.value.success ? 'SUCCESS' : 'FAILED');

    // 2. Navigate to Body Forge (/bodyweight)
    console.log('\n--- Navigating to Body Forge (/bodyweight) ---');
    await client.send('Page.navigate', { url: 'http://localhost:5173/bodyweight' });
    await sleep(2500);

    // Switch to Catalogue tab (poll until button is available)
    console.log('\n--- Switching to Exercise Movement Catalogue Tab ---');
    let catalogueClicked = false;
    for (let i = 0; i < 20; i++) {
      const clickRes = await client.send('Runtime.evaluate', {
        expression: `
          (() => {
            const catalogueBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Catalogue'));
            if (catalogueBtn) {
              catalogueBtn.click();
              return true;
            }
            return false;
          })()
        `,
        returnByValue: true,
      });
      if (clickRes.result.value) {
        catalogueClicked = true;
        console.log(`[Catalogue Tab Switched in ${i * 500}ms]`);
        break;
      }
      await sleep(500);
    }
    if (!catalogueClicked) {
      const debugInfo = await client.send('Runtime.evaluate', {
        expression: `
          (() => ({
            url: window.location.href,
            buttons: Array.from(document.querySelectorAll('button')).map(b => b.innerText),
            body: document.body.innerText.slice(0, 300)
          }))()
        `,
        returnByValue: true
      });
      console.log('DEBUG ON FAILURE:', JSON.stringify(debugInfo.result.value, null, 2));
      throw new Error('Could not find Catalogue tab button');
    }

    // Poll until catalogue cards are loaded and standard_pushup button appears
    console.log('\n--- Polling for Standard Military Push-Up in Catalogue ---');
    let pushupFound = false;
    for (let i = 0; i < 40; i++) {
      const res = await client.send('Runtime.evaluate', {
        expression: "!!document.querySelector('[data-testid=\"inspect-3d-standard_pushup\"]')",
        returnByValue: true,
      });
      if (res.result.value) {
        pushupFound = true;
        console.log(`[Push-Up Card Ready in ${i * 500}ms]`);
        break;
      }
      await sleep(500);
    }
    if (!pushupFound) throw new Error('Timed out waiting for standard_pushup catalogue card');

    // 3. Open Exercise Detail Modal for standard_pushup
    console.log('\n--- Opening Exercise Detail Modal for Standard Military Push-Up ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const btn = document.querySelector('[data-testid="inspect-3d-standard_pushup"]');
          if (btn) {
            btn.scrollIntoView();
            btn.click();
          }
        })()
      `,
    });

    // Poll until modal 3D canvas is mounted and loading spinner is gone
    let modal3dReady = false;
    for (let i = 0; i < 30; i++) {
      const res = await client.send('Runtime.evaluate', {
        expression: `
          (() => {
            const modal = document.querySelector('[data-testid="exercise-detail-modal"]');
            const fig = modal ? modal.querySelector('[data-testid="exercise-3d-figure"]') : null;
            const canvas = fig ? fig.querySelector('canvas') : null;
            const spinner = fig ? fig.querySelector('.animate-spin') : null;
            return {
              hasModal: !!modal,
              hasFig: !!fig,
              hasCanvas: !!canvas,
              isLoading: !!spinner,
              canvasWidth: canvas?.width,
              canvasHeight: canvas?.height,
            };
          })()
        `,
        returnByValue: true,
      });
      const val = res.result.value;
      if (val.hasCanvas && !val.isLoading) {
        modal3dReady = true;
        console.log('[Modal 3D Status]:', val);
        break;
      }
      await sleep(500);
    }
    if (!modal3dReady) throw new Error('Timed out waiting for 3D model to load in modal');

    // Test Camera Preset Toggling (Side view, then return to 3/4 Isometric View)
    console.log('\n--- Testing Camera Presets (Side View -> 3/4 View) ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const sideBtn = document.querySelector('[title="Side View"]');
          if (sideBtn) sideBtn.click();
        })()
      `,
    });
    await sleep(800);

    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const isoBtn = document.querySelector('[title="3/4 View"]');
          if (isoBtn) isoBtn.click();
        })()
      `,
    });
    await sleep(1500);

    // Capture Desktop Detail Modal Screenshot (1920x1080)
    console.log('\n--- Capturing Desktop 3D Push-Up Detail Screenshot (1920x1080) ---');
    await captureScreenshot(client, 'step2_pushup_detail_1920x1080.png');

    // Capture Mobile Detail Modal Screenshot (390x844)
    console.log('\n--- Capturing Mobile 3D Push-Up Detail Screenshot (390x844) ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(1500);
    await captureScreenshot(client, 'step2_pushup_detail_390x844.png');

    // 4. Launch Workout Player Chamber
    console.log('\n--- Launching Workout Player Chamber ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(500);

    // Click "Start Workout Chamber" inside modal
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const startBtn = document.querySelector('[data-testid="start-workout-from-detail-btn"]');
          if (startBtn) startBtn.click();
        })()
      `,
    });

    // Poll until 3D figure canvas is mounted and loaded in workout player chamber
    let player3dReady = false;
    for (let i = 0; i < 30; i++) {
      const res = await client.send('Runtime.evaluate', {
        expression: `
          (() => {
            const fig = document.querySelector('[data-testid="exercise-3d-figure"]');
            const canvas = fig ? fig.querySelector('canvas') : null;
            const spinner = fig ? fig.querySelector('.animate-spin') : null;
            return {
              hasFig: !!fig,
              hasCanvas: !!canvas,
              isLoading: !!spinner,
              canvasWidth: canvas?.width,
              canvasHeight: canvas?.height,
            };
          })()
        `,
        returnByValue: true,
      });
      const val = res.result.value;
      if (val.hasCanvas && !val.isLoading) {
        player3dReady = true;
        console.log('[Player 3D Status]:', val);
        break;
      }
      await sleep(500);
    }
    if (!player3dReady) throw new Error('Timed out waiting for 3D model in Workout Player Chamber');

    // Let animation run 2s in player and scroll 3D figure into view
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const fig = document.querySelector('[data-testid="exercise-3d-figure"]');
          if (fig) fig.scrollIntoView({ behavior: 'instant', block: 'center' });
        })()
      `,
    });
    await sleep(2000);

    // Capture Desktop Workout Player Screenshot (1920x1080)
    console.log('\n--- Capturing Desktop Workout Player Screenshot (1920x1080) ---');
    await captureScreenshot(client, 'step2_pushup_player_1920x1080.png');

    // Capture Mobile Workout Player Screenshot (390x844)
    console.log('\n--- Capturing Mobile Workout Player Screenshot (390x844) ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(1000);
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const fig = document.querySelector('[data-testid="exercise-3d-figure"]');
          if (fig) fig.scrollIntoView({ behavior: 'instant', block: 'start' });
        })()
      `,
    });
    await sleep(1000);
    await captureScreenshot(client, 'step2_pushup_player_390x844.png');

    console.log('\n--- Console Error Audit ---');
    console.log(`Total errors: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      console.error('Errors:', consoleErrors);
      throw new Error(`Encountered ${consoleErrors.length} browser console errors!`);
    }

    console.log('✅ STEP 2 VERIFICATION COMPLETE: ALL 3D PUSH-UP CHECKS PASSED!');
    client.close();
  } catch (err) {
    console.error('Fatal in test:', err);
    process.exit(1);
  } finally {
    chrome.kill('SIGKILL');
    process.exit(0);
  }
}

main().catch(console.error);
