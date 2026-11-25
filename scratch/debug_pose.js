import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';

const rootDir = process.cwd();

function startStudioServer(port = 8995) {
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

async function debugPoses() {
  const server = await startStudioServer(8995);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto('http://127.0.0.1:8995');
  await page.waitForFunction(() => window.isStudioReady && window.isStudioReady() === true);

  const keys = ['hollow_body_hold', 'lsit_floor', 'mountain_climbers', 'bulgarian_split_squat'];
  for (const k of keys) {
    const res = await page.evaluate(({ key }) => {
      window.renderExerciseFrame(key, 0.0);
      const athlete = window.athlete;
      const head = athlete.root.getObjectByName('head')?.getWorldPosition(new THREE.Vector3());
      const pelvis = athlete.pelvis.getWorldPosition(new THREE.Vector3());
      const chest = athlete.spine[athlete.spine.length - 1].getWorldPosition(new THREE.Vector3());
      const rHand = athlete.sides[0].arm.end.getWorldPosition(new THREE.Vector3());
      const lHand = athlete.sides[1].arm.end.getWorldPosition(new THREE.Vector3());
      const rFoot = athlete.sides[0].leg.end.getWorldPosition(new THREE.Vector3());
      const lFoot = athlete.sides[1].leg.end.getWorldPosition(new THREE.Vector3());

      const chestBone = athlete.spine[athlete.spine.length - 1];
      const chestQuat = chestBone.getWorldQuaternion(new THREE.Quaternion());
      const chestUp = new THREE.Vector3(0, 1, 0).applyQuaternion(chestQuat);
      const chestFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(chestQuat);

      return {
        key,
        head: [head.x.toFixed(2), head.y.toFixed(2), head.z.toFixed(2)],
        pelvis: [pelvis.x.toFixed(2), pelvis.y.toFixed(2), pelvis.z.toFixed(2)],
        chest: [chest.x.toFixed(2), chest.y.toFixed(2), chest.z.toFixed(2)],
        rHand: [rHand.x.toFixed(2), rHand.y.toFixed(2), rHand.z.toFixed(2)],
        rFoot: [rFoot.x.toFixed(2), rFoot.y.toFixed(2), rFoot.z.toFixed(2)],
        chestUp: [chestUp.x.toFixed(2), chestUp.y.toFixed(2), chestUp.z.toFixed(2)],
        chestFwd: [chestFwd.x.toFixed(2), chestFwd.y.toFixed(2), chestFwd.z.toFixed(2)],
      };
    }, { key: k });
    console.log(JSON.stringify(res, null, 2));
  }

  await browser.close();
  server.close();
}

debugPoses().catch(console.error);
