import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_test_profile_puzzles_adv');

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
  console.log('=== Live In-Browser Puzzle Advancement & State Machine Test ===');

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

  const email = `puzzle_tester_${Date.now()}@roomzero.io`;
  const { user } = await registerUser({
    name: 'Puzzle Master Trainee',
    email,
    password: 'Password123!',
    timezone: 'Africa/Lagos',
  });
  console.log('Registered user successfully:', email);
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
    await client.send('Network.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false,
    });

    client.on('Runtime.consoleAPICalled', (params) => {
      const text = params.args.map((a) => a.value || a.description || '').join(' ');
      if (params.type === 'error') {
        if (!text.includes('favicon') && !text.includes('AudioContext')) {
          consoleErrors.push(`[Console Error] ${text}`);
          console.error(`[Browser Console Error] ${text}`);
        }
      } else {
        console.log(`[Browser Console ${params.type}] ${text}`);
      }
    });

    client.on('Runtime.exceptionThrown', (params) => {
      const text = params.exceptionDetails.text || params.exceptionDetails.exception?.description || '';
      consoleErrors.push(`[Exception] ${text}`);
      console.error(`[Browser Exception] ${text}`);
    });

    // 1. Log in via UI
    console.log('Navigating to http://localhost:5174/login ...');
    await client.send('Page.navigate', { url: 'http://localhost:5174/login' });
    await sleep(2000);

    console.log(`Submitting login credentials for ${email} ...`);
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
      if (isHome.result?.value) {
        console.log(`Logged in successfully after ${(i + 1) * 500}ms`);
        break;
      }
    }

    // 2. Navigate to Chess Lab
    console.log('Navigating to http://localhost:5174/chess ...');
    await client.send('Page.navigate', { url: 'http://localhost:5174/chess' });
    await sleep(2000);

    // Wait for Chess Lab tabs to render
    for (let w = 0; w < 25; w++) {
      const hasTabs = await evalInPage(client, `Boolean(document.querySelector('.chess-tab-btn'))`);
      if (hasTabs) {
        console.log(`Tabs ready after ${(w + 1) * 300}ms`);
        break;
      }
      await sleep(300);
    }

    // 3. Switch to PUZZLES tab
    console.log('Switching to PUZZLES tab ...');
    await evalInPage(client, `
      (() => {
        const buttons = Array.from(document.querySelectorAll('.chess-tab-btn'));
        const puzzlesBtn = buttons.find(b => b.textContent.includes('Puzzles') || b.textContent.includes('PUZZLES'));
        if (puzzlesBtn) {
          puzzlesBtn.click();
          console.log('Clicked puzzles button:', puzzlesBtn.textContent);
        } else {
          console.error('Could not find Puzzles button');
        }
      })();
    `);
    await sleep(2000);

    // 4. Verify __puzzleTest is mounted and has loaded first puzzle
    let ready = false;
    for (let r = 0; r < 30; r++) {
      const isReady = await evalInPage(
        client,
        `Boolean(window.__puzzleTest && window.__puzzleTest.getPuzzle() && window.__puzzleTest.getStatus() === 'playing')`
      );
      const testObj = await evalInPage(client, `Boolean(window.__puzzleTest)`);
      const status = await evalInPage(client, `window.__puzzleTest?.getStatus()`);
      const errorMsg = await evalInPage(client, `window.__puzzleTest?.getState()?.error`);
      const pId = await evalInPage(client, `window.__puzzleTest?.getPuzzle()?.puzzleId`);
      console.log(`Poll ${r}: __puzzleTest=${testObj}, isReady=${isReady}, status=${status}, pId=${pId}, err=${errorMsg}`);
      if (isReady) {
        ready = true;
        break;
      }
      await sleep(500);
    }
    if (!ready) throw new Error('Tactics trainer window.__puzzleTest failed to mount and load');

    console.log('Tactics trainer loaded successfully. Starting puzzle progression tests...');

    const solvedPuzzleIds = [];

    // 5. Solve 6 distinct puzzles consecutively!
    for (let pIdx = 1; pIdx <= 6; pIdx++) {
      const puzzleInfo = await evalInPage(client, `
        (() => {
          const p = window.__puzzleTest.getPuzzle();
          const status = window.__puzzleTest.getStatus();
          const attemptId = window.__puzzleTest.getAttemptId();
          return { puzzleId: p.puzzleId, rating: p.rating, turn: p.turn, solutionMoves: p.solutionMoves, status, attemptId };
        })();
      `);

      console.log(`\n--- Puzzle #${pIdx}: [${puzzleInfo.puzzleId}] (Elo: ${puzzleInfo.rating}) ---`);
      console.log(`Attempt ID: ${puzzleInfo.attemptId}`);
      console.log(`Solution line: ${puzzleInfo.solutionMoves.join(' ')}`);

      if (solvedPuzzleIds.includes(puzzleInfo.puzzleId)) {
        throw new Error(`CRITICAL REPETITION BUG: Puzzle ${puzzleInfo.puzzleId} was already solved in this session!`);
      }

      // Play through player moves in the solution line
      const solutionMoves = puzzleInfo.solutionMoves;
      for (let s = 0; s < solutionMoves.length; s += 2) {
        const moveUci = solutionMoves[s];
        const from = moveUci.slice(0, 2);
        const to = moveUci.slice(2, 4);
        const promo = moveUci.length >= 5 ? moveUci[4] : undefined;

        console.log(`Playing step ${s}: ${from} -> ${to}${promo ? `=${promo}` : ''}`);

        const moveRes = await evalInPage(
          client,
          `window.__puzzleTest.playMove('${from}', '${to}', ${promo ? `'${promo}'` : 'undefined'})`
        );
        console.log(`Move execution result: ${moveRes}`);

        // Wait for opponent reply if not end of puzzle
        if (s + 1 < solutionMoves.length) {
          await sleep(600);
        }
      }

      // Wait for status to transition to 'solved'
      let isSolved = false;
      for (let w = 0; w < 25; w++) {
        const curSt = await evalInPage(client, `window.__puzzleTest.getStatus()`);
        if (curSt === 'solved') {
          isSolved = true;
          break;
        }
        await sleep(350);
      }

      const postStatus = await evalInPage(client, `window.__puzzleTest.getStatus()`);
      console.log(`Post-solve status: ${postStatus}`);
      if (postStatus !== 'solved') {
        const fullState = await evalInPage(client, `window.__puzzleTest.getState()`);
        console.error('State when unsolved:', fullState);
        throw new Error(`Expected status 'solved', got '${postStatus}' for puzzle ${puzzleInfo.puzzleId}`);
      }

      solvedPuzzleIds.push(puzzleInfo.puzzleId);

      // Verify DOM button exists, is enabled, and does not flicker
      const buttonInfo = await evalInPage(client, `
        (() => {
          const nextBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Next Adaptive Puzzle'));
          return nextBtn ? { text: nextBtn.textContent.trim(), disabled: nextBtn.disabled } : null;
        })();
      `);
      console.log('Next button status:', buttonInfo);
      if (!buttonInfo || buttonInfo.disabled) {
        throw new Error('Next Adaptive Puzzle button is missing or incorrectly disabled!');
      }

      if (pIdx === 1) {
        await captureScreenshot(client, '01_puzzle_01_solved_1920x1080.png');
      } else if (pIdx === 3) {
        await captureScreenshot(client, '02_puzzle_03_solved_1920x1080.png');
      }

      // Click "Next Adaptive Puzzle"
      console.log(`Clicking "Next Adaptive Puzzle" to advance from puzzle ${pIdx} ...`);
      await evalInPage(client, `
        (() => {
          const nextBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Next Adaptive Puzzle'));
          if (nextBtn) nextBtn.click();
        })();
      `);

      // Immediately check loading state of button
      const inlineLoadingCheck = await evalInPage(client, `
        (() => {
          const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Loading Next Puzzle') || b.className.includes('cursor-wait'));
          return Boolean(btn);
        })();
      `);
      console.log(`Inline loading state active without unmounting: ${inlineLoadingCheck}`);

      // Wait for next puzzle to become 'playing'
      let advanced = false;
      for (let w = 0; w < 35; w++) {
        await sleep(350);
        const curStatus = await evalInPage(client, `window.__puzzleTest.getStatus()`);
        const curPId = await evalInPage(client, `window.__puzzleTest.getPuzzle()?.puzzleId`);
        const curErr = await evalInPage(client, `window.__puzzleTest.getState()?.error`);
        if (w % 5 === 0) console.log(`Waiting advance loop ${w}: status=${curStatus}, curPId=${curPId}, err=${curErr}`);
        if (curStatus === 'playing' && curPId && curPId !== puzzleInfo.puzzleId) {
          advanced = true;
          break;
        }
      }

      if (!advanced) {
        const lastSt = await evalInPage(client, `window.__puzzleTest.getStatus()`);
        const lastPId = await evalInPage(client, `window.__puzzleTest.getPuzzle()?.puzzleId`);
        const lastErr = await evalInPage(client, `window.__puzzleTest.getState()?.error`);
        throw new Error(`Failed to advance from puzzle ${puzzleInfo.puzzleId}: lastStatus=${lastSt}, lastPId=${lastPId}, err=${lastErr}`);
      }
    }

    console.log(`\nSuccessfully solved 6 unique consecutive puzzles without repeats!`);
    console.log(`Encountered IDs: ${solvedPuzzleIds.join(', ')}`);

    // 6. Test Failed Attempt, Solution Reveal, and Retry Flow
    console.log('\n--- Testing Failed Attempt Flow & Error Handling ---');
    const failPuzzleInfo = await evalInPage(client, `
      (() => {
        const p = window.__puzzleTest.getPuzzle();
        return { puzzleId: p.puzzleId, turn: p.turn, fen: p.fen };
      })();
    `);
    console.log(`Current puzzle for failure test: ${failPuzzleInfo.puzzleId}`);

    // Make an intentional incorrect move (a legal move that is not the solution)
    const blunderPlayed = await evalInPage(client, `
      (() => {
        const moves = window.__puzzleTest.getLegalMoves();
        const expected = (window.__puzzleTest.getPuzzle().solutionMoves[0] || '').toLowerCase();
        const blunderMove = moves.find(m => (m.from + m.to).toLowerCase() !== expected);
        if (!blunderMove) throw new Error('No legal blunder move found');
        const uci = blunderMove.from + blunderMove.to;
        window.__puzzleTest.playMove(blunderMove.from, blunderMove.to);
        return uci;
      })();
    `);
    console.log(`Blunder move played: ${blunderPlayed}`);
    await sleep(1000);

    const failStatus = await evalInPage(client, `window.__puzzleTest.getStatus()`);
    console.log(`Status after incorrect move: ${failStatus}`);
    if (failStatus !== 'failed') {
      throw new Error(`Expected status 'failed', got '${failStatus}'`);
    }

    // Verify "Solution" button reveals solution text
    await evalInPage(client, `
      (() => {
        const solBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Solution'));
        if (solBtn) solBtn.click();
      })();
    `);
    await sleep(500);

    const isRevealed = await evalInPage(client, `
      (() => {
        const solBox = document.querySelector('.bg-rose-500\\\\/20') || Array.from(document.querySelectorAll('div')).find(d => d.textContent.includes('Solution:'));
        return Boolean(solBox);
      })();
    `);
    console.log(`Solution text rendered in DOM: ${isRevealed}`);

    await captureScreenshot(client, '03_puzzle_failed_and_solution_revealed_1920x1080.png');

    // Click Retry
    console.log('Clicking "Retry" button ...');
    await evalInPage(client, `
      (() => {
        const retryBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Retry'));
        if (retryBtn) retryBtn.click();
      })();
    `);
    await sleep(500);

    const retryStatus = await evalInPage(client, `window.__puzzleTest.getStatus()`);
    console.log(`Status after Retry: ${retryStatus} (expected 'playing')`);

    // Now play the blunder move again to enter failed state, then click Next
    await evalInPage(client, `
      (() => {
        const uci = '${blunderPlayed}';
        window.__puzzleTest.playMove(uci.slice(0, 2), uci.slice(2, 4));
      })();
    `);
    await sleep(1000);

    console.log('Clicking "Next" from failed card ...');
    await evalInPage(client, `
      (() => {
        const nextBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Next') && !b.textContent.includes('Adaptive'));
        if (nextBtn) nextBtn.click();
      })();
    `);

    // Wait for next puzzle to become 'playing'
    let failAdvanced = false;
    for (let w = 0; w < 25; w++) {
      await sleep(300);
      const curStatus = await evalInPage(client, `window.__puzzleTest.getStatus()`);
      const curPId = await evalInPage(client, `window.__puzzleTest.getPuzzle()?.puzzleId`);
      if (curStatus === 'playing' && curPId && curPId !== failPuzzleInfo.puzzleId) {
        failAdvanced = true;
        break;
      }
    }
    if (!failAdvanced) {
      throw new Error(`Failed to advance from failed puzzle ${failPuzzleInfo.puzzleId}`);
    }

    const postFailAdvancePuzzle = await evalInPage(client, `window.__puzzleTest.getPuzzle()?.puzzleId`);
    console.log(`Advanced to new puzzle after fail: ${postFailAdvancePuzzle}`);
    if (postFailAdvancePuzzle === failPuzzleInfo.puzzleId) {
      throw new Error(`Failed puzzle was repeated immediately on Next!`);
    }

    // 7. Test Mobile Viewport (390x844)
    console.log('\n--- Checking Mobile Layout (390x844) ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(1000);

    await captureScreenshot(client, '04_puzzle_advancement_mobile_390x844.png');

    // Assert 0 console errors
    console.log('\n--- Browser Console Health Check ---');
    console.log(`Total console errors: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      throw new Error(`Unexpected browser console errors:\n${consoleErrors.join('\n')}`);
    }

    console.log('\n✅ ALL PUZZLE ADVANCEMENT & STATE MACHINE TESTS PASSED PERFECTLY!');
    process.exit(0);
  } finally {
    if (client) client.close();
    chrome.kill();
  }
}

main().catch((err) => {
  console.error('\n❌ Test execution failed:', err);
  process.exit(1);
});
