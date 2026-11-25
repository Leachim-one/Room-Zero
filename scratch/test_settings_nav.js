import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46\\scratch\\chrome_test_profile_diag';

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

async function test() {
  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9226',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1280,850',
  ]);

  await sleep(2000);

  const res = await fetch('http://localhost:9226/json/new?about:blank', { method: 'PUT' });
  const t = await res.json();
  const client = new CDPClient(t.webSocketDebuggerUrl);
  await client.connect();

  await client.send('Page.enable');
  await client.send('Runtime.enable');

  const email = 'chess_pro_1793660090957@roomzero.io';

  console.log('Navigating to login...');
  await client.send('Page.navigate', { url: 'http://localhost:5173/login' });
  await sleep(2000);

  console.log('Logging in...');
  await client.send('Runtime.evaluate', {
    expression: `
      (() => {
        const emailInput = document.querySelector('input[type="email"]');
        const passInput = document.querySelector('input[type="password"]');
        const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        nativeSetter.call(emailInput, ${JSON.stringify(email)});
        emailInput.dispatchEvent(new Event('input', { bubbles: true }));
        nativeSetter.call(passInput, 'Password123!');
        passInput.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('button[type="submit"]')?.click();
      })()
    `,
  });
  await sleep(2500);

  // 1. Click Settings Link
  console.log('Navigating to Settings...');
  await client.send('Runtime.evaluate', {
    expression: `
      (() => {
        const a = Array.from(document.querySelectorAll('a')).find(el => el.getAttribute('href') === '/settings' || el.pathname === '/settings');
        if (a) a.click();
      })()
    `,
  });
  await sleep(1500);

  // Click Reset Chess Rating to 400
  console.log('Clicking Reset Chess Rating to 400...');
  const resetClickRes = await client.send('Runtime.evaluate', {
    expression: `
      (() => {
        window.confirm = () => true;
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
  await sleep(2000);

  const resetSuccess = await client.send('Runtime.evaluate', {
    expression: `document.body.innerText.toUpperCase().includes('CHESS RATINGS RECALIBRATED TO 400')`,
    returnByValue: true,
  });
  console.log('Reset Confirmation Banner Visible:', resetSuccess.result.value);

  // 2. Click Stats Link
  console.log('Navigating to Stats...');
  await client.send('Runtime.evaluate', {
    expression: `
      (() => {
        const a = Array.from(document.querySelectorAll('a')).find(el => el.getAttribute('href') === '/stats' || el.pathname === '/stats');
        if (a) a.click();
      })()
    `,
  });
  await sleep(3000);

  const statsCheck = await client.send('Runtime.evaluate', {
    expression: `
      (() => {
        const chessSection = Array.from(document.querySelectorAll('h2'))
          .find(h => h.innerText.toUpperCase().includes('CHESS LAB'))?.closest('.shadow-card');
        const hasSvg = chessSection ? !!chessSection.querySelector('svg') : false;
        const text = chessSection ? chessSection.innerText : '';
        return { hasSvg, text: text.slice(0, 300) };
      })()
    `,
    returnByValue: true,
  });
  console.log('Stats Check Result:', statsCheck.result.value);

  client.close();
  chrome.kill();
  process.exit(0);
}

test();
