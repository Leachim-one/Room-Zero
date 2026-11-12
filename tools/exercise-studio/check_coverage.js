import { EXERCISE_RIGS } from './exerciseRigs.js';
import { EXERCISE_METADATA } from './exerciseMetadata.js';

const rigKeys = Object.keys(EXERCISE_RIGS);
const metaKeys = Object.keys(EXERCISE_METADATA);

console.log('Rig keys count:', rigKeys.length);
console.log('Metadata keys count:', metaKeys.length);

const missingRigs = metaKeys.filter(k => !EXERCISE_RIGS[k]);
const missingMeta = rigKeys.filter(k => !EXERCISE_METADATA[k]);

if (missingRigs.length > 0) {
  console.error('Missing rigs for metadata:', missingRigs);
} else {
  console.log('✓ All metadata exercises have matching rigs!');
}

if (missingMeta.length > 0) {
  console.error('Missing metadata for rigs:', missingMeta);
} else {
  console.log('✓ All rig exercises have matching metadata!');
}
