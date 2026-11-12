import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import { execFileSync } from 'child_process';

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

// Exercise Manifest Metadata Definitions
const PILOT_METADATA = {
  bench_seated_knee_tuck: {
    exerciseId: 'bench_seated_knee_tuck',
    name: 'Seated Bench Knee Tuck (In-and-Outs)',
    summary: 'Seated core compression exercise targeting the rectus abdominis through synchronized hip and knee flexion.',
    duration: 2.0,
    tempo: '2-1-2-0',
    phases: [
      { name: 'START', t0: 0.0, t1: 0.4 },
      { name: 'TUCKING (RAISING)', t0: 0.4, t1: 0.9 },
      { name: 'PEAK CONTRACTION', t0: 0.9, t1: 1.3 },
      { name: 'RETURN (EXTENDING)', t0: 1.3, t1: 2.0 },
    ],
    muscles: {
      primary: ['rectus_abdominis'],
      secondary: ['hip_flexors'],
    },
    steps: [
      'Sit on bench edge gripping sides behind hips with chest up.',
      'Lean torso back ~40 degrees while extending legs outward.',
      'Pull knees smoothly toward chest while crunching abs.',
      'Pause at peak contraction without letting feet touch ground.',
      'Extend legs under strict control back to starting position.',
    ],
    breathing: 'Inhale on extension; exhale forcefully as knees compress into chest.',
    mistakes: [
      'Swinging legs using hip momentum instead of abdominal flexion',
      'Rounding the lower back excessively or losing grip support',
      'Letting heels drop and rest on floor between reps',
    ],
    safetyNote: 'Maintain constant spinal tension and grip support to protect lumbar vertebrae during full extension.',
    reviewed: false,
    license: 'Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render',
  },

  incline_pushup: {
    exerciseId: 'incline_pushup',
    name: 'Incline Push-Up (Counter / Bench)',
    summary: 'Angle-reduced push-up regression emphasizing pectoralis major and triceps recruitment with minimal spinal shear.',
    duration: 2.4,
    tempo: '2-1-2-0',
    phases: [
      { name: 'START', t0: 0.0, t1: 0.5 },
      { name: 'LOWERING (ECCENTRIC)', t0: 0.5, t1: 1.1 },
      { name: 'PEAK CONTRACTION', t0: 1.1, t1: 1.5 },
      { name: 'PRESSING (CONCENTRIC)', t0: 1.5, t1: 2.4 },
    ],
    muscles: {
      primary: ['pectoralis_major', 'triceps_brachii'],
      secondary: ['anterior_deltoid', 'serratus_anterior'],
    },
    steps: [
      'Place hands shoulder-width on bench edge with locked arms.',
      'Step feet back into a rigid 40-degree plank line.',
      'Lower sternum smoothly to bench by bending elbows back at 45 degrees.',
      'Pause briefly with chest hovering just above the cushion.',
      'Drive aggressively through palms to full lockout.',
    ],
    breathing: 'Inhale lowering chest to bench; exhale pressing forcefully back up.',
    mistakes: [
      'Sagging hips or hyperextending lumbar spine during descent',
      'Flaring elbows out at 90 degrees, stressing the shoulder joint',
      'Cutting depth short before chest approaches bench',
    ],
    safetyNote: 'Maintain a rigid glute and abdominal brace throughout to keep spine neutral.',
    reviewed: false,
    license: 'Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render',
  },

  wall_pushup: {
    exerciseId: 'wall_pushup',
    name: 'Wall Push-Up',
    summary: 'Entry-level push-up regression establishing scapular protraction and upper-body pressing mechanics under light load.',
    duration: 2.0,
    tempo: '2-1-2-0',
    phases: [
      { name: 'START', t0: 0.0, t1: 0.4 },
      { name: 'LOWERING', t0: 0.4, t1: 0.9 },
      { name: 'PEAK CONTRACTION', t0: 0.9, t1: 1.3 },
      { name: 'PRESSING', t0: 1.3, t1: 2.0 },
    ],
    muscles: {
      primary: ['pectoralis_major'],
      secondary: ['triceps_brachii', 'anterior_deltoid'],
    },
    steps: [
      'Stand facing wall about arm’s length away with feet flat.',
      'Place palms flat on wall at chest height and shoulder-width.',
      'Bend elbows to lower nose and chest smoothly toward wall.',
      'Pause momentarily as chest approaches the surface.',
      'Press firmly through palms to push back to starting position.',
    ],
    breathing: 'Inhale while leaning into wall; exhale while pressing away.',
    mistakes: [
      'Allowing heels to lift and bouncing off the wall',
      'Hiking shoulders upward toward ears instead of depressing them',
    ],
    safetyNote: 'Ideal starting progression for wrist or shoulder conditioning before floor work.',
    reviewed: false,
    license: 'Model: CC0 (BoQsc / orange-juice-games) | In-House 3D Baked Render',
  },
};

export async function bakeExercise(exerciseKey, options = {}) {
  const meta = PILOT_METADATA[exerciseKey];
  if (!meta) throw new Error(`Unknown exerciseKey: ${exerciseKey}`);

  console.log(`\n======================================================`);
  console.log(`🎬 BAKING 3D EXERCISE: ${meta.name} [${exerciseKey}]`);
  console.log(`======================================================`);

  // 1. Setup Directories
  const scratchFramesDir = path.resolve(rootDir, `scratch/bake/${exerciseKey}`);
  const outputMediaDir = path.resolve(rootDir, `client/public/media/exercises/${exerciseKey}`);
  fs.mkdirSync(scratchFramesDir, { recursive: true });
  fs.mkdirSync(outputMediaDir, { recursive: true });

  // 2. Start Local Studio Server
  const server = await startStudioServer(8989);
  console.log('✓ Studio server listening at http://127.0.0.1:8989');

  // 3. Launch Playwright Chromium with SwiftShader WebGL
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--no-sandbox',
    ],
  });
  const page = await browser.newPage({ viewport: { width: 720, height: 720 } });

  try {
    await page.goto('http://127.0.0.1:8989/tools/exercise-studio/studio.html');
    await page.waitForFunction(() => window.isStudioReady && window.isStudioReady(), { timeout: 15000 });
    console.log('✓ Three.js studio initialized & 3D rigged humanoid loaded.');

    const fps = 30;
    const totalFrames = Math.round(meta.duration * fps); // e.g. 60 frames for 2.0s
    const calloutTrack = [];

    console.log(`📸 Stepping & capturing ${totalFrames} frames @ ${fps}fps...`);

    // Keyframe indexes for stills
    const startFrameIdx = 0;
    const peakFrameIdx = Math.round(totalFrames * 0.5);
    const quarterFrameIdx = Math.round(totalFrames * 0.25);
    const threeQuarterFrameIdx = Math.round(totalFrames * 0.75);

    let startBuffer = null;
    let peakBuffer = null;
    let quarterBuffer = null;
    let threeQuarterBuffer = null;

    for (let f = 0; f < totalFrames; f++) {
      const t = f / totalFrames; // [0, 1)

      // Deterministically step frame
      await page.evaluate(({ key, time }) => {
        window.renderExerciseFrame(key, time);
      }, { key: exerciseKey, time: t });

      // Extract muscle callout screen anchor
      const anchor = await page.evaluate(() => window.getMuscleCalloutAnchor());
      calloutTrack.push(anchor);

      // Capture frame
      const canvasEl = page.locator('#canvas-container canvas');
      const frameBuffer = await canvasEl.screenshot();
      const frameFilename = path.join(scratchFramesDir, `frame_${String(f).padStart(4, '0')}.png`);
      fs.writeFileSync(frameFilename, frameBuffer);

      if (f === startFrameIdx) startBuffer = frameBuffer;
      if (f === peakFrameIdx) peakBuffer = frameBuffer;
      if (f === quarterFrameIdx) quarterBuffer = frameBuffer;
      if (f === threeQuarterFrameIdx) threeQuarterBuffer = frameBuffer;

      if (f % 15 === 0 || f === totalFrames - 1) {
        process.stdout.write(`  Frame ${f + 1}/${totalFrames} (${Math.round((f / totalFrames) * 100)}%)\r`);
      }
    }
    console.log(`\n✓ All ${totalFrames} frames rendered and captured.`);

    // 4. Save Keyframe Stills and Poster
    const startPng = path.join(scratchFramesDir, 'start.png');
    const peakPng = path.join(scratchFramesDir, 'peak.png');
    const qPng = path.join(scratchFramesDir, 'quarter.png');
    const tqPng = path.join(scratchFramesDir, 'three_quarter.png');

    fs.writeFileSync(startPng, startBuffer);
    fs.writeFileSync(peakPng, peakBuffer);
    fs.writeFileSync(qPng, quarterBuffer);
    fs.writeFileSync(tqPng, threeQuarterBuffer);

    // 5. Transcode with ffmpeg-static
    console.log('🎞️ Transcoding video & webp stills via ffmpeg-static...');

    const mp4Out = path.join(outputMediaDir, 'loop.mp4');
    const posterWebp = path.join(outputMediaDir, 'poster.webp');
    const startWebp = path.join(outputMediaDir, 'start.webp');
    const peakWebp = path.join(outputMediaDir, 'peak.webp');
    const quarterWebp = path.join(outputMediaDir, 'quarter.webp');
    const threeQuarterWebp = path.join(outputMediaDir, 'three_quarter.webp');

    // Encode MP4: H.264, yuv420p, short GOP (g=15), faststart for instant streaming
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

    // Encode WebP Stills & Poster (< 40 KB)
    execFileSync(ffmpegPath, ['-y', '-i', startPng, '-c:v', 'libwebp', '-quality', '82', startWebp]);
    execFileSync(ffmpegPath, ['-y', '-i', peakPng, '-c:v', 'libwebp', '-quality', '82', peakWebp]);
    execFileSync(ffmpegPath, ['-y', '-i', qPng, '-c:v', 'libwebp', '-quality', '82', quarterWebp]);
    execFileSync(ffmpegPath, ['-y', '-i', tqPng, '-c:v', 'libwebp', '-quality', '82', threeQuarterWebp]);
    // Poster uses peak contraction pose for instant recognition
    execFileSync(ffmpegPath, ['-y', '-i', peakPng, '-c:v', 'libwebp', '-quality', '82', posterWebp]);

    // 6. Measure File Sizes Against Budget
    const mp4SizeKb = Math.round(fs.statSync(mp4Out).size / 1024);
    const posterSizeKb = Math.round(fs.statSync(posterWebp).size / 1024);
    const startSizeKb = Math.round(fs.statSync(startWebp).size / 1024);
    const peakSizeKb = Math.round(fs.statSync(peakWebp).size / 1024);

    console.log(`📊 Asset Budget Check:`);
    console.log(`  • loop.mp4:    ${mp4SizeKb} KB (Budget: <= 300 KB) -> ${mp4SizeKb <= 300 ? '✅ PASS' : '❌ EXCEEDS'}`);
    console.log(`  • poster.webp: ${posterSizeKb} KB (Budget: <= 40 KB)  -> ${posterSizeKb <= 40 ? '✅ PASS' : '❌ EXCEEDS'}`);
    console.log(`  • start.webp:  ${startSizeKb} KB`);
    console.log(`  • peak.webp:   ${peakSizeKb} KB`);

    // 7. Write ExerciseMedia Manifest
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

    const manifestPath = path.join(outputMediaDir, 'manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    console.log(`✓ Manifest written to ${manifestPath}`);

    return manifest;
  } finally {
    await browser.close();
    server.close();
  }
}

// CLI runner
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const targetKey = process.argv[2] || 'all';
  (async () => {
    if (targetKey === 'all') {
      for (const key of Object.keys(PILOT_METADATA)) {
        await bakeExercise(key);
      }
    } else {
      await bakeExercise(targetKey);
    }
    console.log('\n✨ All requested exercises baked successfully!');
  })().catch((err) => {
    console.error('Bake failed:', err);
    process.exit(1);
  });
}
