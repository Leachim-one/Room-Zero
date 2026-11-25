import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_before_profile');

if (!fs.existsSync(CHROME_PROFILE)) {
  fs.mkdirSync(CHROME_PROFILE, { recursive: true });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 1;
    this.callbacks = new Map();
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

  close() {
    if (this.ws) this.ws.close();
  }
}

async function sleep(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

async function main() {
  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9222',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--no-sandbox',
    '--window-size=1440,900',
  ]);

  await sleep(2000);

  // Connect DB and login
  const { connectDB } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/config/db.js');
  await connectDB();
  const { registerUser } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/auth.service.js');

  const email = `before_header_${Date.now()}@roomzero.io`;
  await registerUser({
    name: 'Trainee Before',
    email,
    password: 'Password123!',
    timezone: 'Africa/Lagos',
  });

  try {
    const newTargetRes = await fetch('http://localhost:9222/json/new?about:blank', { method: 'PUT' });
    const target = await newTargetRes.json();
    const client = new CDPClient(target.webSocketDebuggerUrl);
    await client.connect();

    await client.send('Page.enable');
    await client.send('Runtime.enable');

    // Login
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

    // Capture BEFORE Body Forge Header
    await client.send('Page.navigate', { url: 'http://localhost:5173/bodyweight' });
    await sleep(2500);
    const bfShot = await client.send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: 0, y: 0, width: 1440, height: 100, scale: 1 },
    });
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'header_before_body_forge.png'), Buffer.from(bfShot.data, 'base64'));
    console.log('[Captured] header_before_body_forge.png');

    // Capture BEFORE Stats Header
    await client.send('Page.navigate', { url: 'http://localhost:5173/stats' });
    await sleep(2500);
    const statsShot = await client.send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: 0, y: 0, width: 1440, height: 100, scale: 1 },
    });
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'header_before_stats.png'), Buffer.from(statsShot.data, 'base64'));
    console.log('[Captured] header_before_stats.png');

    // Capture BEFORE Chess Reference Header
    await client.send('Page.navigate', { url: 'http://localhost:5173/chess' });
    await sleep(2500);
    const chessShot = await client.send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: 0, y: 0, width: 1440, height: 100, scale: 1 },
    });
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'header_reference_chess.png'), Buffer.from(chessShot.data, 'base64'));
    console.log('[Captured] header_reference_chess.png');

    client.close();
  } catch (e) {
    console.error('Before capture error:', e);
  } finally {
    chrome.kill('SIGKILL');
    process.exit(0);
  }
}

main().catch(console.error);
