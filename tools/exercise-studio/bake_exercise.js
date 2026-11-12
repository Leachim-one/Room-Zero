import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import { execFileSync } from 'child_process';
import { EXERCISE_METADATA } from './exerciseMetadata.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../');

// Static file server helper for baking studio
function startStudioServer(port = 8989) {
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
    server.listen(port, '127.0.0.1', () => {
      resolve(server);
    });
  });
}

/**
 * Bake a single exercise using an active page and server session
 */
async function bakeSingleExercise(page, exerciseKey, options = {}) {
  const { force = false, fps = 15 } = options;
  const meta = EXERCISE_METADATA[exerciseKey];
  if (!meta) {
    throw new Error(`Exercise key "${exerciseKey}" not found in EXERCISE_METADATA.`);
  }

  const outputMediaDir = path.resolve(rootDir, `client/public/media/exercises/${exerciseKey}`);
  const manifestPath = path.join(outputMediaDir, 'manifest.json');
  const mp4Out = path.join(outputMediaDir, 'loop.mp4');
  const posterWebp = path.join(outputMediaDir, 'poster.webp');

  if (!force && fs.existsSync(manifestPath) && fs.existsSync(mp4Out) && fs.existsSync(posterWebp)) {
    console.log(`⏩ Skipping ${exerciseKey} (already baked). Pass --force to re-bake.`);
    return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  }

  fs.mkdirSync(outputMediaDir, { recursive: true });
  const scratchFramesDir = path.resolve(rootDir, `scratch/baker_frames/${exerciseKey}`);
  fs.mkdirSync(scratchFramesDir, { recursive: true });

  const totalFrames = Math.round(meta.duration * fps);
  console.log(`\n======================================================`);
  console.log(`🚀 Baking "${meta.name}" [${exerciseKey}]`);
  console.log(`   Duration: ${meta.duration}s | Frames: ${totalFrames} @ ${fps}fps`);
  console.log(`======================================================`);

  const calloutTrack = [];

  const startFrameIdx = 0;
  const peakFrameIdx = Math.round(totalFrames * 0.5);
  const quarterFrameIdx = Math.round(totalFrames * 0.25);
  const threeQuarterFrameIdx = Math.round(totalFrames * 0.75);

  let startBuffer = null;
  let peakBuffer = null;
  let quarterBuffer = null;
  let threeQuarterBuffer = null;

  for (let f = 0; f < totalFrames; f++) {
    const t = f / totalFrames;

    await page.evaluate(({ key, time }) => {
      window.renderExerciseFrame(key, time);
    }, { key: exerciseKey, time: t });

    const anchor = await page.evaluate(() => window.getMuscleCalloutAnchor());
    calloutTrack.push(anchor);

    const canvasEl = page.locator('#canvas-container canvas');
    const frameBuffer = await canvasEl.screenshot();
    const frameFilename = path.join(scratchFramesDir, `frame_${String(f).padStart(4, '0')}.png`);
    fs.writeFileSync(frameFilename, frameBuffer);

    if (f === startFrameIdx) startBuffer = frameBuffer;
    if (f === peakFrameIdx) peakBuffer = frameBuffer;
    if (f === quarterFrameIdx) quarterBuffer = frameBuffer;
    if (f === threeQuarterFrameIdx) threeQuarterBuffer = frameBuffer;

    if (f % 10 === 0 || f === totalFrames - 1) {
      process.stdout.write(`  Frame ${f + 1}/${totalFrames} (${Math.round(((f + 1) / totalFrames) * 100)}%)\r`);
    }
  }
  console.log(`\n✓ All ${totalFrames} frames rendered.`);

  // Save keyframes
  const startPng = path.join(scratchFramesDir, 'start.png');
  const peakPng = path.join(scratchFramesDir, 'peak.png');
  const qPng = path.join(scratchFramesDir, 'quarter.png');
  const tqPng = path.join(scratchFramesDir, 'three_quarter.png');

  fs.writeFileSync(startPng, startBuffer);
  fs.writeFileSync(peakPng, peakBuffer);
  fs.writeFileSync(qPng, quarterBuffer);
  fs.writeFileSync(tqPng, threeQuarterBuffer);

  const startWebp = path.join(outputMediaDir, 'start.webp');
  const peakWebp = path.join(outputMediaDir, 'peak.webp');
  const quarterWebp = path.join(outputMediaDir, 'quarter.webp');
  const threeQuarterWebp = path.join(outputMediaDir, 'three_quarter.webp');

  // Transcode video
  execFileSync(ffmpegPath, [
    '-y',
    '-framerate', String(fps),
    '-i', path.join(scratchFramesDir, 'frame_%04d.png'),
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-preset', 'slow',
    '-crf', '24',
    '-g', '15',
    '-movflags', '+faststart',
    mp4Out,
  ]);

  // Transcode stills
  execFileSync(ffmpegPath, ['-y', '-i', startPng, '-c:v', 'libwebp', '-quality', '82', startWebp]);
  execFileSync(ffmpegPath, ['-y', '-i', peakPng, '-c:v', 'libwebp', '-quality', '82', peakWebp]);
  execFileSync(ffmpegPath, ['-y', '-i', qPng, '-c:v', 'libwebp', '-quality', '82', quarterWebp]);
  execFileSync(ffmpegPath, ['-y', '-i', tqPng, '-c:v', 'libwebp', '-quality', '82', threeQuarterWebp]);
  execFileSync(ffmpegPath, ['-y', '-i', peakPng, '-c:v', 'libwebp', '-quality', '82', posterWebp]);

  const mp4SizeKb = Math.round(fs.statSync(mp4Out).size / 1024);
  const posterSizeKb = Math.round(fs.statSync(posterWebp).size / 1024);

  console.log(`📊 Asset Budget: mp4: ${mp4SizeKb} KB (<=300KB) ${mp4SizeKb <= 300 ? '✅' : '❌'} | poster: ${posterSizeKb} KB (<=40KB) ${posterSizeKb <= 40 ? '✅' : '❌'}`);

  const manifest = {
    ...meta,
    videoSources: {
      mp4: `/media/exercises/${exerciseKey}/loop.mp4`,
    },
    poster: `/media/exercises/${exerciseKey}/poster.webp`,
    stills: {
      start: `/media/exercises/${exerciseKey}/start.webp`,
      peak: `/media/exercises/${exerciseKey}/peak.webp`,
      quarter: `/media/exercises/${exerciseKey}/quarter.webp`,
      threeQuarter: `/media/exercises/${exerciseKey}/three_quarter.webp`,
    },
    fileSizes: {
      mp4Kb: mp4SizeKb,
      posterKb: posterSizeKb,
    },
    calloutTrack,
    defaultCalloutAnchor: calloutTrack[0] || { x: 50, y: 50 },
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`✓ Manifest saved to ${manifestPath}`);

  return manifest;
}

/**
 * Main Batch Runner
 */
export async function bakeCatalogue(targetKeys = null, options = {}) {
  const server = await startStudioServer(8989);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 720, height: 720 } });

  try {
    await page.goto('http://127.0.0.1:8989');
    await page.waitForFunction(() => window.isStudioReady && window.isStudioReady() === true, {
      timeout: 30000,
    });
    console.log('✓ Studio loaded and athlete model ready in headless browser.');

    const keysToBake = targetKeys || Object.keys(EXERCISE_METADATA);
    console.log(`🎯 Commencing bake for ${keysToBake.length} exercises...`);

    const results = [];
    let completed = 0;
    for (const key of keysToBake) {
      completed++;
      console.log(`\n[${completed}/${keysToBake.length}] Processing ${key}...`);
      const res = await bakeSingleExercise(page, key, options);
      results.push(res);
    }

    console.log(`\n🎉 BATCH COMPLETED! Total exercises processed: ${results.length}`);
    return results;
  } finally {
    await browser.close();
    server.close();
  }
}

// CLI runner
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const targetArg = args.find(a => !a.startsWith('--'));

  let targets = null;
  if (targetArg && targetArg !== 'all') {
    targets = [targetArg];
  }

  bakeCatalogue(targets, { force }).catch((err) => {
    console.error('Fatal batch bake error:', err);
    process.exit(1);
  });
}
