import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../');

function startStudioServer(port = 8996) {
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

  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

async function debugBones() {
  const server = await startStudioServer(8996);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  try {
    await page.goto('http://127.0.0.1:8996');
    await page.waitForFunction(() => window.isStudioReady && window.isStudioReady() === true);

    const data = await page.evaluate(() => {
      window.renderExerciseFrame('standard_pushup', 0.0);
      const results = [];
      window.athlete.root.traverse((obj) => {
        if (obj.isBone) {
          const pos = obj.getWorldPosition(new THREE.Vector3());
          results.push({ name: obj.name, y: pos.y, x: pos.x, z: pos.z, parent: obj.parent?.name });
        }
      });
      return {
        lowestBones: results.sort((a, b) => a.y - b.y).slice(0, 10),
        rootPos: window.athlete.root.position,
        pelvisPos: window.athlete.pelvis.getWorldPosition(new THREE.Vector3()),
        feetPos: window.athlete.sides.map(s => s.leg.end.getWorldPosition(new THREE.Vector3())),
        handsPos: window.athlete.sides.map(s => s.arm.end.getWorldPosition(new THREE.Vector3())),
      };
    });

    console.log('STANDARD PUSHUP DATA:\n', JSON.stringify(data, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

debugBones().catch(console.error);
