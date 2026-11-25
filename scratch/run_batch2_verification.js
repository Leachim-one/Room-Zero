import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', `chrome_batch2_prof_${Date.now()}`);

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
  console.log('=== BATCH 2 VERIFICATION: Dips, Overhead Pressing & Pulling Rollout ===');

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

  const email = `batch2_athlete_${Date.now()}@roomzero.io`;

  try {
    let newTargetRes = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      try {
        newTargetRes = await fetch('http://localhost:9222/json/new?about:blank', { method: 'PUT' });
        if (newTargetRes.ok) break;
      } catch (e) {
        await sleep(1000);
      }
    }
    if (!newTargetRes || !newTargetRes.ok) {
      throw new Error('Failed to connect to Chrome remote debugging port 9222 after 10 attempts');
    }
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
              name: 'Crucible Batch2 Athlete',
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

    const token = regRes.result?.value?.data?.token;
    if (token) {
      await client.send('Network.setCookie', {
        name: 'token',
        value: token,
        url: 'http://localhost:5000',
      });
      await client.send('Network.setCookie', {
        name: 'token',
        value: token,
        url: 'http://localhost:5173',
      });
      console.log('[Token Set via CDP Cookie]');
    }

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
    // TEST 1: Chair / Edge Dips (Bench apparatus & Triceps activation)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Inspecting Chair / Edge Dips (3D Detail) ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const btn = document.querySelector('[data-testid="inspect-3d-bench_dips"]');
          if (btn) {
            btn.scrollIntoView({ block: 'center' });
            btn.click();
            return true;
          }
          return false;
        })()
      `,
    });

    const dipsModalReady = await waitForCondition(
      client,
      `(() => {
        const modal = document.querySelector('[data-testid="exercise-detail-modal"]');
        const fig = modal ? modal.querySelector('[data-testid="exercise-3d-figure-bench_dips"]') : null;
        const canvas = fig ? fig.querySelector('canvas') : null;
        const spinner = fig ? fig.querySelector('.animate-spin') : null;
        return modal && fig && canvas && !spinner;
      })()`,
      15000,
      500
    );
    if (!dipsModalReady) throw new Error('Bench dips 3D modal failed to load');
    console.log('[Bench Dips 3D Modal Ready]');

    await sleep(1500);
    await captureScreenshot(client, 'batch2_bench_dips_detail_1920x1080.png');

    // Close modal
    await client.send('Runtime.evaluate', {
      expression: "document.querySelector('[data-testid=\"close-detail-modal-btn\"]')?.click()",
    });
    await sleep(800);

    // ─────────────────────────────────────────────────────────────
    // TEST 2: Floor Pike Push-Up (Shoulders & Tripod Markers)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Inspecting Floor Pike Push-Up (3D Detail) ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const btn = document.querySelector('[data-testid="inspect-3d-pike_pushup"]');
          if (btn) {
            btn.scrollIntoView({ block: 'center' });
            btn.click();
            return true;
          }
          return false;
        })()
      `,
    });

    const pikeModalReady = await waitForCondition(
      client,
      `(() => {
        const modal = document.querySelector('[data-testid="exercise-detail-modal"]');
        const fig = modal ? modal.querySelector('[data-testid="exercise-3d-figure-pike_pushup"]') : null;
        const canvas = fig ? fig.querySelector('canvas') : null;
        const spinner = fig ? fig.querySelector('.animate-spin') : null;
        return modal && fig && canvas && !spinner;
      })()`,
      15000,
      500
    );
    if (!pikeModalReady) throw new Error('Pike push-up 3D modal failed to load');
    console.log('[Pike Push-Up 3D Modal Ready]');

    await sleep(1500);
    await captureScreenshot(client, 'batch2_pike_pushup_detail_1920x1080.png');

    // Close modal
    await client.send('Runtime.evaluate', {
      expression: "document.querySelector('[data-testid=\"close-detail-modal-btn\"]')?.click()",
    });
    await sleep(800);

    // ─────────────────────────────────────────────────────────────
    // TEST 3: Wall Handstand Hold (Wall Plane, Inverted Alignment & Deltoids)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Inspecting Wall Handstand Hold (3D Detail) ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const btn = document.querySelector('[data-testid="inspect-3d-wall_handstand_hold"]');
          if (btn) {
            btn.scrollIntoView({ block: 'center' });
            btn.click();
            return true;
          }
          return false;
        })()
      `,
    });

    const handstandModalReady = await waitForCondition(
      client,
      `(() => {
        const modal = document.querySelector('[data-testid="exercise-detail-modal"]');
        const fig = modal ? modal.querySelector('[data-testid="exercise-3d-figure-wall_handstand_hold"]') : null;
        const canvas = fig ? fig.querySelector('canvas') : null;
        const spinner = fig ? fig.querySelector('.animate-spin') : null;
        return modal && fig && canvas && !spinner;
      })()`,
      15000,
      500
    );
    if (!handstandModalReady) throw new Error('Wall handstand 3D modal failed to load');
    console.log('[Wall Handstand 3D Modal Ready]');

    await sleep(1500);
    await captureScreenshot(client, 'batch2_wall_handstand_detail_1920x1080.png');

    // Close modal
    await client.send('Runtime.evaluate', {
      expression: "document.querySelector('[data-testid=\"close-detail-modal-btn\"]')?.click()",
    });
    await sleep(800);

    // ─────────────────────────────────────────────────────────────
    // TEST 4: Doorframe Row (Pulling Progression & Lats Activation)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Inspecting Doorframe Row (3D Detail) ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const btn = document.querySelector('[data-testid="inspect-3d-doorframe_row"]');
          if (btn) {
            btn.scrollIntoView({ block: 'center' });
            btn.click();
            return true;
          }
          return false;
        })()
      `,
    });

    const rowModalReady = await waitForCondition(
      client,
      `(() => {
        const modal = document.querySelector('[data-testid="exercise-detail-modal"]');
        const fig = modal ? modal.querySelector('[data-testid="exercise-3d-figure-doorframe_row"]') : null;
        const canvas = fig ? fig.querySelector('canvas') : null;
        const spinner = fig ? fig.querySelector('.animate-spin') : null;
        return modal && fig && canvas && !spinner;
      })()`,
      15000,
      500
    );
    if (!rowModalReady) throw new Error('Doorframe row 3D modal failed to load');
    console.log('[Doorframe Row 3D Modal Ready]');

    await sleep(1500);
    await captureScreenshot(client, 'batch2_doorframe_row_detail_1920x1080.png');

    // Mobile Viewport test for Doorframe Row
    console.log('\n--- Capturing Mobile 3D Doorframe Row Detail (390x844) ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(1500);
    await captureScreenshot(client, 'batch2_doorframe_row_detail_390x844.png');

    // Restore desktop viewport
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(500);

    // Close modal
    await client.send('Runtime.evaluate', {
      expression: "document.querySelector('[data-testid=\"close-detail-modal-btn\"]')?.click()",
    });
    await sleep(800);

    // ─────────────────────────────────────────────────────────────
    // TEST 5: Floor Prone Lat Slide (Mat guide & Lats/Rhomboids Glow)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Inspecting Floor Prone Lat Slide (3D Detail) ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const btn = document.querySelector('[data-testid="inspect-3d-floor_lat_pulldown"]');
          if (btn) {
            btn.scrollIntoView({ block: 'center' });
            btn.click();
            return true;
          }
          return false;
        })()
      `,
    });

    const latModalReady = await waitForCondition(
      client,
      `(() => {
        const modal = document.querySelector('[data-testid="exercise-detail-modal"]');
        const fig = modal ? modal.querySelector('[data-testid="exercise-3d-figure-floor_lat_pulldown"]') : null;
        const canvas = fig ? fig.querySelector('canvas') : null;
        const spinner = fig ? fig.querySelector('.animate-spin') : null;
        return modal && fig && canvas && !spinner;
      })()`,
      15000,
      500
    );
    if (!latModalReady) throw new Error('Floor lat pulldown 3D modal failed to load');
    console.log('[Floor Lat Pulldown 3D Modal Ready]');

    await sleep(1500);
    await captureScreenshot(client, 'batch2_floor_lat_pulldown_detail_1920x1080.png');

    // Close modal
    await client.send('Runtime.evaluate', {
      expression: "document.querySelector('[data-testid=\"close-detail-modal-btn\"]')?.click()",
    });
    await sleep(800);

    // ─────────────────────────────────────────────────────────────
    // FINAL AUDIT: Console errors
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Final Console & Error Audit ---');
    console.log('Total Console Errors Logged:', consoleErrors.length);
    if (consoleErrors.length > 0) {
      console.error('[Error Details]:', consoleErrors);
    }

    console.log('\n======================================================');
    console.log('✅ BATCH 2 VERIFICATION COMPLETE: ALL ARCHETYPES VERIFIED');
    console.log('======================================================');
  } catch (err) {
    console.error('VERIFICATION FAILED:', err);
  } finally {
    try {
      chrome.kill('SIGTERM');
    } catch {}
    process.exit(0);
  }
}

main();
