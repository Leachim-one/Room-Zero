import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../');

const specPath = path.join(rootDir, 'tools/exercise-studio/exerciseSpecs.js');
let content = fs.readFileSync(specPath, 'utf8');

// 1. Fix supine lean signs across all supine exercises
// Replace lean = lerp(1.55 with lean = lerp(-1.55
content = content.replace(/lean\s*=\s*lerp\(1\.55,\s*1\.35/g, 'lean = lerp(-1.55, -1.35');
content = content.replace(/lean\s*=\s*lerp\(1\.55,\s*1\.25/g, 'lean = lerp(-1.55, -1.25');
content = content.replace(/lean\s*=\s*lerp\(1\.55,\s*1\.30/g, 'lean = lerp(-1.55, -1.30');
content = content.replace(/lean\s*=\s*lerp\(0\.45,\s*0\.08/g, 'lean = lerp(-0.45, -0.08');
content = content.replace(/lean\s*=\s*lerp\(0\.70,\s*1\.48/g, 'lean = lerp(-0.70, -1.48');
content = content.replace(/lean\s*=\s*1\.25;\s*\/\/\s*Glute bridge/g, 'lean = -1.25; // Glute bridge');
content = content.replace(/lean\s*=\s*1\.55;\s*\/\/\s*Supine/g, 'lean = -1.55; // Supine');

// 2. Fix table rows orientation tag from 'inverted' to 'supine'
content = content.replace(/(table_inverted_row:\s*{[\s\S]*?orientation:\s*)'inverted'/g, "$1'supine'");
content = content.replace(/(table_underhand_curl:\s*{[\s\S]*?orientation:\s*)'inverted'/g, "$1'supine'");
content = content.replace(/(close_grip_table_row:\s*{[\s\S]*?orientation:\s*)'inverted'/g, "$1'supine'");
content = content.replace(/(supinated_inverted_row_elevated:\s*{[\s\S]*?orientation:\s*)'inverted'/g, "$1'supine'");

// 3. Fix tabletop collision in table rows: pull up to Y=0.62 instead of 0.78
content = content.replace(/hipY\s*=\s*lerp\(0\.22,\s*0\.58/g, 'hipY = lerp(0.20, 0.44');
content = content.replace(/hipY\s*=\s*lerp\(0\.24,\s*0\.56/g, 'hipY = lerp(0.20, 0.44');

// 4. Fix pushups hand slide in standard_pushup: keep handZ constant at 0.24
content = content.replace(/const\s+handZ\s*=\s*lerp\(0\.20,\s*0\.28,\s*descent\);/g, 'const handZ = 0.24;');
content = content.replace(/const\s+footRotations\s*=\s*\[\[-0\.45,\s*0,\s*0\],\s*\[-0\.45,\s*0,\s*0\]\];/g, 'const footRotations = [[0.35, 0, 0], [0.35, 0, 0]];');

// 5. Fix pike pushup hand slide: keep hand constant
content = content.replace(/const\s+elbowX\s*=\s*lerp\(0\.28,\s*0\.40,\s*descent\);\s*const\s+elbowY\s*=\s*lerp\(0\.32,\s*0\.16,\s*descent\);\s*const\s+poles\s*=\s*\[\[-elbowX,\s*elbowY,\s*0\.16\],\s*\[elbowX,\s*elbowY,\s*0\.16\]\];/g,
  'const elbowX = lerp(0.28, 0.38, descent);\n      const elbowY = lerp(0.32, 0.18, descent);\n      const poles = [[-elbowX, elbowY, 0.16], [elbowX, elbowY, 0.16]];');

fs.writeFileSync(specPath, content, 'utf8');
console.log('✓ Successfully applied automated spec adjustments to exerciseSpecs.js');
