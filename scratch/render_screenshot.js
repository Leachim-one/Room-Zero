import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';

const rootDir = process.cwd();

function startStudioServer(port = 8997) {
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

async function renderScreenshot() {
  const server = await startStudioServer(8997);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 720, height: 720 } });

  await page.goto('http://127.0.0.1:8997');
  await page.waitForFunction(() => window.isStudioReady && window.isStudioReady() === true);

  await page.evaluate(() => {
    window.athlete.pose(
      [0, 0.10, 0],
      -1.52, // Supine (chest facing up)
      [[-0.10, 0.20, 0.45], [0.10, 0.20, 0.45]],
      [[-0.10, 0.24, 0.85], [0.10, 0.24, 0.85]], // Straight legs elevated 24cm
      [[-0.20, 0.25, -0.95], [0.20, 0.25, -0.95]], // Arms fully extended overhead
      [[-0.22, 0.20, -0.55], [0.22, 0.20, -0.55]],
      {
        neckFlexion: -0.30, // Chin tuck looking at toes
        trunkFlexion: -0.20, // Scapulae lifted off ground
        footRotations: [[-0.45, 0, 0], [-0.45, 0, 0]],
      }
    );
    window.athlete.style({ primary: ['abs'], secondary: ['obliques', 'quads'], primaryIntensity: 1.0 });
    window.renderer.render(window.scene, window.camera);
  });

  const canvas = page.locator('#canvas-container canvas');
  const buf = await canvas.screenshot();
  fs.writeFileSync('scratch/test_hollow.png', buf);
  console.log('Saved scratch/test_hollow.png');

  await browser.close();
  server.close();
}

renderScreenshot().catch(console.error);
