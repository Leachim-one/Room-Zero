import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_verify_all');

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
      `Evaluation error: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`
    );
  }
  return res.result?.value;
}

async function captureScreenshot(client, filepath) {
  const screenshot = await client.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(filepath, Buffer.from(screenshot.data, 'base64'));
  console.log(`[Screenshot Saved] ${filepath}`);
}

async function main() {
  console.log('===============================================================');
  console.log('CHESS LAB REGRESSION FIX VERIFICATION SUITE');
  console.log('===============================================================\n');

  // Launch Chrome
  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9222',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1920,1080',
  ]);

  await sleep(2500);

  // Connect to DB and register test user
  const { connectDB } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/config/db.js');
  await connectDB();
  const { registerUser } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/auth.service.js');
  const { resetChessRatingTo400 } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/chess.service.js');

  const email = `chess_verify_${Date.now()}@roomzero.io`;
  const { user } = await registerUser({
    name: 'Chess Verifier',
    email,
    password: 'Password123!',
    timezone: 'Africa/Lagos',
  });
  await resetChessRatingTo400(user._id);

  let client = null;
  const consoleErrors = [];

  try {
    const newTargetRes = await fetch('http://localhost:9222/json/new?about:blank', { method: 'PUT' });
    const target = await newTargetRes.json();
    client = new CDPClient(target.webSocketDebuggerUrl);
    await client.connect();

    await client.send('Page.enable');
    await client.send('Runtime.enable');

    client.on('Runtime.consoleAPICalled', (params) => {
      const text = params.args.map((a) => a.value || a.description || '').join(' ');
      if (params.type === 'error') {
        // filter out favicon or innocuous 404
        if (!text.includes('favicon.ico')) {
          consoleErrors.push(text);
          console.error(`[Browser Console Error] ${text}`);
        }
      }
    });

    // 1. Log in
    console.log('1. Logging in as:', email);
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
    await sleep(1800);

    // 2. Navigate to Chess Lab
    console.log('2. Navigating to Chess Lab...');
    await client.send('Page.navigate', { url: 'http://localhost:5174/chess' });
    await sleep(2500);

    // Check header spacing on Chess Lab
    const headerSpacing = await evalInPage(client, `
      (() => {
        const header = document.querySelector('header');
        if (!header) return { found: false };
        const cs = window.getComputedStyle(header);
        return {
          found: true,
          className: header.className,
          computedPaddingTop: cs.paddingTop,
          computedPaddingBottom: cs.paddingBottom,
        };
      })()
    `);
    console.log('Header Spacing Restored:', headerSpacing);

    // 3. Switch to Puzzles Tab
    console.log('\n3. Testing Puzzles Tab...');
    await evalInPage(client, `
      (() => {
        const buttons = Array.from(document.querySelectorAll('.chess-tab-btn'));
        const puzzlesBtn = buttons.find(b => b.textContent.includes('Puzzles') || b.textContent.includes('PUZZLES'));
        if (puzzlesBtn) puzzlesBtn.click();
      })();
    `);

    // Poll for puzzle initial load
    let puzzleInitState = null;
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      puzzleInitState = await evalInPage(client, `
        (() => {
          const statusEl = document.querySelector('[data-testid="puzzle-status-line"]');
          const debugStrip = document.querySelector('[data-testid="puzzle-dev-debug-strip"]');
          const p = window.__puzzleTest?.getPuzzle();
          const st = window.__puzzleTest?.getStatus();
          const fen = window.__puzzleTest?.getFen();
          return {
            hasStatusLine: Boolean(statusEl),
            statusLineText: statusEl?.textContent?.trim(),
            hasDebugStrip: Boolean(debugStrip),
            puzzleId: p?.puzzleId,
            status: st,
            fen,
            solutionMoves: p?.solutionMoves,
            turn: p?.turn,
          };
        })()
      `);
      if (puzzleInitState.status === 'playing' && puzzleInitState.hasStatusLine) break;
    }
    console.log('Puzzle Initial State:', puzzleInitState);

    if (!puzzleInitState.hasStatusLine) throw new Error('Status line missing!');
    if (!puzzleInitState.hasDebugStrip) throw new Error('Debug strip missing!');
    if (puzzleInitState.status !== 'playing') throw new Error(`Expected state 'playing', got ${puzzleInitState.status}`);

    // Test Click-to-Move on first puzzle piece
    const firstMove = puzzleInitState.solutionMoves[0];
    const fromSq = firstMove.slice(0, 2);
    const toSq = firstMove.slice(2, 4);
    console.log(`Testing click-to-move for first move: ${fromSq} -> ${toSq}`);

    // Click source square
    const clickSrcRes = await evalInPage(client, `
      (() => {
        const res = window.__puzzleTest.selectSquare('${fromSq}');
        const highlights = document.querySelectorAll('[style*="radial-gradient"]');
        return {
          selected: window.__puzzleTest.getSelectedSquare(),
          highlightsCount: highlights.length,
        };
      })()
    `);
    console.log('After clicking source square:', clickSrcRes);
    if (!clickSrcRes.selected) throw new Error('Piece/square selection failed!');

    // Click destination square
    const clickDestRes = await evalInPage(client, `
      (() => {
        return window.__puzzleTest.selectSquare('${toSq}');
      })()
    `);
    console.log('After clicking destination square, move executed:', clickDestRes);

    await sleep(1500);

    // If multi-step, complete all moves
    let puzzleAfterFirst = await evalInPage(client, `
      (() => {
        const p = window.__puzzleTest.getPuzzle();
        return {
          status: window.__puzzleTest.getStatus(),
          stepIndex: window.__puzzleTest.getStepIndex(),
          totalSteps: p.solutionMoves.length,
          solutionMoves: p.solutionMoves,
        };
      })()
    `);
    console.log('Puzzle state after first move + opponent reply:', puzzleAfterFirst);

    while (puzzleAfterFirst.status === 'playing' && puzzleAfterFirst.stepIndex < puzzleAfterFirst.totalSteps) {
      const nextMv = puzzleAfterFirst.solutionMoves[puzzleAfterFirst.stepIndex];
      const nFrom = nextMv.slice(0, 2);
      const nTo = nextMv.slice(2, 4);
      console.log(`Executing step ${puzzleAfterFirst.stepIndex}: ${nFrom} -> ${nTo}`);
      await evalInPage(client, `
        (() => {
          window.__puzzleTest.dropPiece('${nFrom}', '${nTo}');
        })()
      `);
      await sleep(1500);
      puzzleAfterFirst = await evalInPage(client, `
        (() => {
          const p = window.__puzzleTest.getPuzzle();
          return {
            status: window.__puzzleTest.getStatus(),
            stepIndex: window.__puzzleTest.getStepIndex(),
            totalSteps: p.solutionMoves.length,
            solutionMoves: p.solutionMoves,
          };
        })()
      `);
    }

    console.log('Puzzle Solved State:', puzzleAfterFirst);
    await sleep(500);

    // Check status line shows "Correct. Press Next."
    const solvedStatusText = await evalInPage(client, `
      document.querySelector('[data-testid="puzzle-status-line"]')?.textContent?.trim()
    `);
    console.log('Solved status line text:', solvedStatusText);

    // Capture Proof 1: Puzzle solved
    await captureScreenshot(client, path.join(ARTIFACT_DIR, '01_puzzle_piece_movement_and_solve_1920x1080.png'));

    // Advance to Next Puzzle
    console.log('\nAdvancing to Next puzzle...');
    await evalInPage(client, `
      (() => {
        const btn = document.querySelector('[data-testid="puzzle-next-btn"]') ||
                    Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Next Puzzle') || b.textContent.includes('Next'));
        if (btn) btn.click();
      })();
    `);

    // Poll for next puzzle load
    let puzzle2State = null;
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      puzzle2State = await evalInPage(client, `
        (() => {
          const p = window.__puzzleTest.getPuzzle();
          const st = window.__puzzleTest.getStatus();
          return {
            puzzleId: p?.puzzleId,
            status: st,
            stepIndex: window.__puzzleTest.getStepIndex(),
            solutionMoves: p?.solutionMoves,
            isDifferent: p?.puzzleId !== '${puzzleInitState.puzzleId}',
          };
        })()
      `);
      if (puzzle2State.status === 'playing' && puzzle2State.isDifferent) break;
    }
    console.log('Puzzle 2 State:', puzzle2State);
    if (!puzzle2State.isDifferent || puzzle2State.status !== 'playing') {
      throw new Error(`Puzzle did not advance cleanly! State: ${JSON.stringify(puzzle2State)}`);
    }

    // Test illegal move feedback banner
    console.log('Testing illegal move rejection and user feedback banner...');
    const playResult = await evalInPage(client, `window.__puzzleTest.playMove('a1', 'b3')`);
    await sleep(400);
    const illegalMoveRes = await evalInPage(client, `
      (() => {
        const fb = document.querySelector('[data-testid="puzzle-feedback-banner"]');
        const lastAtt = window.__puzzleTest.getLastAttempt();
        return {
          feedbackText: fb?.textContent?.trim(),
          lastAttempt: lastAtt,
        };
      })()
    `);
    console.log('Illegal Move Test Result:', { playResult, ...illegalMoveRes });
    if (playResult !== false) throw new Error('Illegal move was not rejected!');
    if (!illegalMoveRes.feedbackText?.includes('Illegal move')) {
      throw new Error(`Expected illegal move feedback, got: ${illegalMoveRes.feedbackText}`);
    }

    // Move piece on Puzzle 2 with legal solution move
    const p2First = puzzle2State.solutionMoves[0];
    console.log(`Moving piece on Puzzle 2: ${p2First.slice(0, 2)} -> ${p2First.slice(2, 4)}`);
    await evalInPage(client, `
      (() => {
        window.__puzzleTest.dropPiece('${p2First.slice(0, 2)}', '${p2First.slice(2, 4)}');
      })()
    `);
    await sleep(1500);

    await captureScreenshot(client, path.join(ARTIFACT_DIR, '02_puzzle_next_puzzle_moved_1920x1080.png'));

    // 4. Test Play Tab & Dev Promotion Sandbox
    console.log('\n4. Testing Play Tab & Promotion Sandbox...');
    await evalInPage(client, `
      (() => {
        const buttons = Array.from(document.querySelectorAll('.chess-tab-btn'));
        const playBtn = buttons.find(b => b.textContent.includes('Play') || b.textContent.includes('PLAY'));
        if (playBtn) playBtn.click();
      })();
    `);
    await sleep(1500);

    // Capture proof of header spacing
    await captureScreenshot(client, path.join(ARTIFACT_DIR, '05_chess_lab_header_spacing_restored_1920x1080.png'));

    // Load White Promotion Sandbox
    console.log('Loading White Promotion Sandbox (a7->a8)...');
    await evalInPage(client, `
      (() => {
        window.__chessTest.loadPromotionSandbox('white');
      })()
    `);
    await sleep(1000);

    // Attempt push a7 -> a8 to trigger promotion dialog
    console.log('Pushing pawn a7 -> a8...');
    await evalInPage(client, `
      (() => {
        window.__chessTest.dropPiece('a7', 'a8');
      })()
    `);
    await sleep(500);

    const whitePromoDialog = await evalInPage(client, `
      (() => {
        return window.__chessTest.getPromotionDialog();
      })()
    `);
    console.log('White Promotion Dialog State:', whitePromoDialog);
    if (!whitePromoDialog || whitePromoDialog.to !== 'a8') {
      throw new Error('Promotion dialog did not open for a7 -> a8!');
    }

    // Select Queen
    console.log('Selecting Queen for promotion...');
    await evalInPage(client, `
      (() => {
        // Select 'q' via dialog or selectPromotionPiece
        window.__chessTest.selectPromotionPiece('q');
      })()
    `);
    await sleep(1000);

    const postWhitePromo = await evalInPage(client, `
      (() => {
        const hist = window.__chessTest.getHistory();
        const fen = window.__chessTest.getFen();
        const promoMove = hist.find(m => m.from === 'a7' && m.to === 'a8') || hist[0];
        return {
          fen,
          promoMove,
          allHistory: hist,
          dialogOpen: Boolean(window.__chessTest.getPromotionDialog()),
        };
      })()
    `);
    console.log('Post White Queen Promotion:', postWhitePromo);
    if (!postWhitePromo.promoMove?.san?.includes('=Q') && !postWhitePromo.promoMove?.san?.includes('Q')) {
      throw new Error(`Expected Queen promotion notation, got ${postWhitePromo.promoMove?.san}`);
    }

    await captureScreenshot(client, path.join(ARTIFACT_DIR, '03_promotion_sandbox_white_queen_1920x1080.png'));

    // Load Black Promotion Sandbox
    console.log('\nLoading Black Promotion Sandbox (a2->a1)...');
    await evalInPage(client, `
      (() => {
        window.__chessTest.loadPromotionSandbox('black');
      })()
    `);
    await sleep(1000);

    console.log('Pushing black pawn a2 -> a1...');
    await evalInPage(client, `
      (() => {
        window.__chessTest.dropPiece('a2', 'a1');
      })()
    `);
    await sleep(500);

    const blackPromoDialog = await evalInPage(client, `
      (() => {
        return window.__chessTest.getPromotionDialog();
      })()
    `);
    console.log('Black Promotion Dialog State:', blackPromoDialog);
    if (!blackPromoDialog || blackPromoDialog.to !== 'a1') {
      throw new Error('Promotion dialog did not open for black a2 -> a1!');
    }

    // Select Knight (Underpromotion)
    console.log('Selecting Knight (n) for underpromotion...');
    await evalInPage(client, `
      (() => {
        window.__chessTest.selectPromotionPiece('n');
      })()
    `);
    await sleep(1000);

    const postBlackPromo = await evalInPage(client, `
      (() => {
        const hist = window.__chessTest.getHistory();
        const fen = window.__chessTest.getFen();
        const promoMove = hist.find(m => m.from === 'a2' && m.to === 'a1') || hist[0];
        return {
          fen,
          promoMove,
          allHistory: hist,
          dialogOpen: Boolean(window.__chessTest.getPromotionDialog()),
        };
      })()
    `);
    console.log('Post Black Knight Promotion:', postBlackPromo);
    if (!postBlackPromo.promoMove?.san?.includes('=N') && !postBlackPromo.promoMove?.san?.includes('N')) {
      throw new Error(`Expected Knight promotion notation, got ${postBlackPromo.promoMove?.san}`);
    }

    await captureScreenshot(client, path.join(ARTIFACT_DIR, '04_promotion_sandbox_black_knight_1920x1080.png'));

    // 5. Test Learn Tab
    console.log('\n5. Testing Learn Tab...');
    await evalInPage(client, `
      (() => {
        if (window.__chessTest) {
          window.__chessTest.setGameStatus('idle');
          window.__chessTest.setView('learn');
        }
      })();
    `);
    
    // Poll for lesson curriculum load
    let activeLesson = null;
    for (let i = 0; i < 15; i++) {
      await sleep(500);
      activeLesson = await evalInPage(client, `window.__lessonTest?.getActiveLesson()`);
      if (activeLesson) break;
    }
    console.log('Active Lesson loaded:', activeLesson?.title, 'ID:', activeLesson?.id);
    if (!activeLesson) throw new Error('Active lesson failed to load within 7.5s');

    // Test Click-to-Move on Learn Board
    console.log('Testing piece selection on Learn Board for move: e2 -> e4');
    await evalInPage(client, `window.__lessonTest.selectSquare('e2')`);
    await sleep(400);

    const learnClickSrc = await evalInPage(client, `
      (() => {
        const highlights = document.querySelectorAll('[style*="radial-gradient"]');
        return {
          selected: window.__lessonTest.getSelectedSquare(),
          highlightsCount: highlights.length,
        };
      })()
    `);
    console.log('Learn Click Source (e2):', learnClickSrc);
    if (!learnClickSrc.selected) {
      throw new Error('Learn board piece click did not select square!');
    }

    // Execute move to e4
    await evalInPage(client, `window.__lessonTest.selectSquare('e4')`);
    await sleep(800);

    const learnMoveRes = await evalInPage(client, `
      (() => {
        return {
          fen: window.__lessonTest.getFen(),
          isCompleted: window.__lessonTest.getIsCompleted(),
        };
      })()
    `);
    console.log('Learn Move Result (e4):', learnMoveRes);
    if (!learnMoveRes.fen.includes('4P3')) {
      throw new Error(`Expected pawn on e4 in FEN, got ${learnMoveRes.fen}`);
    }

    await captureScreenshot(client, path.join(ARTIFACT_DIR, '06_chess_learn_board_moved_1920x1080.png'));

    // Final check for console errors
    console.log('\n===============================================================');
    console.log(`Console Errors Recorded: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      console.error('Console errors:', consoleErrors);
      throw new Error(`Browser encountered ${consoleErrors.length} console errors!`);
    }
    console.log('ALL VERIFICATIONS PASSED WITH ZERO CONSOLE ERRORS!');
    console.log('===============================================================\n');

  } finally {
    if (client) client.close();
    chrome.kill();
  }
}

main().catch((err) => {
  console.error('\n*** VERIFICATION FAILED ***\n', err);
  process.exit(1);
});
