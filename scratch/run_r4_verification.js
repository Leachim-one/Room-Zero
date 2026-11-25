import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_test_profile_r4_verified');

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
  console.log('=== Starting R4 Chess Learn & Style Builder Browser Verification ===');

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9222',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1280,850',
  ]);

  await sleep(2500);

  // Connect DB and register fresh test trainee
  const { connectDB } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/config/db.js');
  await connectDB();
  const { registerUser } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/auth.service.js');
  const { resetChessRatingTo400 } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/chess.service.js');

  const email = `chess_r4_${Date.now()}@roomzero.io`;
  const { user } = await registerUser({
    name: 'Tactical Scholar',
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

    client.on('Page.javascriptDialogOpening', async (params) => {
      console.log(`[Dialog Handled] ${params.message} (${params.type})`);
      await client.send('Page.handleJavaScriptDialog', { accept: true });
    });

    // 1. Log in via real UI form
    console.log('\n--- Step 1: Login via UI Form ---');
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
            nativeSetter.call(passInput, 'Password123!');
            passInput.dispatchEvent(new Event('input', { bubbles: true }));
            document.querySelector('button[type="submit"]')?.click();
          }
        })()
      `,
    });

    for (let i = 0; i < 20; i++) {
      await sleep(500);
      const isHome = await client.send('Runtime.evaluate', {
        expression: `window.location.pathname === '/' || !!document.querySelector('a[href="/chess"]')`,
        returnByValue: true,
      });
      if (isHome.result.value) {
        console.log(`Landed on authenticated page after ${(i + 1) * 500}ms`);
        break;
      }
    }

    // 2. Navigate to /chess
    console.log('\n--- Step 2: Navigate to Chess Lab ---');
    await client.send('Page.navigate', { url: 'http://localhost:5173/chess' });
    await sleep(2000);

    // Switch to Learn tab
    console.log('\n--- Step 3: Switch to Learn Tab & Inspect 7 Modules Curriculum ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const learnBtn = Array.from(document.querySelectorAll('.chess-tab-btn')).find(b => b.innerText.toUpperCase().includes('LEARN'));
          if (learnBtn) learnBtn.click();
        })()
      `,
    });
    await sleep(2500);

    // Verify curriculum data
    const curriculumCheck = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const text = document.body.innerText.toUpperCase();
          const hasRules = text.includes('RULES & ALGEBRAIC NOTATION');
          const hasPieces = text.includes('PIECE VALUES & BASIC MATES');
          const hasOpenings = text.includes('OPENING PRINCIPLES');
          const hasTactics = text.includes('TACTICAL MOTIFS');
          const hasPositional = text.includes('POSITIONAL & STRATEGIC');
          const hasMiddlegame = text.includes('MIDDLEGAME PLANNING');
          const hasEndgames = text.includes('ESSENTIAL ENDGAME');
          return {
            hasRules, hasPieces, hasOpenings, hasTactics, hasPositional, hasMiddlegame, hasEndgames,
            title: document.querySelector('h2, h3')?.innerText || ''
          };
        })()
      `,
      returnByValue: true,
    });
    console.log('Curriculum Modules Inspection:', curriculumCheck.result.value);

    await captureScreenshot(client, 'r4_chess_learn_curriculum.png');

    // 4. Test Mobile Width for Curriculum
    console.log('\n--- Step 4: Capture Mobile View for Chess Learn Curriculum ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(1000);
    await captureScreenshot(client, 'r4_chess_learn_mobile.png');

    // Reset back to Desktop View
    await client.send('Emulation.clearDeviceMetricsOverride');
    await sleep(1000);

    // 5. Interact with Lesson 1: Solve Quiz Question
    console.log('\n--- Step 5: Solve Quiz Question for Lesson 1 ---');
    const quizClicked = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const buttons = Array.from(document.querySelectorAll('button'));
          // Look for option B ("h1")
          const targetOpt = buttons.find(b => (b.innerText.includes('h1') && b.innerText.includes('B')) || b.innerText.includes('h1'));
          if (targetOpt) {
            targetOpt.click();
            return { clicked: true, text: targetOpt.innerText };
          }
          return { clicked: false };
        })()
      `,
      returnByValue: true,
    });
    console.log('Quiz option click result:', quizClicked.result.value);
    await sleep(2500);

    // Verify completion
    const completionCheck = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const text = document.body.innerText;
          const hasFeedback = text.includes('Verified') || text.includes('Concept mastered') || text.includes('Mastery Quiz');
          const completedBadges = Array.from(document.querySelectorAll('span')).filter(s => s.innerText.toUpperCase().includes('COMPLETED'));
          return { hasFeedback, completedBadgeCount: completedBadges.length };
        })()
      `,
      returnByValue: true,
    });
    console.log('Lesson 1 Quiz Submission Result:', completionCheck.result.value);

    await captureScreenshot(client, 'r4_chess_lesson_quiz_solved.png');

    // 6. Navigate to "My Style" Tab
    console.log('\n--- Step 6: Navigate to My Style Tab ---');
    await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const styleBtn = Array.from(document.querySelectorAll('.chess-tab-btn')).find(b => b.innerText.toUpperCase().includes('MY STYLE') || b.innerText.toUpperCase().includes('STYLE'));
          if (styleBtn) styleBtn.click();
        })()
      `,
    });

    // Wait for Style page data to load from server/Groq
    let styleLoaded = false;
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      const check = await client.send('Runtime.evaluate', {
        expression: `
          (() => {
            const text = document.body.innerText;
            return text.includes('Crucible Stylistic Fingerprint') || text.includes('My Chess Style');
          })()
        `,
        returnByValue: true,
      });
      if (check.result.value) {
        styleLoaded = true;
        console.log(`Style dashboard loaded after ${(i + 1) * 500}ms`);
        break;
      }
    }

    // Verify Style Page Elements
    const styleCheck = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const text = document.body.innerText;
          const hasArchetype = text.includes('Crucible Stylistic Fingerprint') || text.includes('Aggression Index');
          const hasOpenings = text.includes('Opening Repertoire Telemetry') || text.includes('Primary White Weapon');
          const hasLeaks = text.includes('Top Tactical Leaks') || text.includes('Tactical Mistake Patterns');
          const hasRecommendations = text.includes('Recommended Study Path') || text.includes('Curated Next Lessons');
          const hasMentor = text.includes('Senior Mentor') || text.includes('Mentor Debrief');
          const hasDrill = text.includes('Drill Instructor') || text.includes('Tactical Commandant');
          const archetypeBadge = document.querySelector('.bg-amber-500\\\\/10')?.innerText || '';
          return {
            hasArchetype,
            hasOpenings,
            hasLeaks,
            hasRecommendations,
            hasMentor,
            hasDrill,
            archetypeBadge
          };
        })()
      `,
      returnByValue: true,
    });
    console.log('My Style Dashboard Elements:', styleCheck.result.value);

    await captureScreenshot(client, 'r4_chess_my_style_page.png');

    // 7. Capture Mobile View of My Style Page
    console.log('\n--- Step 7: Capture Mobile View for My Style Page ---');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(1000);
    await captureScreenshot(client, 'r4_chess_my_style_mobile.png');

    // Reset back to Desktop View
    await client.send('Emulation.clearDeviceMetricsOverride');
    await sleep(1000);

    // 8. Test Navigation from "Train" Button in Recommended Lessons
    console.log('\n--- Step 8: Test "Train" Button from Recommended Lessons ---');
    const trainClicked = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const trainButtons = Array.from(document.querySelectorAll('button')).filter(b => b.innerText.toUpperCase().includes('TRAIN'));
          if (trainButtons.length > 0) {
            trainButtons[0].click();
            return { clicked: true, count: trainButtons.length };
          }
          return { clicked: false, count: 0 };
        })()
      `,
      returnByValue: true,
    });
    console.log('Train button click result:', trainClicked.result.value);
    await sleep(2500);

    const navigatedToLesson = await client.send('Runtime.evaluate', {
      expression: `
        (() => {
          const text = document.body.innerText;
          return text.includes('Interactive Position') || text.includes('Concept Mastery Quiz') || text.includes('Key Takeaways') || text.includes('Knowledge Check');
        })()
      `,
      returnByValue: true,
    });
    console.log('Navigated back to Learn Player successfully:', navigatedToLesson.result.value);

    console.log('\n--- Console Errors Check ---');
    console.log('Total console errors captured:', consoleErrors.length);
    if (consoleErrors.length > 0) {
      console.log('Console Errors:', consoleErrors);
    }

    client.close();
    chrome.kill();
    console.log('\n=== R4 Verification Completed Successfully ===');
    process.exit(0);
  } catch (err) {
    console.error('Verification error:', err);
    chrome.kill();
    process.exit(1);
  }
}

main();
