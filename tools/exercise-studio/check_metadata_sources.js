import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read seedExercises.js
const seedExercisesPath = path.resolve(__dirname, '../../server/src/seeds/seedExercises.js');
const seedContent = fs.readFileSync(seedExercisesPath, 'utf8');

// Read newT3Exercises.js
const t3Path = path.resolve(__dirname, '../../server/src/seeds/newT3Exercises.js');
const t3Content = fs.readFileSync(t3Path, 'utf8');

console.log('Seed files exist and read successfully.');
