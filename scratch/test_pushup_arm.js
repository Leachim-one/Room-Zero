import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../');

function startStudioServer(port = 8993) {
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

async function testPushupArm() {
  const server = await startStudioServer(8993);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 720, height: 720 } });

  try {
    await page.goto('http://127.0.0.1:8993');
    await page.waitForFunction(() => window.isStudioReady && window.isStudioReady() === true);

    await page.evaluate(() => {
      const athlete = window.athlete;
      const footZ = -0.95;
      const footY = 0.08;

      const hands = [[-0.24, 0.04, 0.08], [0.24, 0.04, 0.08]];
      const feet = [[-0.14, footY, footZ], [0.14, footY, footZ]];

      // Pose top (hipY = 0.42, lean = 1.34 rad)
      const hipY0 = 0.42;
      const hipZ0 = -0.52;
      const lean0 = 1.34;
      const poles0 = [[-0.34, 0.28, -0.05], [0.34, 0.28, -0.05]];
      const knees0 = [[-0.14, 0.25, -0.73], [0.14, 0.25, -0.73]];

      athlete.pose([0, hipY0, hipZ0], lean0, knees0, feet, hands, poles0, {
        flatHands: true,
        flatDirections: [[0, 0, 1], [0, 0, 1]],
        flatToes: [true, true],
      });
      athlete.style({ primary: ['chest'], secondary: ['triceps'] });

      // Frame camera nicely
      window.camera.position.set(1.95, 0.95, 1.65);
      window.camera.lookAt(0, 0.25, -0.2);
      window.renderer.render(window.scene, window.camera);
    });

    const canvas = page.locator('#canvas-container canvas');
    await canvas.screenshot({ path: path.join(rootDir, 'scratch/test_pushup_top_framed.png') });
    console.log('Saved test_pushup_top_framed.png');
  } finally {
    await browser.close();
    server.close();
  }
}

testPushupArm().catch(console.error);
