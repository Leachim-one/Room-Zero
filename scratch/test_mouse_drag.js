import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_drag_test');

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

async function evalInPage(client, expression) {
  const res = await client.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) {
    throw new Error(
      `Evaluation error: ${res.exceptionDetails.text || res.exceptionDetails.exception?.description}`
    );
  }
  return res.result?.value;
}

async function main() {
  console.log('=== Testing Real Mouse Drag in Browser for Puzzles ===');

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9222',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1920,1080',
  ]);

  await sleep(2500);

  // Register fresh trainee
  const { connectDB } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/config/db.js');
  await connectDB();
  const { registerUser } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/auth.service.js');
  const { resetChessRatingTo400 } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/chess.service.js');

  const email = `drag_tester_${Date.now()}@roomzero.io`;
  const { user } = await registerUser({
    name: 'Drag Tester',
    email,
    password: 'Password123!',
    timezone: 'Africa/Lagos',
  });
  await resetChessRatingTo400(user._id);

  let client = null;

  try {
    const newTargetRes = await fetch('http://localhost:9222/json/new?about:blank', { method: 'PUT' });
    const target = await newTargetRes.json();
    client = new CDPClient(target.webSocketDebuggerUrl);
    await client.connect();

    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Network.enable');

    // 1. Log in
    await client.send('Page.navigate', { url: 'http://localhost:5174/login' });
    await sleep(1500);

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

    await sleep(1500);

    // 2. Navigate to /chess
    await client.send('Page.navigate', { url: 'http://localhost:5174/chess' });
    await sleep(2000);

    // 3. Switch to PUZZLES tab
    await evalInPage(client, `
      (() => {
        const buttons = Array.from(document.querySelectorAll('.chess-tab-btn'));
        const puzzlesBtn = buttons.find(b => b.textContent.includes('Puzzles') || b.textContent.includes('PUZZLES'));
        if (puzzlesBtn) puzzlesBtn.click();
      })();
    `);

    await sleep(2000);

    // Get coordinates of the source piece and target square for the puzzle move
    const coords = await evalInPage(client, `
      (() => {
        const p = window.__puzzleTest.getPuzzle();
        const sol = p.solutionMoves[0];
        const fromSq = sol.slice(0, 2);
        const toSq = sol.slice(2, 4);

        const fromEl = document.querySelector(\`[data-square="\${fromSq}"]\`);
        const toEl = document.querySelector(\`[data-square="\${toSq}"]\`);

        const fromPiece = document.querySelector(\`[data-square="\${fromSq}"] [data-piece]\`) ||
                          document.querySelector(\`[data-piece][data-square="\${fromSq}"]\`) ||
                          fromEl;

        const fromRect = (fromPiece || fromEl).getBoundingClientRect();
        const toRect = toEl.getBoundingClientRect();

        return {
          puzzleId: p.puzzleId,
          solutionMove: sol,
          fromSq,
          toSq,
          from: {
            x: fromRect.left + fromRect.width / 2,
            y: fromRect.top + fromRect.height / 2,
            width: fromRect.width,
            height: fromRect.height,
          },
          to: {
            x: toRect.left + toRect.width / 2,
            y: toRect.top + toRect.height / 2,
            width: toRect.width,
            height: toRect.height,
          },
        };
      })()
    `);
    console.log('Move target coordinates:', coords);

    // Check what element is at (from.x, from.y)
    const elementAtPoint = await evalInPage(client, `
      (() => {
        const el = document.elementFromPoint(${coords.from.x}, ${coords.from.y});
        return {
          tagName: el?.tagName,
          className: el?.className,
          dataPiece: el?.getAttribute('data-piece'),
          dataSquare: el?.getAttribute('data-square'),
          outerHTML: el?.outerHTML?.slice(0, 150),
        };
      })()
    `);
    console.log('Element at from point:', elementAtPoint);

    // Dispatch real mouse drag: down at from -> move to to -> up at to
    console.log('Dispatching mouse drag events...');
    await client.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: coords.from.x,
      y: coords.from.y,
    });
    await sleep(50);
    await client.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      button: 'left',
      buttons: 1,
      x: coords.from.x,
      y: coords.from.y,
    });
    await sleep(100);

    // Move in 5 steps to destination
    for (let i = 1; i <= 5; i++) {
      const curX = coords.from.x + (coords.to.x - coords.from.x) * (i / 5);
      const curY = coords.from.y + (coords.to.y - coords.from.y) * (i / 5);
      await client.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        button: 'left',
        buttons: 1,
        x: curX,
        y: curY,
      });
      await sleep(50);
    }

    await sleep(100);
    await client.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      button: 'left',
      buttons: 0,
      x: coords.to.x,
      y: coords.to.y,
    });
    await sleep(800);

    const postDragState = await evalInPage(client, `
      (() => {
        return {
          fen: window.__puzzleTest.getFen(),
          status: window.__puzzleTest.getStatus(),
          stepIndex: window.__puzzleTest.getStepIndex(),
        };
      })()
    `);
    console.log('Post Drag State:', postDragState);

  } finally {
    if (client) client.close();
    chrome.kill();
    process.exit(0);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
