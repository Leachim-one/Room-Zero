import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientSrcDir = path.resolve(__dirname, '../src');

function getAllSourceFiles(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      getAllSourceFiles(filePath, fileList);
    } else if (file.endsWith('.jsx') || file.endsWith('.js')) {
      fileList.push(filePath);
    }
  }
  return fileList;
}

describe('Phase 3 CI Guardrail: Total Eradication of Stick Figures', () => {
  test('asserts 0 imports of ExerciseAnimator in production components and pages', () => {
    const files = getAllSourceFiles(clientSrcDir);
    const violations = [];

    // Production components that user interacts with
    const productionFiles = files.filter(
      (f) => !f.endsWith('ExerciseAnimator.jsx') && !f.endsWith('PoseEditorPage.jsx')
    );

    for (const filePath of productionFiles) {
      const content = fs.readFileSync(filePath, 'utf8');
      if (content.includes('ExerciseAnimator') || content.includes('from \'./ExerciseAnimator\'')) {
        violations.push(path.relative(clientSrcDir, filePath));
      }
    }

    assert.deepStrictEqual(
      violations,
      [],
      `Found forbidden ExerciseAnimator imports in production files: ${violations.join(', ')}`
    );
  });

  test('asserts ExerciseFigure delegates exclusively to 3D studio media without stick figure fallbacks', () => {
    const figurePath = path.join(clientSrcDir, 'components/ExerciseFigure.jsx');
    const content = fs.readFileSync(figurePath, 'utf8');

    assert.ok(!content.includes('ExerciseAnimator'), 'ExerciseFigure must not import ExerciseAnimator');
    assert.ok(!content.includes('Figure2DSVG'), 'ExerciseFigure must not import Figure2DSVG');
    assert.ok(content.includes('globalVideoManager'), 'ExerciseFigure must use globalVideoManager');
    assert.ok(content.includes('loop.mp4'), 'ExerciseFigure must render loop.mp4');
  });

  test('asserts ExerciseDetailModal renders 3D Video Stage and MiniMuscleMap without 2D fallbacks', () => {
    const modalPath = path.join(clientSrcDir, 'components/ExerciseDetailModal.jsx');
    const content = fs.readFileSync(modalPath, 'utf8');

    assert.ok(!content.includes('ExerciseAnimator'), 'ExerciseDetailModal must not import ExerciseAnimator');
    assert.ok(content.includes('ExerciseVideoStage'), 'ExerciseDetailModal must use ExerciseVideoStage');
    assert.ok(content.includes('Back to Catalogue'), 'ExerciseDetailModal must include Back to Catalogue control');
  });
});
