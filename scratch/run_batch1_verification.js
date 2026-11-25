import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', `chrome_batch1_prof_${Date.now()}`);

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

async function waitForCondition(client, fnExpression, maxWaitMs = 15000, pollIntervalMs = 500) {
  const iterations = Math.ceil(maxWaitMs / pollIntervalMs);
  for (let i = 0; i < iterations; i++) {
    const res = await client.send('Runtime.evaluate', {
      expression: fnExpression,
      returnByValue: true,
    });
    if (res.result && res.result.value) {
      return res.result.value;
    }
    await sleep(pollIntervalMs);
  }
  return false;
}

async function main() {
  console.log('=== BATCH 1 VERIFICATION: Solid 3D Human Calisthenics Rollout ===');

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9222',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--no-sandbox',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--window-size=1920,1080',
  ]);

  await sleep(2500);

  const email = `batch1_athlete_${Date.now()}@roomzero.io`;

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

    // 1. Register Athlete User via API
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
              name: 'Crucible Batch1 Athlete',
              email: ${JSON.stringify(email)},
              password: 'Password123!',
              timezone: 'Africa/Lagos'
            })
          });
          return await res.json();
        })()
      `,
    });
    console.log('[Registration Result]:', regRes.result?.value?.success ? 'SUCCESS' : 'FAILED');

    // 2. Navigate to Body Forge (/bodyweight)
    console.log('\n--- Navigating to Body Forge (/bodyweight) ---');
    await client.send('Page.navigate', { url: 'http://localhost:5173/bodyweight' });
    await sleep(2500);

    // Switch to Catalogue tab
    console.log('\n--- Switching to Exercise Movement Catalogue Tab ---');
    const catalogueClicked = await waitForCondition(
      client,
      `(() => {
        const catalogueBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Catalogue'));
        if (catalogueBtn) {
          catalogueBtn.click();
          return true;
        }
        return false;
      })()`,
      10000,
      500
    );
    if (!catalogueClicked) throw new Error('Could not find Catalogue tab button');
    console.log('[Catalogue Tab Active]');

    // Wait for catalogue cards to load
    const cardsLoaded = await waitForCondition(
      client,
      "document.querySelectorAll('[data-testid^=\"inspect-3d-\"]').length >= 10",
      15000,
      500
    );
    if (!cardsLoaded) throw new Error('Timed out waiting for catalogue exercise cards');
    console.log('[Catalogue Cards Loaded]');

    // ─────────────────────────────────────────────────────────────
    // TEST 1: Diamond Close-Grip Push-Up (Triceps Focus)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Inspecting Diamond Close-Grip Push-Up (3D Detail) ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const btn = document.querySelector('[data-testid="inspect-3d-diamond_pushup"]');
          if (btn) {
            btn.scrollIntoView({ block: 'center' });
            btn.click();
            return true;
          }
          return false;
        })()
      `,
    });

    const diamondModalReady = await waitForCondition(
      client,
      `(() => {
        const modal = document.querySelector('[data-testid="exercise-detail-modal"]');
        const fig = modal ? modal.querySelector('[data-testid="exercise-3d-figure-diamond_pushup"]') : null;
        const canvas = fig ? fig.querySelector('canvas') : null;
        const spinner = fig ? fig.querySelector('.animate-spin') : null;
        return modal && fig && canvas && !spinner;
      })()`,
      15000,
      500
    );
    if (!diamondModalReady) throw new Error('Diamond push-up 3D modal failed to load');
    console.log('[Diamond Push-Up 3D Modal Ready]');

    await sleep(1500);
    await captureScreenshot(client, 'batch1_diamond_pushup_detail_1920x1080.png');

    // Close modal
    await client.send('Runtime.evaluate', {
      expression: "document.querySelector('[data-testid=\"close-detail-modal-btn\"]')?.click()",
    });
    await sleep(800);

    // ─────────────────────────────────────────────────────────────
    // TEST 2: Rigid Forearm Plank Hold (Core Isometric Hold)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Inspecting Rigid Forearm Plank Hold (3D Detail) ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const btn = document.querySelector('[data-testid="inspect-3d-plank_hold"]');
          if (btn) {
            btn.scrollIntoView({ block: 'center' });
            btn.click();
            return true;
          }
          return false;
        })()
      `,
    });

    const plankModalReady = await waitForCondition(
      client,
      `(() => {
        const modal = document.querySelector('[data-testid="exercise-detail-modal"]');
        const fig = modal ? modal.querySelector('[data-testid="exercise-3d-figure-plank_hold"]') : null;
        const canvas = fig ? fig.querySelector('canvas') : null;
        const spinner = fig ? fig.querySelector('.animate-spin') : null;
        return modal && fig && canvas && !spinner;
      })()`,
      15000,
      500
    );
    if (!plankModalReady) throw new Error('Plank hold 3D modal failed to load');
    console.log('[Plank Hold 3D Modal Ready]');

    await sleep(1500);
    await captureScreenshot(client, 'batch1_plank_hold_detail_1920x1080.png');

    // Close modal
    await client.send('Runtime.evaluate', {
      expression: "document.querySelector('[data-testid=\"close-detail-modal-btn\"]')?.click()",
    });
    await sleep(800);

    // ─────────────────────────────────────────────────────────────
    // TEST 3: Deep Bodyweight Squat (Leg Dynamic & Chamber)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Inspecting Deep Bodyweight Squat (3D Detail) ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const btn = document.querySelector('[data-testid="inspect-3d-bodyweight_squat"]');
          if (btn) {
            btn.scrollIntoView({ block: 'center' });
            btn.click();
            return true;
          }
          return false;
        })()
      `,
    });

    const squatModalReady = await waitForCondition(
      client,
      `(() => {
        const modal = document.querySelector('[data-testid="exercise-detail-modal"]');
        const fig = modal ? modal.querySelector('[data-testid="exercise-3d-figure-bodyweight_squat"]') : null;
        const canvas = fig ? fig.querySelector('canvas') : null;
        const spinner = fig ? fig.querySelector('.animate-spin') : null;
        return modal && fig && canvas && !spinner;
      })()`,
      15000,
      500
    );
    if (!squatModalReady) throw new Error('Bodyweight squat 3D modal failed to load');
    console.log('[Bodyweight Squat 3D Modal Ready]');

    await sleep(1500);
    await captureScreenshot(client, 'batch1_squat_detail_1920x1080.png');

    // Mobile detail capture
    console.log('\n--- Capturing Mobile 3D Squat Detail Screenshot (390x844) ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(1500);
    await captureScreenshot(client, 'batch1_squat_detail_390x844.png');

    // Restore desktop viewport
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(800);

    // Launch Workout Player Chamber from Squat Modal
    console.log('\n--- Launching Bodyweight Squat into Workout Player Chamber ---');
    await client.send('Runtime.evaluate', {
      expression: "document.querySelector('[data-testid=\"start-workout-from-detail-btn\"]')?.click()",
    });

    const squatPlayerReady = await waitForCondition(
      client,
      `(() => {
        const fig = document.querySelector('[data-testid="exercise-3d-figure-bodyweight_squat"]');
        const canvas = fig ? fig.querySelector('canvas') : null;
        const spinner = fig ? fig.querySelector('.animate-spin') : null;
        return fig && canvas && !spinner;
      })()`,
      15000,
      500
    );
    if (!squatPlayerReady) throw new Error('Workout chamber 3D squat failed to load');
    console.log('[Bodyweight Squat 3D Workout Player Chamber Ready]');

    await client.send('Runtime.evaluate', {
      expression: "document.querySelector('[data-testid=\"exercise-3d-figure-bodyweight_squat\"]')?.scrollIntoView({ block: 'center' })",
    });
    await sleep(1500);
    await captureScreenshot(client, 'batch1_squat_player_1920x1080.png');

    // Mobile player capture
    console.log('\n--- Capturing Mobile 3D Squat Workout Player Screenshot (390x844) ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(1500);
    await client.send('Runtime.evaluate', {
      expression: "document.querySelector('[data-testid=\"exercise-3d-figure-bodyweight_squat\"]')?.scrollIntoView({ block: 'center' })",
    });
    await sleep(800);
    await captureScreenshot(client, 'batch1_squat_player_390x844.png');

    // Restore desktop
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(800);

    // ─────────────────────────────────────────────────────────────
    // TEST 4: Calisthenic Burpee (Conditioning Mocap)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Returning to Catalogue and Inspecting Burpee ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const catalogueBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Catalogue'));
          if (catalogueBtn) catalogueBtn.click();
        })()
      `,
    });
    await sleep(2000);

    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const btn = document.querySelector('[data-testid="inspect-3d-burpee_no_pushup"]');
          if (btn) {
            btn.scrollIntoView({ block: 'center' });
            btn.click();
            return true;
          }
          return false;
        })()
      `,
    });

    const burpeeModalReady = await waitForCondition(
      client,
      `(() => {
        const modal = document.querySelector('[data-testid="exercise-detail-modal"]');
        const fig = modal ? modal.querySelector('[data-testid="exercise-3d-figure-burpee_no_pushup"]') : null;
        const canvas = fig ? fig.querySelector('canvas') : null;
        const spinner = fig ? fig.querySelector('.animate-spin') : null;
        return modal && fig && canvas && !spinner;
      })()`,
      15000,
      500
    );
    if (!burpeeModalReady) throw new Error('Burpee 3D modal failed to load');
    console.log('[Calisthenic Burpee 3D Modal Ready]');

    await sleep(1500);
    await captureScreenshot(client, 'batch1_burpee_detail_1920x1080.png');

    console.log('\n=== BATCH 1 VERIFICATION COMPLETE ===');
    console.log(`[Total Console Errors]: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      console.warn('Console Errors encountered:', consoleErrors);
    }
  } catch (err) {
    console.error('[Verification Failed]:', err);
    process.exit(1);
  } finally {
    try {
      chrome.kill();
    } catch (e) {}
  }
}

main();
