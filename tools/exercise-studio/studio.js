import * as THREE from 'three';
window.THREE = THREE;
import { Athlete } from './athleteRig.js';
import { EXERCISE_RIGS } from './exerciseRigs.js';
import { BiomechanicalValidator } from './validators.js';

let scene, camera, renderer;
let athlete = null;
let currentProp = null;
let isReady = false;
let currentExerciseKey = 'bench_seated_knee_tuck';
let currentTheme = 'light';
let floorMat, whiteFloorMat;

// Color Palette
const COLORS = {
  clayGrey: new THREE.Color(0xb8c0cc),      // Neutral matte anatomical clay
  shortsDark: new THREE.Color(0x1e293b),    // Plain dark shorts
  primaryOrange: new THREE.Color(0xea580c), // Saturated red-orange
  peakRed: new THREE.Color(0xef4444),       // Peak contraction red
  secondaryAmber: new THREE.Color(0xf59e0b),// Secondary muscle amber
  whiteBg: new THREE.Color(0xffffff),
  darkBg: new THREE.Color(0x0f172a),        // Dark slate studio
};

// Studio Props Library
const propsLibrary = {
  bench: () => {
    const group = new THREE.Group();
    group.name = 'prop_bench';

    // 1. Black Padded Vinyl Cushion
    const padGeo = new THREE.BoxGeometry(0.32, 0.08, 1.25);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.65,
      metalness: 0.1,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(0, 0.44, 0);
    pad.castShadow = true;
    pad.receiveShadow = true;
    group.add(pad);

    // 2. Brushed Steel Frame & Legs
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x71717a,
      roughness: 0.35,
      metalness: 0.85,
    });

    const spineGeo = new THREE.BoxGeometry(0.08, 0.08, 1.15);
    const spine = new THREE.Mesh(spineGeo, steelMat);
    spine.position.set(0, 0.36, 0);
    spine.castShadow = true;
    group.add(spine);

    // Front & Back T-Legs
    [-0.45, 0.45].forEach((z) => {
      const postGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.36, 16);
      const post = new THREE.Mesh(postGeo, steelMat);
      post.position.set(0, 0.18, z);
      post.castShadow = true;
      group.add(post);

      const footGeo = new THREE.BoxGeometry(0.38, 0.04, 0.08);
      const foot = new THREE.Mesh(footGeo, steelMat);
      foot.position.set(0, 0.02, z);
      foot.castShadow = true;
      group.add(foot);

      // Rubber End Caps
      [-0.18, 0.18].forEach((x) => {
        const capGeo = new THREE.BoxGeometry(0.04, 0.045, 0.085);
        const capMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.9 });
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.set(x, 0.02, z);
        group.add(cap);
      });
    });

    return group;
  },

  wall: () => {
    const group = new THREE.Group();
    group.name = 'prop_wall';

    // Architectural Studio Wall Plane
    const wallGeo = new THREE.PlaneGeometry(3.5, 3.0);
    const wallMat = new THREE.MeshStandardMaterial({
      color: currentTheme === 'dark' ? 0x1e293b : 0xf1f5f9,
      roughness: 0.85,
      metalness: 0.0,
    });
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.set(0, 1.5, 0);
    wall.receiveShadow = true;
    group.add(wall);

    // Wall Baseboard
    const baseGeo = new THREE.BoxGeometry(3.5, 0.12, 0.04);
    const baseMat = new THREE.MeshStandardMaterial({
      color: currentTheme === 'dark' ? 0x334155 : 0xe2e8f0,
      roughness: 0.5,
    });
    const baseboard = new THREE.Mesh(baseGeo, baseMat);
    baseboard.position.set(0, 0.06, 0.02);
    baseboard.castShadow = true;
    group.add(baseboard);

    return group;
  },

  table: () => {
    const group = new THREE.Group();
    group.name = 'prop_table';

    // Tabletop
    const topGeo = new THREE.BoxGeometry(1.1, 0.05, 0.75);
    const topMat = new THREE.MeshStandardMaterial({
      color: currentTheme === 'dark' ? 0x1e293b : 0x27272a,
      roughness: 0.6,
      metalness: 0.2,
    });
    const top = new THREE.Mesh(topGeo, topMat);
    top.position.set(0, 0.72, 0);
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    // 4 Steel Legs
    const legGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.70, 16);
    const legMat = new THREE.MeshStandardMaterial({
      color: 0x71717a,
      roughness: 0.35,
      metalness: 0.85,
    });
    [-0.48, 0.48].forEach((x) => {
      [-0.30, 0.30].forEach((z) => {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(x, 0.35, z);
        leg.castShadow = true;
        group.add(leg);
      });
    });

    return group;
  },

  bar: () => {
    const group = new THREE.Group();
    group.name = 'prop_bar';
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x3f3f46,
      roughness: 0.35,
      metalness: 0.85,
    });

    // Horizontal pullup crossbar
    const barGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.3, 16);
    const bar = new THREE.Mesh(barGeo, steelMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 2.15, 0);
    bar.castShadow = true;
    group.add(bar);

    // Two vertical posts
    const postGeo = new THREE.CylinderGeometry(0.03, 0.03, 2.15, 16);
    [-0.60, 0.60].forEach((x) => {
      const post = new THREE.Mesh(postGeo, steelMat);
      post.position.set(x, 1.075, 0);
      post.castShadow = true;
      group.add(post);

      const footGeo = new THREE.BoxGeometry(0.12, 0.04, 0.70);
      const foot = new THREE.Mesh(footGeo, steelMat);
      foot.position.set(x, 0.02, 0);
      foot.castShadow = true;
      group.add(foot);
    });

    return group;
  },
};

export function setProp(propName) {
  if (currentProp) {
    scene.remove(currentProp);
    currentProp = null;
  }
  if (propName && propsLibrary[propName]) {
    currentProp = propsLibrary[propName]();
    scene.add(currentProp);
  }
}

// Initialize Three.js Studio Scene
export async function initStudio() {
  const container = document.getElementById('canvas-container');
  const width = 720;
  const height = 720;

  // 1. Scene & Background
  scene = new THREE.Scene();
  scene.background = currentTheme === 'dark' ? COLORS.darkBg : COLORS.whiteBg;

  // 2. Camera: Perspective camera with 34mm FOV
  camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
  camera.position.set(2.8, 1.4, 1.6);
  camera.lookAt(0, 0.55, 0.2);

  // 3. WebGLRenderer with Antialiasing & Soft Shadow Support
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(1.0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  // 4. Studio Lighting
  const ambientLight = new THREE.AmbientLight(0xffffff, currentTheme === 'dark' ? 0.65 : 0.95);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
  keyLight.position.set(-2.8, 5.0, 3.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 15;
  keyLight.shadow.camera.left = -2;
  keyLight.shadow.camera.right = 2;
  keyLight.shadow.camera.top = 2.5;
  keyLight.shadow.camera.bottom = -0.5;
  keyLight.shadow.bias = -0.0004;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xf1f5f9, 0.7);
  fillLight.position.set(3.5, 2.5, 2.0);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xe2e8f0, currentTheme === 'dark' ? 0.9 : 0.6);
  rimLight.position.set(0, 3.0, -4.0);
  scene.add(rimLight);

  // 5. Contact Shadow Floor Plane
  const floorGeo = new THREE.PlaneGeometry(12, 12);
  floorMat = new THREE.ShadowMaterial({ opacity: currentTheme === 'dark' ? 0.35 : 0.16 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  scene.add(floor);

  const whiteFloorGeo = new THREE.PlaneGeometry(12, 12);
  whiteFloorMat = new THREE.MeshBasicMaterial({ color: currentTheme === 'dark' ? 0x0f172a : 0xffffff });
  const whiteFloor = new THREE.Mesh(whiteFloorGeo, whiteFloorMat);
  whiteFloor.rotation.x = -Math.PI / 2;
  whiteFloor.position.y = -0.001;
  scene.add(whiteFloor);

  // 6. Load Anatomical Athlete Model
  try {
    athlete = await Athlete.load(
      '/tools/exercise-studio/models/athlete.glb',
      '/tools/exercise-studio/models/athlete.rig.json'
    );
    window.athlete = athlete;
    scene.add(athlete.root);
    isReady = true;
    window.scene = scene;
    window.camera = camera;
    window.renderer = renderer;
    console.log('Studio initialized successfully with Athlete model.');
    renderer.render(scene, camera);
  } catch (err) {
    console.error('Failed to load Athlete model:', err);
  }
}

/**
 * Public deterministic frame rendering API exposed on window
 */
window.renderExerciseFrame = function (exerciseKey, t) {
  if (!isReady || !athlete) return false;
  currentExerciseKey = exerciseKey;

  const rig = EXERCISE_RIGS[exerciseKey] || EXERCISE_RIGS.bench_seated_knee_tuck;

  const desiredPropName = rig.prop ? `prop_${rig.prop}` : null;
  if (!currentProp && desiredPropName) {
    setProp(rig.prop);
  } else if (currentProp && currentProp.name !== desiredPropName) {
    setProp(rig.prop);
  }

  if (currentProp) {
    const offset = rig.spec?.propOffset || rig.propOffset || [0, 0, 0];
    currentProp.position.set(...offset);
    const rot = rig.spec?.propRotation || rig.propRotation || [0, 0, 0];
    currentProp.rotation.set(...rot);
  }

  if (rig.cameraPreset) {
    camera.position.set(...rig.cameraPreset.pos);
    camera.lookAt(...rig.cameraPreset.target);
  }

  if (rig.animate.length >= 2) {
    rig.animate(athlete, t);
  } else {
    rig.animate(t);
  }

  renderer.render(scene, camera);
  return true;
};

/**
 * Set Studio Theme ('light' | 'dark')
 */
window.setStudioTheme = function (theme) {
  currentTheme = theme;
  if (!scene) return;
  scene.background = currentTheme === 'dark' ? COLORS.darkBg : COLORS.whiteBg;
  if (floorMat) floorMat.opacity = currentTheme === 'dark' ? 0.35 : 0.16;
  if (whiteFloorMat) whiteFloorMat.color.set(currentTheme === 'dark' ? 0x0f172a : 0xffffff);
  if (currentProp) setProp(currentProp.name.replace('prop_', ''));
};

/**
 * Project muscle centroid to normalized screen space [0-100%]
 */
window.getMuscleCalloutAnchor = function (exerciseKey) {
  if (!athlete || !camera) return { x: 50, y: 50 };
  const key = exerciseKey || currentExerciseKey;
  const rig = EXERCISE_RIGS[key] || EXERCISE_RIGS.bench_seated_knee_tuck;
  const worldPos = athlete.getMuscleCenter(rig.primaryRegion).clone();
  worldPos.project(camera);

  const x = ((worldPos.x + 1) / 2) * 100;
  const y = ((-worldPos.y + 1) / 2) * 100;

  return {
    x: Number(x.toFixed(1)),
    y: Number(y.toFixed(1)),
  };
};

window.isStudioReady = function () {
  return isReady;
};

let activeValidator = null;

window.initExerciseValidation = function (exerciseKey) {
  const key = exerciseKey || currentExerciseKey;
  const rig = EXERCISE_RIGS[key] || EXERCISE_RIGS.bench_seated_knee_tuck;
  activeValidator = new BiomechanicalValidator(rig.spec || {});
  activeValidator.reset();
  return true;
};

window.validateFrame = function (t, frameIndex, totalFrames) {
  if (!activeValidator || !athlete) return { passed: true, issues: [] };
  return activeValidator.validateFrame(athlete, t, frameIndex, totalFrames);
};

window.validateCycle = function () {
  if (!activeValidator) return { passed: true, issues: [] };
  return activeValidator.validateCycle();
};

// Start Studio
initStudio();
