import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';
import { EXERCISE_METADATA } from '../tools/exercise-studio/exerciseMetadata.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../');

function startStudioServer(port = 8995) {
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
    const contentType = mimeTypes[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Access-Control-Allow-Origin': '*',
    });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

async function auditAllSpecs() {
  const port = 8995;
  const server = await startStudioServer(port);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 720, height: 720 } });

  try {
    await page.goto(`http://127.0.0.1:${port}`);
    await page.waitForFunction(() => window.isStudioReady && window.isStudioReady() === true, { timeout: 30000 });
    console.log('✓ Studio loaded.');

    const keys = Object.keys(EXERCISE_METADATA);
    const results = {};
    let passedCount = 0;
    let warnCount = 0;

    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const res = await page.evaluate(async ({ exKey }) => {
        window.initExerciseValidation(exKey);
        const steps = 16;
        const frameIssues = [];
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          window.renderExerciseFrame(exKey, t);
          const v = window.validateFrame(t, s, steps + 1);
          if (!v.passed) {
            frameIssues.push(...v.issues);
          }
        }
        const cycle = window.validateCycle();
        const allIssues = [...new Set([...frameIssues, ...cycle.issues])];
        return {
          key: exKey,
          passed: cycle.passed && allIssues.length === 0,
          issues: allIssues,
          seam: cycle.seamDistance,
          amplitude: cycle.maxAmplitude,
        };
      }, { exKey: key });

      results[key] = res;
      if (res.passed) {
        passedCount++;
        process.stdout.write(`[${i+1}/${keys.length}] ${key}: PASS\n`);
      } else {
        warnCount++;
        process.stdout.write(`[${i+1}/${keys.length}] ${key}: ISSUES (${res.issues.length}) -> ${res.issues.slice(0, 2).join('; ')}\n`);
      }
    }

    console.log(`\n========================================`);
    console.log(`Total: ${keys.length} | Passed: ${passedCount} | Issues: ${warnCount}`);
    console.log(`========================================`);

    fs.writeFileSync(path.join(rootDir, 'scratch/audit_results.json'), JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

auditAllSpecs().catch(console.error);
