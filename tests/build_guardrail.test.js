import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../');

describe('Production Bundle Leak Guardrail Tests', () => {
  const distDir = path.join(rootDir, 'client/dist');

  test('Client bundle must not contain Three.js studio loaders or dev baker code', () => {
    // 1. Ensure fresh client production build
    console.log('Running client production build verification...');
    execSync('npm --prefix client run build', { cwd: rootDir, stdio: 'pipe' });

    expect(fs.existsSync(distDir)).toBe(true);

    const jsFiles = [];
    function scanDir(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) scanDir(full);
        else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) jsFiles.push(full);
      }
    }
    scanDir(distDir);

    expect(jsFiles.length).toBeGreaterThan(0);

    const forbiddenTokens = [
      'GLTFLoader',
      'SkeletonUtils',
      'exercise-studio',
      'male_base_mesh',
      'athlete.glb',
      'tools/exercise-studio',
    ];

    for (const file of jsFiles) {
      const content = fs.readFileSync(file, 'utf8');
      for (const token of forbiddenTokens) {
        expect(content.includes(token)).toBe(false);
      }
    }
  });

  test('All baked pilot media files satisfy asset budget constraints', () => {
    const pilots = ['bench_seated_knee_tuck', 'incline_pushup', 'wall_pushup'];
    const maxMp4Bytes = 300 * 1024; // 300 KB budget
    const maxPosterBytes = 40 * 1024; // 40 KB budget

    for (const pilot of pilots) {
      const dir = path.join(rootDir, 'client/public/media/exercises', pilot);
      expect(fs.existsSync(dir)).toBe(true);

      const mp4Path = path.join(dir, 'loop.mp4');
      const posterPath = path.join(dir, 'poster.webp');
      const manifestPath = path.join(dir, 'manifest.json');

      expect(fs.existsSync(mp4Path)).toBe(true);
      expect(fs.existsSync(posterPath)).toBe(true);
      expect(fs.existsSync(manifestPath)).toBe(true);

      const mp4Size = fs.statSync(mp4Path).size;
      const posterSize = fs.statSync(posterPath).size;

      expect(mp4Size).toBeLessThanOrEqual(maxMp4Bytes);
      expect(posterSize).toBeLessThanOrEqual(maxPosterBytes);

      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      expect(manifest.exerciseId).toBe(pilot);
      expect(Array.isArray(manifest.phases)).toBe(true);
      expect(manifest.phases.length).toBeGreaterThanOrEqual(3);
      expect(manifest.steps.length).toBeGreaterThanOrEqual(3);
    }
  });
});
