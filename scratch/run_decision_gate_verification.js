import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_test_profile_3d_gate');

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

async function waitForCondition(client, conditionExpr, timeoutMs = 15000, pollIntervalMs = 250) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await client.send('Runtime.evaluate', {
        expression: conditionExpr,
        returnByValue: true,
      });
      if (res.result?.value) return true;
    } catch (e) {
      // Continue polling
    }
    await sleep(pollIntervalMs);
  }
  throw new Error(`Timeout waiting for condition: ${conditionExpr}`);
}

async function captureScreenshot(client, filename) {
  const result = await client.send('Page.captureScreenshot', { format: 'png' });
  const filePath = path.join(ARTIFACT_DIR, filename);
  fs.writeFileSync(filePath, Buffer.from(result.data, 'base64'));
  console.log(`[Screenshot Captured] ${filename}`);
  return filePath;
}

async function main() {
  console.log('=== Starting 3D Biomechanics Decision Gate Verification ===');

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9222',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--no-sandbox',
    '--window-size=1440,900',
  ]);

  await sleep(2500);

  // Connect DB and register fresh test trainee
  const { connectDB } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/config/db.js');
  await connectDB();
  const { registerUser } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/auth.service.js');

  const email = `calisthenics_3d_${Date.now()}@roomzero.io`;
  const { user } = await registerUser({
    name: 'Biomechanics Pilot',
    email,
    password: 'Password123!',
    timezone: 'Africa/Lagos',
  });
  console.log('Registered user successfully:', email);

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
          console.error('[Browser Error]', text);
        }
      }
    });

    // 1. Log in via real UI form
    console.log('\n--- Step 1: Login via UI Form ---');
    await client.send('Page.navigate', { url: 'http://localhost:5173/login' });
    await sleep(2500);

    const initialUrl = await client.send('Runtime.evaluate', {
      expression: 'window.location.href',
      returnByValue: true,
    });
    console.log('Initial URL:', initialUrl.result.value);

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
            const form = document.querySelector('form');
            if (form) {
              form.requestSubmit();
            } else {
              document.querySelector('button[type="submit"]')?.click();
            }
          }
        })()
      `,
    });

    for (let i = 0; i < 20; i++) {
      await sleep(500);
      const cur = await client.send('Runtime.evaluate', {
        expression: `({
          url: window.location.href,
          pathname: window.location.pathname,
          error: document.querySelector('.bg-rose-50, .bg-rose-950')?.innerText || null
        })`,
        returnByValue: true,
      });
      console.log(`[Login Poll ${i}]`, cur.result.value);
      if (cur.result.value.pathname !== '/login') {
        console.log(`Landed on authenticated page: ${cur.result.value.pathname}`);
        break;
      }
    }

    // 2. Navigate to /bodyweight
    console.log('\n--- Step 2: Navigate to Body Forge ---');
    await client.send('Page.navigate', { url: 'http://localhost:5173/bodyweight' });
    await waitForCondition(client, `!!document.querySelector('[data-testid="open-3d-spike-btn"]')`);
    console.log('3D Spike Button in Header successfully located!');

    // 3. Click the 3D Biomechanics Spike button
    console.log('\n--- Step 3: Open 3D Biomechanics Spike Modal ---');
    await client.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-testid="open-3d-spike-btn"]')?.click()`,
    });
    await waitForCondition(client, `!!document.querySelector('canvas')`);
    await sleep(2000); // Allow Canvas, Three.js, and GLTF to mount and initialize

    // Check Canvas in DOM
    const canvasStatus = await client.send('Runtime.evaluate', {
      expression: `(() => {
        const c = document.querySelector('canvas');
        return {
          exists: !!c,
          width: c?.width,
          height: c?.height,
          webgl: !!c?.getContext('webgl2') || !!c?.getContext('webgl')
        };
      })()`,
      returnByValue: true,
    });
    console.log('Canvas Status:', canvasStatus.result.value);

    // Capture Side-by-Side Synchronized comparison
    await sleep(1500);
    await captureScreenshot(client, 'decision_gate_side_by_side_desktop.png');

    // 4. Switch to Option A (Rigged Humanoid GLB)
    console.log('\n--- Step 4: Switch to Option A (GLB) ---');
    await client.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-testid="mode-optionA"]')?.click()`,
    });
    await sleep(1500);
    await captureScreenshot(client, 'decision_gate_option_a_glb.png');

    // 5. Switch to Option B (Procedural Solid Mannequin)
    console.log('\n--- Step 5: Switch to Option B (Procedural) ---');
    await client.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-testid="mode-optionB"]')?.click()`,
    });
    await sleep(1500);
    await captureScreenshot(client, 'decision_gate_option_b_procedural.png');

    // 6. Toggle X-Ray Mode
    console.log('\n--- Step 6: Toggle X-Ray Mode ---');
    await client.send('Runtime.evaluate', {
      expression: `(() => {
        const cb = document.querySelector('[data-testid="toggle-xray"]');
        if (cb) { cb.click(); }
      })()`,
    });
    await sleep(1200);
    await captureScreenshot(client, 'decision_gate_xray_mode.png');

    // Turn off X-Ray
    await client.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-testid="toggle-xray"]')?.click()`,
    });
    await sleep(500);

    // 7. Toggle Common Mistake Ghost
    console.log('\n--- Step 7: Toggle Mistake Ghost ---');
    await client.send('Runtime.evaluate', {
      expression: `(() => {
        const cb = document.querySelector('[data-testid="toggle-ghost"]');
        if (cb) { cb.click(); }
      })()`,
    });
    await sleep(1200);
    await captureScreenshot(client, 'decision_gate_mistake_ghost.png');

    // Turn off Mistake Ghost
    await client.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-testid="toggle-ghost"]')?.click()`,
    });
    await sleep(500);

    // 8. Open Trade-off Scorecard Tab
    console.log('\n--- Step 8: View Trade-off Scorecard ---');
    await client.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-testid="tab-scorecard"]')?.click()`,
    });
    await sleep(1200);
    await captureScreenshot(client, 'decision_gate_scorecard.png');

    // 9. Mobile Viewport (390x844)
    console.log('\n--- Step 9: Mobile Viewport 390x844 ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(500);
    // Switch back to viewer tab on mobile
    await client.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-testid="tab-viewer"]')?.click()`,
    });
    await sleep(1500);
    await captureScreenshot(client, 'decision_gate_mobile.png');

    console.log('\n--- Verification Summary ---');
    console.log(`Console Errors encountered: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      console.log('Errors:', consoleErrors);
    }

    client.close();
  } catch (err) {
    console.error('Fatal in test:', err);
  } finally {
    chrome.kill('SIGKILL');
    console.log('Chrome closed.');
    process.exit(0);
  }
}

main().catch(console.error);
