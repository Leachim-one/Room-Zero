import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../');

function startStudioServer(port = 8998) {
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

async function testGlute() {
  const server = await startStudioServer(8998);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 720, height: 720 } });

  try {
    await page.goto('http://127.0.0.1:8998');
    await page.waitForFunction(() => window.isStudioReady && window.isStudioReady() === true);

    // Test glute bridge at t = 0.5 (peak thrust) with negative lean
    await page.evaluate(() => {
      // Direct pose test with negative lean:
      const athlete = window.athlete;
      const thrust = 1.0;
      const hipY = 0.44;
      const hipZ = 0.0;
      const lean = -1.25; // Back on ground, hips elevated

      // Hands flat beside hips
      const hands = [[-0.28, 0.04, -0.15], [0.28, 0.04, -0.15]];
      const poles = [[-0.34, 0.12, -0.15], [0.34, 0.12, -0.15]];

      // Feet flat on floor, knees bent ~90 deg
      const feet = [[-0.18, 0.04, 0.52], [0.18, 0.04, 0.52]];
      const knees = [[-0.18, 0.50, 0.28], [0.18, 0.50, 0.28]];

      athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        flatToes: [true, true],
      });

      window.athlete.style({ primary: ['gluteal'], secondary: ['hamstrings'] });
      window.renderer.render(window.scene, window.camera);
    });

    const canvas = page.locator('#canvas-container canvas');
    await canvas.screenshot({ path: path.join(rootDir, 'scratch/test_glute_bridge_correct.png') });
    console.log('Saved test_glute_bridge_correct.png');
  } finally {
    await browser.close();
    server.close();
  }
}

testGlute().catch(console.error);
