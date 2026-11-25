import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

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

async function main() {
  const tmpProfile = path.join(ARTIFACT_DIR, 'scratch', `chrome_prof_${Date.now()}`);
  fs.mkdirSync(tmpProfile, { recursive: true });

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9224',
    `--user-data-dir=${tmpProfile}`,
    '--no-sandbox',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--window-size=1920,1080',
  ]);

  await sleep(2500);

  try {
    const newTargetRes = await fetch('http://localhost:9224/json/new?about:blank', { method: 'PUT' });
    const target = await newTargetRes.json();
    const client = new CDPClient(target.webSocketDebuggerUrl);
    await client.connect();

    await client.send('Page.enable');
    await client.send('Runtime.enable');

    client.on('Runtime.consoleAPICalled', (params) => {
      const text = params.args.map((a) => a.value || JSON.stringify(a)).join(' ');
      console.log(`[Browser Console ${params.type}]`, text);
    });

    // 1. Register & login
    await client.send('Page.navigate', { url: 'http://localhost:5173/' });
    await sleep(1500);
    await client.send('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `
        (async () => {
          return await (await fetch('http://localhost:5000/api/v1/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              name: 'Diag Athlete',
              email: 'diag_${Date.now()}@roomzero.io',
              password: 'Password123!',
              timezone: 'Africa/Lagos'
            })
          })).json();
        })()
      `,
    });

    // 2. Bodyweight -> Catalogue
    await client.send('Page.navigate', { url: 'http://localhost:5173/bodyweight' });
    await sleep(2500);

    const inPageGL = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          try {
            const canvas = document.createElement('canvas');
            const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
            const prec = gl ? gl.getShaderPrecisionFormat(gl.VERTEX_SHADER, gl.HIGH_FLOAT) : null;
            return {
              hasCanvas: !!canvas,
              hasGL: !!gl,
              prec: prec ? prec.precision : 'prec is null'
            };
          } catch (e) {
            return { error: e.message };
          }
        })()
      `,
      returnByValue: true
    });
    console.log('[In-Page WebGL Test]:', inPageGL.result.value);

    for (let i = 0; i < 20; i++) {
      const switched = await client.send('Runtime.evaluate', {
        expression: "Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Catalogue'))?.click() || false",
        returnByValue: true,
      });
      if (switched.result.value) break;
      await sleep(500);
    }

    // Wait for cards
    for (let i = 0; i < 20; i++) {
      const cards = await client.send('Runtime.evaluate', {
        expression: "document.querySelectorAll('[data-testid^=\"inspect-3d-\"]').length",
        returnByValue: true,
      });
      if (cards.result.value >= 10) break;
      await sleep(500);
    }

    // Click diamond pushup inspect button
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
      returnByValue: true,
    });
    await sleep(2000);

    // Inspect modal inner HTML
    const inspectRes = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const modal = document.querySelector('[data-testid="exercise-detail-modal"]');
          if (!modal) return { hasModal: false };
          return {
            hasModal: true,
            allTestIds: Array.from(modal.querySelectorAll('[data-testid]')).map(el => el.getAttribute('data-testid')),
            hasCanvas: !!modal.querySelector('canvas'),
            errorText: modal.querySelector('.text-rose-600, .text-rose-500')?.innerText || null,
          };
        })()
      `,
      returnByValue: true,
    });
    console.log('[Modal Diagnostic Result]:', inspectRes.result.value);
  } catch (err) {
    console.error(err);
  } finally {
    try { chrome.kill(); } catch (e) {}
  }
}

main();
