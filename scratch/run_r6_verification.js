import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\ojiom\\.gemini\\antigravity\\brain\\a0b6430d-cf0a-4594-8968-41f955890e46';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PROFILE = path.join(ARTIFACT_DIR, 'scratch', 'chrome_test_profile_r6');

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
  console.log(`📸 [Screenshot Captured] ${filename}`);
  return filePath;
}

async function setViewport(client, width, height, isMobile = false) {
  await client.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: isMobile,
  });
  await sleep(400);
}

async function evaluate(client, expression) {
  const trimmed = expression.trim();
  let wrappedExpr;
  if (trimmed.startsWith('(')) {
    wrappedExpr = trimmed;
  } else if (
    trimmed.includes('const ') ||
    trimmed.includes('let ') ||
    trimmed.includes('var ') ||
    trimmed.includes(';') ||
    trimmed.includes('\n')
  ) {
    wrappedExpr = `(() => {\n${trimmed}\n})()`;
  } else {
    wrappedExpr = `(() => {\nreturn (${trimmed});\n})()`;
  }

  const res = await client.send('Runtime.evaluate', {
    expression: wrappedExpr,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) {
    const desc =
      res.exceptionDetails.exception?.description ||
      res.exceptionDetails.text ||
      JSON.stringify(res.exceptionDetails);
    throw new Error(`Eval error: ${desc}`);
  }
  return res.result?.value;
}

async function waitForCondition(client, conditionExpr, timeoutMs = 15000, pollIntervalMs = 250) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const ok = await evaluate(client, conditionExpr);
      if (ok) return true;
    } catch (e) {
      // Continue polling
    }
    await sleep(pollIntervalMs);
  }
  throw new Error(`Timeout waiting for condition: ${conditionExpr}`);
}

async function main() {
  console.log('=== Starting R6 Languages & Word Catalogue Browser Verification ===');

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9222',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1280,850',
  ]);

  await sleep(2500);

  // 1. Connect DB and register fresh test trainee with full unlocks
  const { connectDB } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/config/db.js');
  await connectDB();
  const { registerUser, loginUser } = await import('file:///C:/Users/ojiom/Desktop/White Room/server/src/services/auth.service.js');

  const email = `languages_r6_${Date.now()}@roomzero.io`;
  const { user } = await registerUser({
    name: 'Polyglot Scholar',
    email,
    password: 'Password123!',
    timezone: 'Africa/Lagos',
  });
  console.log('Registered user successfully:', email);

  const loginRes = await loginUser({ email, password: 'Password123!' });
  const token = loginRes.token;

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
        if (!text.includes('AudioContext') && !text.includes('favicon') && !text.includes('speechSynthesis')) {
          consoleErrors.push(text);
          console.warn(`[Browser Console Error] ${text}`);
        }
      }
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
        expression: `window.location.pathname === '/' || !!document.querySelector('a[href="/languages"]')`,
        returnByValue: true,
      });
      if (isHome.result?.value) {
        console.log(`Landed on authenticated page after ${(i + 1) * 500}ms`);
        break;
      }
    }

    // ─────────────────────────────────────────────────────────────
    // TEST CASE 1: Word Catalogue with Filters & Rich Word Cards
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Test 1: French Word Catalogue with Filters ---');
    await client.send('Page.navigate', { url: 'http://localhost:5173/languages' });
    await sleep(3000);
    const pageText = await evaluate(client, `document.body.innerText`);
    const pageUrl = await evaluate(client, `window.location.href`);
    console.log('Current URL:', pageUrl);
    console.log('Page Text snippet:', (pageText || '').slice(0, 300));
    const buttonList = await evaluate(client, `Array.from(document.querySelectorAll('button')).map(b => b.innerText)`);
    console.log('Available buttons on page:', buttonList);
    await waitForCondition(client, `document.body.innerText.toUpperCase().includes('LANGUAGE CRUCIBLE')`);
    await sleep(800);

    // Switch to French sub-track if not already selected
    await evaluate(client, `
      const buttons = Array.from(document.querySelectorAll('button'));
      const frBtn = buttons.find(b => (b.textContent || '').includes('Français'));
      if (frBtn) {
        frBtn.click();
        frBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      }
    `);
    await sleep(1000);
    const btnsAfterFr = await evaluate(client, `Array.from(document.querySelectorAll('button')).map(b => b.innerText)`);
    console.log('Buttons after French track click:', btnsAfterFr);

    // Click "Dictionary & Catalogue" mode button
    await evaluate(client, `
      const buttons = Array.from(document.querySelectorAll('button'));
      const catBtn = buttons.find(b => (b.textContent || '').includes('Dictionary & Catalogue'));
      if (catBtn) {
        catBtn.click();
        catBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      }
    `);
    await sleep(1000);
    const btnsAfterCat = await evaluate(client, `Array.from(document.querySelectorAll('button')).map(b => b.innerText)`);
    console.log('Buttons after Catalogue mode click:', btnsAfterCat);

    await waitForCondition(client, `document.body.innerText.toUpperCase().includes('CATALOGUE ENTRIES')`);

    // Capture Desktop View of Catalogue
    await setViewport(client, 1280, 850);
    await captureScreenshot(client, 'r6_word_catalogue_filters_desktop.png');

    // Capture Mobile View of Catalogue
    await setViewport(client, 390, 844, true);
    await captureScreenshot(client, 'r6_word_catalogue_filters_mobile.png');

    // ─────────────────────────────────────────────────────────────
    // TEST CASE 2: Word Detail Modal (IPA, Gender, Etymology, Plural)
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Test 2: Word Detail Modal Inspection ---');
    await setViewport(client, 1280, 850);

    // Click "Details" on the first card
    await evaluate(client, `
      const detailBtns = Array.from(document.querySelectorAll('button')).filter(b => (b.innerText || '').toUpperCase().includes('DETAILS'));
      if (detailBtns.length > 0) detailBtns[0].click();
    `);
    await sleep(800);

    await waitForCondition(client, `document.body.innerText.toUpperCase().includes('ETYMOLOGY') || document.body.innerText.toUpperCase().includes('MORPHOLOGICAL')`);
    await captureScreenshot(client, 'r6_word_detail_modal.png');

    // Click "Practice this Word Now" inside the modal
    await evaluate(client, `
      const practiceBtn = Array.from(document.querySelectorAll('button')).find(b => (b.innerText || '').toUpperCase().includes('PRACTICE THIS WORD NOW'));
      if (practiceBtn) practiceBtn.click();
    `);
    await sleep(800);

    await waitForCondition(client, `document.body.innerText.toUpperCase().includes('DICTIONARY CHALLENGE')`);
    await captureScreenshot(client, 'r6_word_trial_active.png');

    // ─────────────────────────────────────────────────────────────
    // TEST CASE 3: English Spelling Track with Dictation & Why Notes
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Test 3: English Spelling Track with Why Notes ---');
    await client.send('Page.navigate', { url: 'http://localhost:5173/drills' });
    await waitForCondition(client, `document.body.innerText.toUpperCase().includes('MENTAL MATHS') || document.body.innerText.toUpperCase().includes('ENGAGE CRUCIBLE')`);
    await sleep(600);

    // Select English Spelling track
    await evaluate(client, `
      const trackBtns = Array.from(document.querySelectorAll('button'));
      const enBtn = trackBtns.find(b => (b.innerText || '').toUpperCase().includes('ENGLISH SPELLING'));
      if (enBtn) {
        enBtn.click();
        enBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      }
    `);

    // Wait for English Spelling session to load and briefing header to update
    await waitForCondition(client, `
      document.body.innerText.includes('English Spelling //')
    `, 10000);
    console.log('English Spelling session loaded! Briefing title active.');

    // Click "Engage Crucible"
    const clickResult = await evaluate(client, `
      const buttons = Array.from(document.querySelectorAll('button'));
      const engageBtn = buttons.find(b => (b.textContent || '').toUpperCase().includes('ENGAGE CRUCIBLE'));
      if (!engageBtn) return 'BUTTON_NOT_FOUND: ' + buttons.map(b => b.textContent.trim()).join(' | ');
      engageBtn.click();
      return 'CLICKED: ' + engageBtn.textContent.trim();
    `);
    console.log('Engage click result:', clickResult);

    // Wait for drill input to be mounted and active query to be visible
    await waitForCondition(client, `
      !!document.querySelector('input[type="text"]') && (document.body.innerText.includes('Query') || document.body.innerText.includes('LISTEN TO WORD'))
    `, 10000);
    console.log('English drill active! Answering questions...');

    // In active drill: submit answers (including intentional error "necesary" to trigger Why diagnostic note)
    for (let i = 0; i < 15; i++) {
      await sleep(700);
      const loopStatus = await evaluate(client, `
        const qMatch = (document.body.innerText.match(/Query \\d+ of \\d+/) || [''])[0];
        const isDone = document.body.innerText.toUpperCase().includes('QUERY BREAKDOWN') || document.body.innerText.toUpperCase().includes('ADAPTATION OUTCOME');
        return { qMatch, isDone };
      `);
      console.log(`Drill Step ${i}:`, JSON.stringify(loopStatus));

      if (loopStatus.isDone) {
        console.log(`All queries submitted, results reached at step ${i}!`);
        break;
      }

      await evaluate(client, `
        const input = document.querySelector('input[type="text"]');
        if (input) {
          input.focus();
          const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          nativeSetter.call(input, "necesary");
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
        }
      `);
    }

    await waitForCondition(client, `document.body.innerText.toUpperCase().includes('QUERY BREAKDOWN')`, 15000);
    await sleep(1000);

    // Scroll to Query Breakdown showing Why diagnostic note
    await evaluate(client, `
      const breakdown = document.querySelector('h3');
      if (breakdown) breakdown.scrollIntoView({ behavior: 'instant', block: 'center' });
    `);
    await sleep(500);

    await captureScreenshot(client, 'r6_english_spelling_drill_desktop.png');

    // ─────────────────────────────────────────────────────────────
    // TEST CASE 4: Writing Chamber Target Catalogue Words & Form Evaluation
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Test 4: Writing Chamber Target Catalogue Words & Real-time Grader ---');
    await client.send('Page.navigate', { url: 'http://localhost:5173/writing' });
    await waitForCondition(client, `document.body.innerText.toUpperCase().includes('WRITING CHAMBER')`);
    await sleep(800);

    // Verify Target Catalogue Vocabulary box is rendered
    await waitForCondition(client, `document.body.innerText.toUpperCase().includes('TARGET CATALOGUE VOCABULARY')`);

    // Type French text using target catalogue words
    await evaluate(client, `
      const textarea = document.querySelector('textarea');
      if (textarea) {
        const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
        if (textarea._valueTracker) textarea._valueTracker.setValue('');
        nativeSetter.call(textarea, "Chaque matin à la maison, je commence par dire bonjour à tout le monde. Ces travaux constants me permettent de progresser avec rigueur et discipline.");
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        textarea.dispatchEvent(new Event('change', { bubbles: true }));
      }
    `);
    await sleep(800);

    // Capture Real-time detected forms
    await captureScreenshot(client, 'r6_writing_target_words_desktop.png');

    // Click "Evaluate (Ctrl+Enter)"
    console.log('Submitting French composition for evaluation...');
    const submitInfo = await evaluate(client, `
      const submitBtn = Array.from(document.querySelectorAll('button')).find(b => (b.innerText || '').toUpperCase().includes('EVALUATE'));
      const textVal = document.querySelector('textarea')?.value;
      const form = document.querySelector('form');
      if (submitBtn && !submitBtn.disabled) {
        submitBtn.click();
        return { clicked: 'button', textLength: textVal?.length };
      } else if (form) {
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        return { clicked: 'form', textLength: textVal?.length };
      }
      return { clicked: false, textLength: textVal?.length };
    `);
    console.log('Submit status:', JSON.stringify(submitInfo));

    // Wait for Results screen
    await waitForCondition(client, `document.body.innerText.toUpperCase().includes('CATALOGUE VOCABULARY & GRAMMATICAL FORM EVALUATION')`, 25000);
    await sleep(1000);

    // Scroll down to the Catalogue Vocabulary & Grammatical Form Evaluation section
    await evaluate(client, `
      const card = Array.from(document.querySelectorAll('h3')).find(h => (h.innerText || '').toUpperCase().includes('CATALOGUE VOCABULARY'));
      if (card) card.scrollIntoView({ behavior: 'instant', block: 'center' });
    `);
    await sleep(600);

    await captureScreenshot(client, 'r6_writing_graded_forms.png');

    console.log('\n=== All R6 Browser Verification Steps Succeeded! ===');
    console.log(`Console Errors: ${consoleErrors.length}`);

    client.close();
  } finally {
    chrome.kill();
  }
}

main().catch((err) => {
  console.error('❌ Browser verification failed:', err);
  process.exit(1);
});
