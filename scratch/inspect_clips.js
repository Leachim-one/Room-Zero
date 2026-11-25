import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import fs from 'fs';
import path from 'path';

const modelsDir = path.resolve('client/public/models');
const files = fs.readdirSync(modelsDir).filter(f => f.endsWith('.fbx'));

const loader = new FBXLoader();
for (const f of files) {
  const buf = fs.readFileSync(path.join(modelsDir, f));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const fbx = loader.parse(ab, '');
  const clip = fbx.animations[0];
  console.log(f.padEnd(28), 'Duration:', clip ? clip.duration.toFixed(2) + 's' : 'none', 'Tracks:', clip ? clip.tracks.length : 0);
}
