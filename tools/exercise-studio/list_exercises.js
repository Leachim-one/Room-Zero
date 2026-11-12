import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const seedPath = path.resolve(__dirname, '../../server/src/seeds/seedExercises.js');
const seedContent = fs.readFileSync(seedPath, 'utf8');
const baseMatches = [...seedContent.matchAll(/key:\s*['"]([a-z0-9_]+)['"]/g)].map(m => m[1]);

console.log('Matches in seedExercises.js:', baseMatches.length);
console.log(baseMatches);
