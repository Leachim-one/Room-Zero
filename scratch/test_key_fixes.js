import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../');

function startStudioServer(port = 8999) {
  const mimeTypes = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.mjs': 'application/javascript',
    '.json': 'application/json',
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.css': 'text/css',
  };

  const server = http.createServer((req, res) => {
    let reqPath = decodeURI(req.url.split('?')[0]);
    if (reqPath === '/') reqPath = '/tools/exercise-studio/studio.html';
    const filePath = path.join(rootDir, reqPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('File Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*' });
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

async function testKeyFixes() {
  const server = await startStudioServer(8999);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 720, height: 720 } });

  try {
    await page.goto('http://127.0.0.1:8999');
    await page.waitForFunction(() => window.isStudioReady && window.isStudioReady() === true);

    const testKeys = ['standard_pushup', 'glute_bridge', 'lying_leg_raise', 'table_inverted_row'];
    for (const key of testKeys) {
      const res = await page.evaluate(({ exKey }) => {
        window.initExerciseValidation(exKey);
        const steps = 16;
        const issues = [];
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          window.renderExerciseFrame(exKey, t);
          const v = window.validateFrame(t, s, steps + 1);
          if (!v.passed) issues.push(...v.issues);
        }
        const cycle = window.validateCycle();
        return {
          key: exKey,
          passed: cycle.passed && issues.length === 0,
          issues: [...new Set([...issues, ...cycle.issues])],
        };
      }, { exKey: key });

      console.log(`Test result for ${key}:`, res);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

testKeyFixes().catch(console.error);
