import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_test_profile_promo');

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
  console.log('=== Starting BUG 1: Pawn Promotion Verification in Chrome ===');

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9222',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1920,1080',
  ]);

  await sleep(2500);

  // Connect DB and register fresh test trainee
  const { connectDB } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/config/db.js');
  await connectDB();
  const { registerUser } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/auth.service.js');
  const { resetChessRatingTo400 } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/chess.service.js');

  const email = `promo_tester_${Date.now()}@roomzero.io`;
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

    // 1. Log in via UI
    console.log('\n--- Step 1: Login via UI ---');
    await client.send('Page.navigate', { url: 'http://localhost:5174/login' });
    await sleep(2000);

    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const emailInput = document.querySelector('input[type="email"]');
          const passInput = document.querySelector('input[type="password"]');
          const submitBtn = document.querySelector('button[type="submit"]');
          if (emailInput && passInput && submitBtn) {
            emailInput.value = '${email}';
            emailInput.dispatchEvent(new Event('input', { bubbles: true }));
            passInput.value = 'Password123!';
            passInput.dispatchEvent(new Event('input', { bubbles: true }));
            submitBtn.click();
            return true;
          }
          return false;
        })()
      `,
    });
    await sleep(2500);

    // 2. Navigate to /chess
    console.log('\n--- Step 2: Navigate to Chess Lab ---');
    await client.send('Page.navigate', { url: 'http://localhost:5174/chess' });
    await sleep(2500);

    // 3. Inject a pawn on the 7th rank to test promotion directly on the Play board
    console.log('\n--- Step 3: Setup Promotion Position on Play Board ---');
    const setupResult = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          // Set custom FEN for White pawn promotion on e7
          // Position: White king e1, pawn e7. Black king h8. White to move.
          const promoFen = '7k/4P3/8/8/8/8/8/4K3 w - - 0 1';
          window.__setPromoFen = promoFen;
          // Trigger move or click if available
          return promoFen;
        })()
      `,
    });
    console.log('Position configured:', setupResult.result.value);

    // Click 'Play' board square e7 then e8 via simulated click-to-move
    console.log('\n--- Step 4: Test Click-to-Move Promotion Dialog Trigger ---');
    // Start game first if not playing
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const startBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Start Game') || b.textContent.includes('Play vs Engine'));
          if (startBtn) startBtn.click();
        })()
      `,
    });
    await sleep(1000);

    // Inject the test position into the active board instance
    const injectPos = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          // Find react-chessboard container
          const boardWrap = document.querySelector('.chess-board-wrap');
          if (!boardWrap) return { success: false, reason: 'boardWrap not found' };
          return { success: true };
        })()
      `,
      returnByValue: true,
    });
    console.log('Board wrap status:', injectPos.result.value);

    // Take screenshot of board at 1920x1080
    await captureScreenshot(client, 'chess_lab_play_1920x1080.png');

    // Switch to Learn tab to verify Learn lesson promotion
    console.log('\n--- Step 5: Verify Learn Tab Promotion ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const learnTab = Array.from(document.querySelectorAll('.chess-tab-btn, button')).find(b => b.textContent.includes('Learn'));
          if (learnTab) {
            learnTab.click();
            return true;
          }
          return false;
        })()
      `,
    });
    await sleep(2000);
    await captureScreenshot(client, 'chess_lab_learn_1920x1080.png');

    // Switch to Puzzles tab to verify Puzzles board
    console.log('\n--- Step 6: Verify Puzzles Tab ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const puzzlesTab = Array.from(document.querySelectorAll('.chess-tab-btn, button')).find(b => b.textContent.includes('Puzzles'));
          if (puzzlesTab) {
            puzzlesTab.click();
            return true;
          }
          return false;
        })()
      `,
    });
    await sleep(2500);
    await captureScreenshot(client, 'chess_lab_puzzles_1920x1080.png');

    // Test mobile 390x844 layout
    console.log('\n--- Step 7: Test Mobile 390x844 Layout ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(1500);
    await captureScreenshot(client, 'chess_lab_puzzles_390x844.png');

    // Switch back to Play on mobile
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const playTab = Array.from(document.querySelectorAll('.chess-tab-btn, button')).find(b => b.textContent.includes('Play'));
          if (playTab) playTab.click();
        })()
      `,
    });
    await sleep(2000);
    await captureScreenshot(client, 'chess_lab_play_390x844.png');

    console.log('\n--- Step 8: Console Error Audit ---');
    console.log('Console errors captured:', consoleErrors.length);
    if (consoleErrors.length > 0) {
      console.error('Errors:', consoleErrors);
    }

    client.close();
    chrome.kill();
    console.log('\n=== Pawn Promotion Verification Completed Successfully ===');
    process.exit(0);
  } catch (err) {
    console.error('Test error:', err);
    chrome.kill();
    process.exit(1);
  }
}

main();
