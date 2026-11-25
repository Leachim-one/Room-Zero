import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';

const rootDir = process.cwd();

function startStudioServer(port = 8981) {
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

async function testBulgarian() {
  const server = await startStudioServer(8981);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 720, height: 720 } });

  await page.goto('http://127.0.0.1:8981');
  await page.waitForFunction(() => window.isStudioReady && window.isStudioReady() === true);

  await page.evaluate(() => {
    window.renderExerciseFrame('bulgarian_split_squat', 0.5); // Peak descent
    // Adjust bench position so it sits cleanly behind athlete
    if (window.currentProp && window.currentProp.name === 'prop_bench') {
      window.currentProp.position.set(0, 0, -0.65);
    }
    window.renderer.render(window.scene, window.camera);
  });

  const canvas = page.locator('#canvas-container canvas');
  const buf = await canvas.screenshot();
  fs.writeFileSync('scratch/test_bulgarian.png', buf);
  console.log('Saved scratch/test_bulgarian.png');

  await browser.close();
  server.close();
}

testBulgarian().catch(console.error);
