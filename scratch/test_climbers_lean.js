import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';

const rootDir = process.cwd();

function startStudioServer(port = 8980) {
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

async function testPlank() {
  const server = await startStudioServer(8980);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 720, height: 720 } });

  await page.goto('http://127.0.0.1:8980');
  await page.waitForFunction(() => window.isStudioReady && window.isStudioReady() === true);

  const res = await page.evaluate(() => {
    const athlete = window.athlete;
    
    const hipY = 0.44;
    const hipZ = -0.42;
    // With lean = 1.32 rad (approx 75 deg), chest tilts down to Y = 0.52m!
    const lean = 1.32;

    const hands = [[-0.22, 0.04, 0.12], [0.22, 0.04, 0.12]];
    const poles = [[-0.28, 0.22, -0.05], [0.28, 0.22, -0.05]];

    const feet = [[-0.14, 0.08, -0.95], [0.14, 0.22, 0.05]]; // Left foot pinned, Right knee driving
    const knees = [[-0.14, 0.24, -0.55], [0.14, 0.32, -0.15]];

    athlete.pose([0, hipY, hipZ], lean, knees, feet, hands, poles, {
      flatHands: true,
      flatDirections: [[0, 0, 1], [0, 0, 1]],
      footRotations: [[0.65, 0, 0], [0.65, 0, 0]],
    });

    athlete.style({ primary: ['abs', 'quads'], secondary: ['frontDelts'], primaryIntensity: 1.0 });
    window.renderer.render(window.scene, window.camera);

    const rHand = athlete.sides[0].arm.end.getWorldPosition(new THREE.Vector3());
    const lHand = athlete.sides[1].arm.end.getWorldPosition(new THREE.Vector3());
    const chest = athlete.spine[athlete.spine.length - 1].getWorldPosition(new THREE.Vector3());

    return {
      rHand: [rHand.x.toFixed(2), rHand.y.toFixed(2), rHand.z.toFixed(2)],
      lHand: [lHand.x.toFixed(2), lHand.y.toFixed(2), lHand.z.toFixed(2)],
      chest: [chest.x.toFixed(2), chest.y.toFixed(2), chest.z.toFixed(2)],
    };
  });

  console.log('Plank pose bone positions:', res);

  const canvas = page.locator('#canvas-container canvas');
  const buf = await canvas.screenshot();
  fs.writeFileSync('scratch/test_climbers_grounded.png', buf);
  console.log('Saved scratch/test_climbers_grounded.png');

  await browser.close();
  server.close();
}

testPlank().catch(console.error);
