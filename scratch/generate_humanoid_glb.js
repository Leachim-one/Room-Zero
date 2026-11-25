import fs from 'fs';
import path from 'path';

// Polyfill FileReader for GLTFExporter in Node
globalThis.FileReader = class FileReader {
  readAsArrayBuffer(blob) {
    setTimeout(async () => {
      this.result = await blob.arrayBuffer();
      if (this.onloadend) this.onloadend();
    }, 10);
  }
};

import * as THREE from '../client/node_modules/three/build/three.module.js';
import { GLTFExporter } from '../client/node_modules/three/examples/jsm/exporters/GLTFExporter.js';

console.log('Building athletic humanoid rigged 3D model for Option A...');

const scene = new THREE.Scene();
scene.name = 'Humanoid_Scene';

// Master root group
const modelRoot = new THREE.Group();
modelRoot.name = 'Humanoid_Rig';
scene.add(modelRoot);

// Materials
// Base body material: athletic studio graphite / slate
const bodyMat = new THREE.MeshStandardMaterial({
  name: 'Body_Material',
  color: 0x94a3b8,
  roughness: 0.35,
  metalness: 0.15,
});

// Muscle overlay materials with glow capability
const chestMuscleMat = new THREE.MeshStandardMaterial({
  name: 'Chest_Muscle_Mat',
  color: 0xf97316,
  emissive: 0xf97316,
  emissiveIntensity: 0.4,
  roughness: 0.3,
  transparent: true,
  opacity: 0.85,
});

const tricepsMuscleMat = new THREE.MeshStandardMaterial({
  name: 'Triceps_Muscle_Mat',
  color: 0xf97316,
  emissive: 0xf97316,
  emissiveIntensity: 0.4,
  roughness: 0.3,
  transparent: true,
  opacity: 0.85,
});

const deltoidMuscleMat = new THREE.MeshStandardMaterial({
  name: 'Deltoid_Muscle_Mat',
  color: 0x38bdf8,
  emissive: 0x38bdf8,
  emissiveIntensity: 0.3,
  roughness: 0.3,
  transparent: true,
  opacity: 0.8,
});

const coreMuscleMat = new THREE.MeshStandardMaterial({
  name: 'Core_Muscle_Mat',
  color: 0xec4899,
  emissive: 0xec4899,
  emissiveIntensity: 0.25,
  roughness: 0.3,
  transparent: true,
  opacity: 0.8,
});

// Joint accent material
const jointMat = new THREE.MeshStandardMaterial({
  name: 'Joint_Material',
  color: 0x334155,
  roughness: 0.25,
  metalness: 0.5,
});

// ─── Build Bone Hierarchy ───
// Standard humanoid rig
const hipsBone = new THREE.Bone();
hipsBone.name = 'Hips';
hipsBone.position.set(0, 0.95, 0);
modelRoot.add(hipsBone);

// Hips geometry (pelvis)
const pelvisGeo = new THREE.CylinderGeometry(0.16, 0.13, 0.16, 16);
const pelvisMesh = new THREE.Mesh(pelvisGeo, bodyMat);
pelvisMesh.name = 'Mesh_Pelvis';
hipsBone.add(pelvisMesh);

// Spine
const spineBone = new THREE.Bone();
spineBone.name = 'Spine';
spineBone.position.set(0, 0.14, 0);
hipsBone.add(spineBone);

const spineGeo = new THREE.CylinderGeometry(0.14, 0.15, 0.18, 16);
const spineMesh = new THREE.Mesh(spineGeo, bodyMat);
spineMesh.name = 'Mesh_Spine';
spineMesh.position.set(0, 0.09, 0);
spineBone.add(spineMesh);

// Abs muscle overlay on spine
const absGeo = new THREE.BoxGeometry(0.20, 0.18, 0.07);
const absMesh = new THREE.Mesh(absGeo, coreMuscleMat);
absMesh.name = 'Muscle_Abs';
absMesh.position.set(0, 0.09, 0.12);
spineBone.add(absMesh);

// Chest
const chestBone = new THREE.Bone();
chestBone.name = 'Chest';
chestBone.position.set(0, 0.18, 0);
spineBone.add(chestBone);

// Athletic chest geometry (tapered V-shape)
const chestGeo = new THREE.CylinderGeometry(0.20, 0.16, 0.24, 16);
const chestMesh = new THREE.Mesh(chestGeo, bodyMat);
chestMesh.name = 'Mesh_Chest';
chestMesh.position.set(0, 0.12, 0);
chestBone.add(chestMesh);

// Pectoral Muscle Overlays (Left & Right)
const pecGeo = new THREE.BoxGeometry(0.15, 0.13, 0.06);
const leftPec = new THREE.Mesh(pecGeo, chestMuscleMat);
leftPec.name = 'Muscle_Pectoral_L';
leftPec.position.set(-0.09, 0.14, 0.16);
leftPec.rotation.y = 0.1;
chestBone.add(leftPec);

const rightPec = new THREE.Mesh(pecGeo, chestMuscleMat);
rightPec.name = 'Muscle_Pectoral_R';
rightPec.position.set(0.09, 0.14, 0.16);
rightPec.rotation.y = -0.1;
chestBone.add(rightPec);

// Neck & Head
const neckBone = new THREE.Bone();
neckBone.name = 'Neck';
neckBone.position.set(0, 0.24, 0);
chestBone.add(neckBone);

const neckGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.08, 12);
const neckMesh = new THREE.Mesh(neckGeo, bodyMat);
neckMesh.name = 'Mesh_Neck';
neckMesh.position.set(0, 0.04, 0);
neckBone.add(neckMesh);

const headBone = new THREE.Bone();
headBone.name = 'Head';
headBone.position.set(0, 0.08, 0);
neckBone.add(headBone);

const headGeo = new THREE.SphereGeometry(0.11, 16, 14);
headGeo.scale(0.85, 1.15, 0.95);
const headMesh = new THREE.Mesh(headGeo, bodyMat);
headMesh.name = 'Mesh_Head';
headMesh.position.set(0, 0.12, 0);
headBone.add(headMesh);

// ─── Arms (Left & Right) ───
function createArm(isLeft) {
  const sign = isLeft ? -1 : 1;
  const prefix = isLeft ? 'Left' : 'Right';

  // Shoulder bone
  const shoulderBone = new THREE.Bone();
  shoulderBone.name = `${prefix}Shoulder`;
  shoulderBone.position.set(sign * 0.20, 0.21, 0);
  chestBone.add(shoulderBone);

  const shoulderJointGeo = new THREE.SphereGeometry(0.06, 12, 10);
  const shoulderJoint = new THREE.Mesh(shoulderJointGeo, jointMat);
  shoulderBone.add(shoulderJoint);

  // Upper Arm bone
  const upperArmBone = new THREE.Bone();
  upperArmBone.name = `${prefix}UpperArm`;
  upperArmBone.position.set(sign * 0.04, 0, 0);
  shoulderBone.add(upperArmBone);

  const upperArmGeo = new THREE.CylinderGeometry(0.05, 0.045, 0.28, 14);
  const upperArmMesh = new THREE.Mesh(upperArmGeo, bodyMat);
  upperArmMesh.name = `Mesh_${prefix}UpperArm`;
  upperArmMesh.position.set(0, -0.14, 0);
  upperArmBone.add(upperArmMesh);

  // Deltoid Muscle
  const deltoidGeo = new THREE.SphereGeometry(0.065, 12, 10);
  deltoidGeo.scale(1.1, 1.3, 1.1);
  const deltoidMesh = new THREE.Mesh(deltoidGeo, deltoidMuscleMat);
  deltoidMesh.name = `Muscle_${prefix}Deltoid`;
  deltoidMesh.position.set(sign * 0.03, -0.05, 0);
  upperArmBone.add(deltoidMesh);

  // Triceps Muscle (Posterior side of upper arm)
  const tricepsGeo = new THREE.CylinderGeometry(0.04, 0.035, 0.18, 12);
  const tricepsMesh = new THREE.Mesh(tricepsGeo, tricepsMuscleMat);
  tricepsMesh.name = `Muscle_${prefix}Triceps`;
  tricepsMesh.position.set(0, -0.12, -0.035);
  upperArmBone.add(tricepsMesh);

  // Forearm bone
  const lowerArmBone = new THREE.Bone();
  lowerArmBone.name = `${prefix}LowerArm`;
  lowerArmBone.position.set(0, -0.28, 0);
  upperArmBone.add(lowerArmBone);

  const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), jointMat);
  lowerArmBone.add(elbowJoint);

  const lowerArmGeo = new THREE.CylinderGeometry(0.045, 0.035, 0.26, 14);
  const lowerArmMesh = new THREE.Mesh(lowerArmGeo, bodyMat);
  lowerArmMesh.name = `Mesh_${prefix}LowerArm`;
  lowerArmMesh.position.set(0, -0.13, 0);
  lowerArmBone.add(lowerArmMesh);

  // Hand bone
  const handBone = new THREE.Bone();
  handBone.name = `${prefix}Hand`;
  handBone.position.set(0, -0.26, 0);
  lowerArmBone.add(handBone);

  const handGeo = new THREE.BoxGeometry(0.07, 0.09, 0.03);
  const handMesh = new THREE.Mesh(handGeo, bodyMat);
  handMesh.name = `Mesh_${prefix}Hand`;
  handMesh.position.set(0, -0.045, 0);
  handBone.add(handMesh);
}

createArm(true);  // Left
createArm(false); // Right

// ─── Legs (Left & Right) ───
function createLeg(isLeft) {
  const sign = isLeft ? -1 : 1;
  const prefix = isLeft ? 'Left' : 'Right';

  // Upper Leg bone
  const upperLegBone = new THREE.Bone();
  upperLegBone.name = `${prefix}UpperLeg`;
  upperLegBone.position.set(sign * 0.10, -0.08, 0);
  hipsBone.add(upperLegBone);

  const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), jointMat);
  upperLegBone.add(hipJoint);

  const upperLegGeo = new THREE.CylinderGeometry(0.075, 0.055, 0.42, 14);
  const upperLegMesh = new THREE.Mesh(upperLegGeo, bodyMat);
  upperLegMesh.name = `Mesh_${prefix}UpperLeg`;
  upperLegMesh.position.set(0, -0.21, 0);
  upperLegBone.add(upperLegMesh);

  // Lower Leg bone
  const lowerLegBone = new THREE.Bone();
  lowerLegBone.name = `${prefix}LowerLeg`;
  lowerLegBone.position.set(0, -0.42, 0);
  upperLegBone.add(lowerLegBone);

  const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), jointMat);
  lowerLegBone.add(kneeJoint);

  const lowerLegGeo = new THREE.CylinderGeometry(0.055, 0.04, 0.40, 14);
  const lowerLegMesh = new THREE.Mesh(lowerLegGeo, bodyMat);
  lowerLegMesh.name = `Mesh_${prefix}LowerLeg`;
  lowerLegMesh.position.set(0, -0.20, 0);
  lowerLegBone.add(lowerLegMesh);

  // Foot bone
  const footBone = new THREE.Bone();
  footBone.name = `${prefix}Foot`;
  footBone.position.set(0, -0.40, 0);
  lowerLegBone.add(footBone);

  const footGeo = new THREE.BoxGeometry(0.08, 0.06, 0.22);
  const footMesh = new THREE.Mesh(footGeo, bodyMat);
  footMesh.name = `Mesh_${prefix}Foot`;
  footMesh.position.set(0, -0.03, 0.06);
  footBone.add(footMesh);
}

createLeg(true);  // Left
createLeg(false); // Right

// ─── Export to GLB ───
const targetDir = path.resolve('./client/public/models');
if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}
const targetFile = path.join(targetDir, 'humanoid.glb');

const exporter = new GLTFExporter();
exporter.parse(
  scene,
  (gltf) => {
    fs.writeFileSync(targetFile, Buffer.from(gltf));
    const stats = fs.statSync(targetFile);
    console.log(`✅ Generated humanoid.glb successfully!`);
    console.log(`   Path: ${targetFile}`);
    console.log(`   Size: ${Math.round(stats.size / 1024)} KB (${stats.size} bytes)`);
    process.exit(0);
  },
  (err) => {
    console.error('❌ Failed to export GLTF:', err);
    process.exit(1);
  },
  { binary: true }
);
