import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientRoot = path.resolve(__dirname, '..');
const nodeModulesDir = path.join(clientRoot, 'node_modules');

const SCOPES = [
  '@capacitor',
  '@capacitor-community',
  '@capawesome',
  '@capgo',
];

const PROGUARD_PATTERN = /getDefaultProguardFile\(\s*(['"])proguard-android\.txt\1\s*\)/g;
const PROGUARD_REPLACEMENT = "getDefaultProguardFile('proguard-android-optimize.txt')";

/**
 * Patches legacy getDefaultProguardFile('proguard-android.txt') calls in Capacitor
 * plugin build.gradle files so Android Gradle Plugin 9+ builds succeed cleanly.
 */
function patchCapacitorGradleFiles() {
  if (!fs.existsSync(nodeModulesDir)) {
    console.log('patch-capacitor-gradle: client/node_modules not found; skipping.');
    return;
  }

  const candidates = [];
  for (const scope of SCOPES) {
    const scopeDir = path.join(nodeModulesDir, scope);
    if (!fs.existsSync(scopeDir)) continue;

    for (const entry of fs.readdirSync(scopeDir, { withFileTypes: true })) {
      if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
      const pkgDir = path.join(scopeDir, entry.name);
      candidates.push(
        path.join(pkgDir, 'android', 'build.gradle'),
        path.join(pkgDir, 'capacitor', 'build.gradle'),
      );
    }
  }

  let patchedCount = 0;
  for (const gradlePath of candidates) {
    if (!fs.existsSync(gradlePath)) continue;

    const original = fs.readFileSync(gradlePath, 'utf8');
    if (!PROGUARD_PATTERN.test(original)) continue;

    PROGUARD_PATTERN.lastIndex = 0;
    const updated = original.replace(PROGUARD_PATTERN, PROGUARD_REPLACEMENT);
    if (updated !== original) {
      fs.writeFileSync(gradlePath, updated, 'utf8');
      patchedCount += 1;
      console.log(`patch-capacitor-gradle: patched ${path.relative(clientRoot, gradlePath)}`);
    }
  }

  if (patchedCount === 0) {
    console.log('patch-capacitor-gradle: 0 files needed patching.');
  } else {
    console.log(`patch-capacitor-gradle: patched ${patchedCount} file(s).`);
  }
}

patchCapacitorGradleFiles();
