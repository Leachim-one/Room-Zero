import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../');

function startStudioServer(port = 8997) {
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

async function testHinge() {
  const server = await startStudioServer(8997);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  try {
    await page.goto('http://127.0.0.1:8997');
    await page.waitForFunction(() => window.isStudioReady && window.isStudioReady() === true);

    const res = await page.evaluate(() => {
      const athlete = window.athlete;
      const rightLeg = athlete.sides[0].leg;
      const rightArm = athlete.sides[0].arm;

      // Check rest positions
      const pHip = rightLeg.first.getWorldPosition(new THREE.Vector3());
      const pKnee = rightLeg.middle.getWorldPosition(new THREE.Vector3());
      const pAnkle = rightLeg.end.getWorldPosition(new THREE.Vector3());

      const upperLeg = pKnee.clone().sub(pHip);
      const lowerLeg = pAnkle.clone().sub(pKnee);
      const legCross = upperLeg.clone().cross(lowerLeg);

      const pShoulder = rightArm.first.getWorldPosition(new THREE.Vector3());
      const pElbow = rightArm.middle.getWorldPosition(new THREE.Vector3());
      const pWrist = rightArm.end.getWorldPosition(new THREE.Vector3());

      const upperArm = pElbow.clone().sub(pShoulder);
      const forearm = pWrist.clone().sub(pElbow);
      const armCross = upperArm.clone().cross(forearm);

      return {
        legHingeNormal: rightLeg.hingeNormal,
        armHingeNormal: rightArm.hingeNormal,
        legCrossRest: legCross,
        armCrossRest: armCross,
      };
    });

    console.log('Rig Hinge Normals & Cross Vectors at Rest:\n', JSON.stringify(res, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

testHinge().catch(console.error);
