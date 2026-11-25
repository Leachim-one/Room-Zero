import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_repro_puzzle');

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
  console.log('=== Reproducing Puzzle Piece Movement Bug in Real Browser ===');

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

  const email = `puzzle_repro_${Date.now()}@roomzero.io`;
  const { user } = await registerUser({
    name: 'Repro Trainee',
    email,
    password: 'Password123!',
    timezone: 'Africa/Lagos',
  });
  await resetChessRatingTo400(user._id);

  let client = null;
  const consoleErrors = [];
  const consoleLogs = [];

  try {
    const newTargetRes = await fetch('http://localhost:9222/json/new?about:blank', { method: 'PUT' });
    const target = await newTargetRes.json();
    client = new CDPClient(target.webSocketDebuggerUrl);
    await client.connect();

    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Network.enable');

    client.on('Runtime.consoleAPICalled', (params) => {
      const text = params.args.map((a) => a.value || a.description || '').join(' ');
      if (params.type === 'error') {
        consoleErrors.push(text);
        console.error(`[Browser Error] ${text}`);
      } else {
        consoleLogs.push(text);
      }
    });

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

    // 4. Inspect Puzzle State
    const puzzleDiag = await evalInPage(client, `
      (() => {
        if (!window.__puzzleTest) return { mounted: false };
        const p = window.__puzzleTest.getPuzzle();
        const st = window.__puzzleTest.getStatus();
        const fen = window.__puzzleTest.getFen();
        const promo = window.__puzzleTest.getPromotionDialog();
        const state = window.__puzzleTest.getState();
        return {
          mounted: true,
          puzzle: p,
          status: st,
          fen,
          promotionDialog: promo,
          stateStatus: state.status,
          stepIndex: state.stepIndex,
          solutionMoves: p ? p.solutionMoves : null,
          turn: p ? p.turn : null,
        };
      })()
    `);
    console.log('Puzzle Diagnostics:', JSON.stringify(puzzleDiag, null, 2));

    // 5. Check DOM piece elements and their draggable attributes / pointers
    const domInfo = await evalInPage(client, `
      (() => {
        const board = document.querySelector('[data-boardid]') || document.querySelector('svg') || document.querySelector('.relative.overflow-visible');
        const pieces = Array.from(document.querySelectorAll('[data-piece]'));
        const squares = Array.from(document.querySelectorAll('[data-square]'));
        return {
          hasBoard: Boolean(board),
          piecesCount: pieces.length,
          pieces: pieces.slice(0, 5).map(p => ({
            piece: p.getAttribute('data-piece'),
            draggable: p.getAttribute('draggable'),
            cursor: window.getComputedStyle(p).cursor,
            pointerEvents: window.getComputedStyle(p).pointerEvents,
          })),
          squaresCount: squares.length,
        };
      })()
    `);
    console.log('DOM Info:', JSON.stringify(domInfo, null, 2));

    // 6. Test Click-to-Move simulation
    // Let's find first piece of player's color
    const clickSim = await evalInPage(client, `
      (() => {
        const p = window.__puzzleTest?.getPuzzle();
        if (!p) return { error: 'no puzzle' };
        const playerColor = p.turn === 'white' ? 'w' : 'b';
        // Let's find a square with player's piece
        const pieces = Array.from(document.querySelectorAll('[data-piece]'));
        const playerPiece = pieces.find(el => el.getAttribute('data-piece')?.startsWith(playerColor));
        if (!playerPiece) return { error: 'no player piece found in DOM' };
        
        // Find square parent or attribute
        const squareEl = playerPiece.closest('[data-square]') || playerPiece.parentElement;
        const square = squareEl?.getAttribute('data-square') || playerPiece.getAttribute('data-square');

        // Let's click the piece
        playerPiece.dispatchEvent(new MouseEvent('click', { bubbles: true }));

        // Check if square got selected or highlighted
        const highlights = document.querySelectorAll('[style*="radial-gradient"]');
        return {
          playerColor,
          pieceData: playerPiece.getAttribute('data-piece'),
          square,
          highlightsCount: highlights.length,
        };
      })()
    `);
    console.log('Click Simulation on Piece:', JSON.stringify(clickSim, null, 2));

    // 7. Check if drag/drop works or what happens on drop
    const dragDropSim = await evalInPage(client, `
      (() => {
        const p = window.__puzzleTest?.getPuzzle();
        if (!p) return { error: 'no puzzle' };
        const nextMove = p.solutionMoves[0];
        if (!nextMove) return { error: 'no solution move' };
        const from = nextMove.slice(0, 2);
        const to = nextMove.slice(2, 4);

        // Try __puzzleTest.playMove
        const playRes = window.__puzzleTest.playMove(from, to);
        return {
          attemptedMove: from + '->' + to,
          playRes,
          statusAfter: window.__puzzleTest.getStatus(),
        };
      })()
    `);
    console.log('playMove Simulation:', JSON.stringify(dragDropSim, null, 2));

    // 8. Now check Play and Learn boards to see if they are broken
    console.log('\n--- Checking Play Board ---');
    await evalInPage(client, `
      (() => {
        const buttons = Array.from(document.querySelectorAll('.chess-tab-btn'));
        const playBtn = buttons.find(b => b.textContent.includes('Play') || b.textContent.includes('PLAY'));
        if (playBtn) playBtn.click();
      })();
    `);
    await sleep(1500);

    const playDiag = await evalInPage(client, `
      (() => {
        const pieces = Array.from(document.querySelectorAll('[data-piece]'));
        const whitePieces = pieces.filter(el => el.getAttribute('data-piece')?.startsWith('w'));
        // Try clicking e2 pawn
        const e2Piece = pieces.find(el => (el.closest('[data-square]')?.getAttribute('data-square') === 'e2') || el.getAttribute('data-square') === 'e2');
        if (e2Piece) {
          e2Piece.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }
        const highlights = document.querySelectorAll('[style*="radial-gradient"]');
        return {
          piecesCount: pieces.length,
          whitePiecesCount: whitePieces.length,
          e2PieceFound: Boolean(e2Piece),
          highlightsAfterClick: highlights.length,
        };
      })()
    `);
    console.log('Play Board Diag:', JSON.stringify(playDiag, null, 2));

    console.log('\n--- Checking Learn Board ---');
    await evalInPage(client, `
      (() => {
        const buttons = Array.from(document.querySelectorAll('.chess-tab-btn'));
        const learnBtn = buttons.find(b => b.textContent.includes('Learn') || b.textContent.includes('LEARN'));
        if (learnBtn) learnBtn.click();
      })();
    `);
    await sleep(1500);

    const learnDiag = await evalInPage(client, `
      (() => {
        const pieces = Array.from(document.querySelectorAll('[data-piece]'));
        return {
          piecesCount: pieces.length,
        };
      })()
    `);
    console.log('Learn Board Diag:', JSON.stringify(learnDiag, null, 2));

  } finally {
    if (client) client.close();
    chrome.kill();
    process.exit(0);
  }
}

main().catch(err => {
  console.error('Repro failed with error:', err);
  process.exit(1);
});
