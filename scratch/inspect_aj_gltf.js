import fs from 'fs';

const buf = fs.readFileSync('client/public/models/Aj.glb');
// Let's parse the JSON chunk of the GLB (first 12 bytes header, then chunk length and type)
const jsonChunkLength = buf.readUInt32LE(12);
const jsonChunk = buf.subarray(20, 20 + jsonChunkLength).toString('utf8');
const gltf = JSON.parse(jsonChunk);

console.log('Meshes:', gltf.meshes.map(m => m.name));
console.log('Materials:', JSON.stringify(gltf.materials, null, 2));
console.log('Textures count:', gltf.textures ? gltf.textures.length : 0);
console.log('Images count:', gltf.images ? gltf.images.length : 0);
