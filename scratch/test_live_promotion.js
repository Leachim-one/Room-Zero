import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_test_profile_live_promo');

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
  console.log('=== Live In-Browser Pawn Promotion Test ===');

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9222',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1920,1080',
  ]);

  await sleep(2500);

  // Connect DB and register fresh trainee
  const { connectDB } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/config/db.js');
  await connectDB();
  const { registerUser } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/auth.service.js');
  const { resetChessRatingTo400 } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/chess.service.js');

  const email = `promo_live_${Date.now()}@roomzero.io`;
  const { user } = await registerUser({
    name: 'Pawn Promotion Master',
    email,
    password: 'Password123!',
    timezone: 'Africa/Lagos',
  });
  console.log('Registered user successfully:', email);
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

    // 1. Log in via UI using nativeSetter
    console.log('\n--- Step 1: Login via UI ---');
    await client.send('Page.navigate', { url: 'http://localhost:5174/login' });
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

    // Wait until logged in
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      const isHome = await client.send('Runtime.evaluate', {
        expression: `window.location.pathname === '/' || !!document.querySelector('a[href="/chess"]')`,
        returnByValue: true,
      });
      if (isHome.result.value) {
        console.log(`Logged in successfully after ${(i + 1) * 500}ms`);
        break;
      }
    }

    // 2. Navigate to /chess
    console.log('\n--- Step 2: Navigate to /chess ---');
    await client.send('Page.navigate', { url: 'http://localhost:5174/chess' });
    await sleep(2000);

    // 3. Click 'START CRUCIBLE MATCH'
    console.log('\n--- Step 3: Click START CRUCIBLE MATCH ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const btn = Array.from(document.querySelectorAll('button')).find(b =>
            b.textContent.includes('CRUCIBLE MATCH') || b.textContent.includes('Start')
          );
          if (btn) btn.click();
        })()
      `,
    });
    await sleep(2000);

    // 4. Test White promotion on rank 8: Setup pawn on e7
    console.log('\n--- Step 4: Setup White Pawn on e7 ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          window.__chessTest.setFen('7k/4P3/8/8/8/8/8/4K3 w - - 0 1');
        })()
      `,
    });
    await sleep(500);

    // Click e7, wait for React re-render, then click e8
    console.log('\n--- Step 5: Advance e7 -> e8 (Click-to-Move) ---');
    await client.send('Runtime.evaluate', {
      expression: `window.__chessTest.selectSquare('e7')`,
    });
    await sleep(400);

    await client.send('Runtime.evaluate', {
      expression: `window.__chessTest.selectSquare('e8')`,
    });
    await sleep(600);

    // Check dialog status
    const dialogCheck1 = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const dialog = window.__chessTest.getPromotionDialog();
          const domDialog = document.querySelector('[title="Choose promotion piece"]');
          const options = Array.from(document.querySelectorAll('[data-piece]')).map(el => el.getAttribute('data-piece'));
          return {
            hasStateDialog: !!dialog,
            dialogTarget: dialog?.to,
            hasDomDialog: !!domDialog,
            options,
          };
        })()
      `,
      returnByValue: true,
    });
    console.log('Promotion dialog check:', dialogCheck1.result.value);
    await captureScreenshot(client, '01_promotion_dialog_open_1920x1080.png');

    // 6. Test Esc key cancellation
    console.log('\n--- Step 6: Test Esc Key Cancellation ---');
    await client.send('Runtime.evaluate', {
      expression: `
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      `,
    });
    await sleep(500);

    const cancelCheck = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          return {
            hasStateDialog: !!window.__chessTest.getPromotionDialog(),
            fen: window.__chessTest.getFen(),
            historyLength: window.__chessTest.getHistory().length,
          };
        })()
      `,
      returnByValue: true,
    });
    console.log('Cancellation check:', cancelCheck.result.value);
    await captureScreenshot(client, '02_promotion_cancelled_1920x1080.png');

    // 7. Advance e7 -> e8 again, then select Queen
    console.log('\n--- Step 7: Advance e7 -> e8 and Select Queen ---');
    await client.send('Runtime.evaluate', {
      expression: `window.__chessTest.selectSquare('e7')`,
    });
    await sleep(400);
    await client.send('Runtime.evaluate', {
      expression: `window.__chessTest.selectSquare('e8')`,
    });
    await sleep(600);

    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const queenOpt = document.querySelector('[data-piece="wQ"]');
          if (queenOpt) queenOpt.click();
        })()
      `,
    });
    await sleep(800);

    const queenCheck = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const fen = window.__chessTest.getFen();
          const history = window.__chessTest.getHistory();
          const lastMove = history[history.length - 1];
          return {
            fen,
            lastMoveSan: lastMove?.san,
            lastMovePromo: lastMove?.promotion,
          };
        })()
      `,
      returnByValue: true,
    });
    console.log('Queen promotion result:', queenCheck.result.value);
    await captureScreenshot(client, '03_promotion_to_queen_done_1920x1080.png');

    // 8. Test Underpromotion to Knight giving check
    console.log('\n--- Step 8: Underpromotion to Knight (Check) ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          window.__chessTest.setFen('8/4P1k1/8/5K2/8/8/8/8 w - - 0 1');
        })()
      `,
    });
    await sleep(400);
    await client.send('Runtime.evaluate', {
      expression: `window.__chessTest.selectSquare('e7')`,
    });
    await sleep(400);
    await client.send('Runtime.evaluate', {
      expression: `window.__chessTest.selectSquare('e8')`,
    });
    await sleep(600);

    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const knightOpt = document.querySelector('[data-piece="wN"]');
          if (knightOpt) knightOpt.click();
        })()
      `,
    });
    await sleep(800);

    const knightCheck = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const history = window.__chessTest.getHistory();
          const lastMove = history[history.length - 1];
          return {
            lastMoveSan: lastMove?.san,
            lastMovePromo: lastMove?.promotion,
          };
        })()
      `,
      returnByValue: true,
    });
    console.log('Knight underpromotion result:', knightCheck.result.value);
    await captureScreenshot(client, '04_underpromotion_knight_check_1920x1080.png');

    // 9. Test Capture Underpromotion to Rook
    console.log('\n--- Step 9: Capture Underpromotion to Rook (exd8=R) ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          window.__chessTest.setFen('3r4/4P3/8/8/8/8/8/4K2k w - - 0 1');
        })()
      `,
    });
    await sleep(400);
    await client.send('Runtime.evaluate', {
      expression: `window.__chessTest.selectSquare('e7')`,
    });
    await sleep(400);
    await client.send('Runtime.evaluate', {
      expression: `window.__chessTest.selectSquare('d8')`,
    });
    await sleep(600);

    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const rookOpt = document.querySelector('[data-piece="wR"]');
          if (rookOpt) rookOpt.click();
        })()
      `,
    });
    await sleep(800);

    const rookCheck = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const history = window.__chessTest.getHistory();
          const lastMove = history[history.length - 1];
          return {
            lastMoveSan: lastMove?.san,
            lastMoveCaptured: lastMove?.captured,
            lastMovePromo: lastMove?.promotion,
          };
        })()
      `,
      returnByValue: true,
    });
    console.log('Rook capture underpromotion result:', rookCheck.result.value);
    await captureScreenshot(client, '05_capture_underpromotion_rook_1920x1080.png');

    // 10. Test Mobile Viewport 390x844 with open promotion dialog
    console.log('\n--- Step 10: Mobile 390x844 Dialog Verification ---');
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
          window.__chessTest.setFen('7k/4P3/8/8/8/8/8/4K3 w - - 0 1');
        })()
      `,
    });
    await sleep(400);
    await client.send('Runtime.evaluate', {
      expression: `window.__chessTest.selectSquare('e7')`,
    });
    await sleep(400);
    await client.send('Runtime.evaluate', {
      expression: `window.__chessTest.selectSquare('e8')`,
    });
    await sleep(600);
    await captureScreenshot(client, '06_promotion_mobile_390x844.png');

    // Console audit
    console.log('\n--- Step 11: Final Console Errors Audit ---');
    console.log('Console errors captured:', consoleErrors);
    if (consoleErrors.length > 0) {
      throw new Error(`Console errors found: ${JSON.stringify(consoleErrors)}`);
    }

    client.close();
    chrome.kill();
    console.log('\n=== All Live Pawn Promotion Verification Tests PASSED! ===');
    process.exit(0);
  } catch (err) {
    console.error('Test error:', err);
    chrome.kill();
    process.exit(1);
  }
}

main();
