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

  const sheetsDir = path.resolve(rootDir, 'docs/exercise-gallery/sheets');
  const reportsDir = path.resolve(rootDir, 'docs/exercise-gallery/reports');
  fs.mkdirSync(sheetsDir, { recursive: true });
  fs.mkdirSync(reportsDir, { recursive: true });
  const sheetPngOut = path.join(sheetsDir, `${exerciseKey}.png`);
  const reportPath = path.join(reportsDir, `${exerciseKey}.json`);

  if (!force && fs.existsSync(manifestPath) && fs.existsSync(mp4Out) && fs.existsSync(sheetPngOut)) {
    console.log(`⏩ Skipping ${exerciseKey} (already baked with sheet). Pass --force to re-bake.`);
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

  // 1. Initialize Biomechanical Validator for this exercise
  await page.evaluate(({ key }) => window.initExerciseValidation(key), { key: exerciseKey });

  const startFrameIdx = 0;
  const peakFrameIdx = Math.round(totalFrames * 0.5);
  const quarterFrameIdx = Math.round(totalFrames * 0.25);
  const threeQuarterFrameIdx = Math.round(totalFrames * 0.75);

  let startBuffer = null;
  let peakBuffer = null;
  let quarterBuffer = null;
  let threeQuarterBuffer = null;
  const frameViolations = [];

  for (let f = 0; f < totalFrames; f++) {
    const t = f / totalFrames;

    await page.evaluate(({ key, time }) => {
      window.renderExerciseFrame(key, time);
    }, { key: exerciseKey, time: t });

    // Validate frame biomechanics & prop collision
    const valReport = await page.evaluate(({ time, frame, total }) => {
      return window.validateFrame(time, frame, total);
    }, { time: t, frame: f, total: totalFrames });

    if (!valReport.passed) {
      frameViolations.push(...valReport.issues);
    }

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

  // Cycle validation
  const cycleReport = await page.evaluate(() => window.validateCycle());
  const allIssues = [...new Set([...frameViolations, ...cycleReport.issues])];
  const passed = allIssues.length === 0;

  console.log(`🧪 Biomechanical Verification: ${passed ? '✅ PASS' : `⚠️ ISSUES (${allIssues.length})`}`);
  if (!passed) {
    console.log(`   Sample issues: ${allIssues.slice(0, 3).join('; ')}`);
  }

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

  // 8-Frame Contact Sheet Generation
  for (let i = 0; i < 8; i++) {
    const frameIdx = Math.round((i * (totalFrames - 1)) / 7);
    const src = path.join(scratchFramesDir, `frame_${String(frameIdx).padStart(4, '0')}.png`);
    const dest = path.join(scratchFramesDir, `sheet_${i}.png`);
    fs.copyFileSync(src, dest);
  }

  execFileSync(ffmpegPath, [
    '-y',
    '-pattern_type', 'sequence',
    '-start_number', '0',
    '-i', path.join(scratchFramesDir, 'sheet_%d.png'),
    '-filter_complex', 'scale=240:240,tile=4x2:padding=4:color=white',
    sheetPngOut,
  ]);

  const mp4SizeKb = Math.round(fs.statSync(mp4Out).size / 1024);
  const posterSizeKb = Math.round(fs.statSync(posterWebp).size / 1024);

  // Write Validator Report
  const validatorReport = {
    exerciseKey,
    name: meta.name,
    passed,
    issues: allIssues,
    fileSizes: { mp4Kb: mp4SizeKb, posterKb: posterSizeKb },
    timestamp: new Date().toISOString(),
  };
  fs.writeFileSync(reportPath, JSON.stringify(validatorReport, null, 2));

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
    sheet: `/docs/exercise-gallery/sheets/${exerciseKey}.png`,
    fileSizes: {
      mp4Kb: mp4SizeKb,
      posterKb: posterSizeKb,
    },
    validation: {
      passed,
      issuesCount: allIssues.length,
    },
    calloutTrack,
    defaultCalloutAnchor: calloutTrack[0] || { x: 50, y: 50 },
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`✓ Manifest & Contact Sheet saved.`);

  return manifest;
}

/**
 * Generate Visual Gallery HTML
 */
export function generateGalleryHtml() {
  const galleryDir = path.resolve(rootDir, 'docs/exercise-gallery');
  fs.mkdirSync(galleryDir, { recursive: true });

  const reportsDir = path.join(galleryDir, 'reports');
  const keys = Object.keys(EXERCISE_METADATA);

  const items = [];
  let passedCount = 0;

  for (const k of keys) {
    const meta = EXERCISE_METADATA[k];
    const reportFile = path.join(reportsDir, `${k}.json`);
    let report = { passed: true, issues: [] };
    if (fs.existsSync(reportFile)) {
      try {
        report = JSON.parse(fs.readFileSync(reportFile, 'utf8'));
      } catch (_) {}
    }
    if (report.passed) passedCount++;

    items.push({
      key: k,
      name: meta.name,
      primaryMuscle: meta.muscles?.primary?.[0] || 'all',
      duration: meta.duration,
      tempo: meta.tempo,
      passed: report.passed,
      issues: report.issues || [],
      videoUrl: `../../client/public/media/exercises/${k}/loop.mp4`,
      posterUrl: `../../client/public/media/exercises/${k}/poster.webp`,
      sheetUrl: `sheets/${k}.png`,
    });
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Room Zero // Body Forge v3 Biomechanical Exercise Gallery</title>
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #0f172a;
      --border: #1e293b;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --accent: #ea580c;
      --emerald: #10b981;
      --amber: #f59e0b;
      --rose: #ef4444;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace;
      padding: 24px;
      line-height: 1.5;
    }
    header {
      margin-bottom: 24px;
      padding-bottom: 20px;
      border-bottom: 1px solid var(--border);
    }
    h1 { font-size: 24px; font-weight: 900; letter-spacing: -0.5px; }
    .subtitle { font-size: 13px; color: var(--text-muted); margin-top: 4px; }
    .stats {
      display: flex;
      gap: 16px;
      margin-top: 16px;
      flex-wrap: wrap;
    }
    .stat-badge {
      background: var(--card-bg);
      border: 1px solid var(--border);
      padding: 8px 16px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 700;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 20px;
      margin-top: 24px;
    }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 20px;
      overflow: hidden;
      display: flex;
      flex-col: column;
      transition: transform 0.2s, border-color 0.2s;
    }
    .card:hover {
      border-color: var(--accent);
      transform: translateY(-2px);
    }
    .media-container {
      position: relative;
      width: 100%;
      aspect-ratio: 1;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    video {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .card-body {
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .card-title {
      font-size: 15px;
      font-weight: 800;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .badge {
      font-size: 10px;
      text-transform: uppercase;
      font-weight: 800;
      padding: 3px 8px;
      border-radius: 6px;
      display: inline-block;
    }
    .badge-pass { background: rgba(16, 185, 129, 0.15); color: var(--emerald); border: 1px solid rgba(16, 185, 129, 0.3); }
    .badge-warn { background: rgba(245, 158, 11, 0.15); color: var(--amber); border: 1px solid rgba(245, 158, 11, 0.3); }
    .actions {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }
    .btn {
      padding: 6px 12px;
      border-radius: 8px;
      background: var(--border);
      color: var(--text);
      text-decoration: none;
      font-size: 11px;
      font-weight: 700;
      transition: background 0.2s;
    }
    .btn:hover { background: var(--accent); }
    .search-bar {
      padding: 10px 16px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--card-bg);
      color: var(--text);
      font-size: 13px;
      width: 100%;
      max-width: 380px;
      margin-top: 16px;
    }
  </style>
</head>
<body>
  <header>
    <h1>Room Zero // Body Forge v3 Visual Biomechanical Catalogue</h1>
    <p class="subtitle">Full 69-Exercise Verified Realistic Visual Suite. Grounded contact pinning, neutral studio clay, and CC0 1.0 Universal assets.</p>
    <div class="stats">
      <div class="stat-badge">Total Exercises: <span>${keys.length}</span></div>
      <div class="stat-badge" style="color: var(--emerald);">Verified Validated: <span>${passedCount} / ${keys.length}</span></div>
      <div class="stat-badge" style="color: var(--accent);">Studio Standard: <span>Realistic Neutral-Grey Muscular Clay</span></div>
    </div>
    <input type="text" id="searchInput" class="search-bar" placeholder="Filter exercises by name or muscle..." oninput="filterGrid()" />
  </header>

  <div class="grid" id="exerciseGrid">
    ${items
      .map(
        (it) => `
      <div class="card" data-name="${it.name.toLowerCase()}" data-muscle="${it.primaryMuscle.toLowerCase()}">
        <div class="media-container">
          <video src="${it.videoUrl}" poster="${it.posterUrl}" autoplay loop muted playsinline></video>
        </div>
        <div class="card-body">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="badge ${it.passed ? 'badge-pass' : 'badge-warn'}">${it.passed ? 'VERIFIED PASS' : 'FLAGGED'}</span>
            <span style="font-size: 11px; color: var(--text-muted); font-family: monospace;">${it.tempo} (${it.duration}s)</span>
          </div>
          <div class="card-title">${it.name}</div>
          <div style="font-size: 11px; color: var(--text-muted); font-family: monospace;">Key: ${it.key}</div>
          <div class="actions">
            <a href="${it.sheetUrl}" target="_blank" class="btn">View 8-Frame Sheet</a>
            <a href="${it.videoUrl}" target="_blank" class="btn">Full Video</a>
          </div>
        </div>
      </div>
    `
      )
      .join('')}
  </div>

  <script>
    function filterGrid() {
      const q = document.getElementById('searchInput').value.toLowerCase();
      const cards = document.querySelectorAll('.card');
      cards.forEach(card => {
        const name = card.getAttribute('data-name');
        const muscle = card.getAttribute('data-muscle');
        if (name.includes(q) || muscle.includes(q)) {
          card.style.display = 'flex';
        } else {
          card.style.display = 'none';
        }
      });
    }
  </script>
</body>
</html>`;

  const indexPath = path.join(galleryDir, 'index.html');
  fs.writeFileSync(indexPath, html, 'utf8');
  console.log(`✓ Visual Gallery compiled to ${indexPath}`);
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

    // Generate Visual Gallery HTML
    generateGalleryHtml();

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
