import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_measure_profile');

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
    '--window-size=1920,1080',
  ]);

  await sleep(2000);

  // Connect DB and login
  const { connectDB } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/config/db.js');
  await connectDB();
  const { registerUser } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/auth.service.js');

  const email = `measure_header_${Date.now()}@roomzero.io`;
  await registerUser({
    name: 'Header Inspector',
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
      if (cur.result.value !== '/login') {
        console.log(`Landed on authenticated page: ${cur.result.value}`);
        break;
      }
    }

    // Navigate to chess
    await client.send('Page.navigate', { url: 'http://localhost:5173/chess' });
    await sleep(2500);
    const chessUrl = await client.send('Runtime.evaluate', { expression: 'window.location.href', returnByValue: true });
    console.log('Chess URL after navigate:', chessUrl.result?.value);

    const widths = [1920, 1440, 1366, 1280, 1100, 1024, 820, 390, 360];
    const results = {};

    for (const w of widths) {
      await client.send('Emulation.setDeviceMetricsOverride', {
        width: w,
        height: 900,
        deviceScaleFactor: 1,
        mobile: w < 768,
      });
      await sleep(500);

      const measurements = await client.send('Runtime.evaluate', {
        expression: `
          (() => {
            const toRect = (el) => {
              if (!el) return null;
              const r = el.getBoundingClientRect();
              return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
            };

            const header = document.querySelector('header');
            const innerDiv = header ? header.querySelector('div') : null;
            const logo = header ? header.querySelector('a[href="/"]') : null;
            const logoR0 = logo ? logo.querySelector('div:first-child') : null;
            const logoText = logo ? logo.querySelector('div:nth-child(2)') : null;
            const nav = header ? header.querySelector('nav') : null;
            const navLinks = nav ? Array.from(nav.querySelectorAll('a')).map(a => ({
              text: a.innerText,
              href: a.getAttribute('href'),
              rect: toRect(a),
              fontSize: window.getComputedStyle(a).fontSize,
              padding: window.getComputedStyle(a).padding,
            })) : [];
            const userChip = header ? header.querySelector('div.font-mono.text-xs') : null;
            const buttons = header ? Array.from(header.querySelectorAll('button, a[href="/settings"]')).map(b => ({
              tag: b.tagName,
              aria: b.getAttribute('aria-label') || b.getAttribute('title') || 'btn',
              rect: toRect(b),
            })) : [];

            return {
              viewportWidth: window.innerWidth,
              header: header ? {
                rect: toRect(header),
                computed: {
                  height: window.getComputedStyle(header).height,
                  position: window.getComputedStyle(header).position,
                  zIndex: window.getComputedStyle(header).zIndex,
                }
              } : null,
              innerDiv: innerDiv ? {
                rect: toRect(innerDiv),
                classes: innerDiv.className,
                computed: {
                  maxWidth: window.getComputedStyle(innerDiv).maxWidth,
                  paddingLeft: window.getComputedStyle(innerDiv).paddingLeft,
                  paddingRight: window.getComputedStyle(innerDiv).paddingRight,
                  height: window.getComputedStyle(innerDiv).height,
                }
              } : null,
              logo: logo ? {
                rect: toRect(logo),
                r0Rect: toRect(logoR0),
                textRect: toRect(logoText),
                textChildren: logoText ? Array.from(logoText.children).map(c => ({
                  tag: c.tagName,
                  text: c.innerText,
                  rect: toRect(c),
                  computedHeight: window.getComputedStyle(c).height,
                  computedWidth: window.getComputedStyle(c).width,
                  whiteSpace: window.getComputedStyle(c).whiteSpace,
                })) : [],
              } : null,
              nav: nav ? {
                rect: toRect(nav),
                display: window.getComputedStyle(nav).display,
                linkCount: navLinks.length,
                links: navLinks,
              } : null,
              userChip: userChip ? {
                rect: toRect(userChip),
                display: window.getComputedStyle(userChip).display,
                text: userChip.innerText,
              } : null,
              buttons,
            };
          })()
        `,
        returnByValue: true,
      });

      if (w === 1920) {
        console.log('w=1920 raw measurements:', JSON.stringify(measurements));
      }
      if (measurements.exceptionDetails) {
        console.error('Eval error on w=' + w, measurements.exceptionDetails);
      }
      results[w] = measurements.result?.value;
    }

    // Now compare with bodyweight at 1280 and 1920
    await client.send('Page.navigate', { url: 'http://localhost:5173/bodyweight' });
    await sleep(2000);

    const bodyweightMeasurements = {};
    for (const w of [1920, 1440, 1366, 1280]) {
      await client.send('Emulation.setDeviceMetricsOverride', {
        width: w,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(500);

      const m = await client.send('Runtime.evaluate', {
        expression: `
          (() => {
            const toRect = (el) => {
              if (!el) return null;
              const r = el.getBoundingClientRect();
              return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
            };
            const header = document.querySelector('header');
            const innerDiv = header ? header.querySelector('div') : null;
            const logo = header ? header.querySelector('a[href="/"]') : null;
            const logoText = logo ? logo.querySelector('div:nth-child(2)') : null;
            const nav = header ? header.querySelector('nav') : null;
            const userChip = header ? header.querySelector('div.font-mono.text-xs') : null;

            return {
              viewportWidth: window.innerWidth,
              innerDiv: innerDiv ? {
                rect: toRect(innerDiv),
                classes: innerDiv.className,
                computed: {
                  maxWidth: window.getComputedStyle(innerDiv).maxWidth,
                  paddingLeft: window.getComputedStyle(innerDiv).paddingLeft,
                  paddingRight: window.getComputedStyle(innerDiv).paddingRight,
                }
              } : null,
              logo: logo ? {
                rect: toRect(logo),
                textRect: toRect(logoText),
                textChildren: logoText ? Array.from(logoText.children).map(c => ({
                  text: c.innerText,
                  rect: toRect(c),
                  computedHeight: window.getComputedStyle(c).height,
                  computedWidth: window.getComputedStyle(c).width,
                })) : [],
              } : null,
            };
          })()
        `,
        returnByValue: true,
      });
      bodyweightMeasurements[w] = m.result.value;
    }

    console.log('CHESS MEASUREMENTS:\n', JSON.stringify(results, null, 2));
    console.log('BODYWEIGHT MEASUREMENTS:\n', JSON.stringify(bodyweightMeasurements, null, 2));

    client.close();
  } catch (e) {
    console.error('Measurement error:', e);
  } finally {
    chrome.kill('SIGKILL');
    process.exit(0);
  }
}

main().catch(console.error);
