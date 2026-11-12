import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';
import { EXERCISE_RIGS } from './exerciseRigs.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../');

function startStudioServer(port = 8991) {
  const mimeTypes = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.mjs': 'application/javascript',
    '.json': 'application/json',
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.png': 'image/png',
    '.css': 'text/css',
  };

  const server = http.createServer((req, res) => {
    let reqPath = decodeURI(req.url.split('?')[0]);
    if (reqPath === '/') reqPath = '/tools/exercise-studio/studio.html';
    const filePath = path.join(rootDir, reqPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': mimeTypes[ext] || 'application/octet-stream',
      'Access-Control-Allow-Origin': '*',
    });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

async function smokeTestAllRigs() {
  const server = await startStudioServer(8991);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 720, height: 720 } });

  const errors = [];
  page.on('pageerror', (err) => {
    console.error('Page error:', err.message);
    errors.push(err.message);
  });

  try {
    await page.goto('http://127.0.0.1:8991');
    await page.waitForFunction(() => window.isStudioReady && window.isStudioReady() === true, {
      timeout: 30000,
    });
    console.log('✓ Studio loaded and athlete model ready.');

    const allKeys = Object.keys(EXERCISE_RIGS);
    console.log(`Checking all ${allKeys.length} exercises...`);

    for (const key of allKeys) {
      const ok0 = await page.evaluate(({ k }) => window.renderExerciseFrame(k, 0.0), { k: key });
      const ok5 = await page.evaluate(({ k }) => window.renderExerciseFrame(k, 0.5), { k: key });
      const anchor = await page.evaluate(() => window.getMuscleCalloutAnchor());
      if (!ok0 || !ok5 || !anchor || typeof anchor.x !== 'number') {
        errors.push(`Failed rendering ${key}`);
      }
    }

    if (errors.length === 0) {
      console.log(`✅ ALL ${allKeys.length} EXERCISES RENDERED FLAWLESSLY WITH VALID CALLOUT ANCHORS!`);
    } else {
      console.error(`❌ Errors encountered:`, errors);
      process.exit(1);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

smokeTestAllRigs().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
