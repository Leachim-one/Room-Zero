import * as THREE from 'three';
import { Athlete } from './athleteRig.js';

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
};

export function setProp(propName) {
  if (currentProp) {
    scene.remove(currentProp);
    currentProp = null;
  }
  if (propsLibrary[propName]) {
    currentProp = propsLibrary[propName]();
    scene.add(currentProp);
  }
}

// Cubic Easing helper for natural human movement cadence
function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Exercise Animations Rig Matrix (3 Pilots)
 */
const EXERCISE_RIGS = {
  // Pilot A: Seated Bench Knee Tuck / Leg Raise (User Reference Image 1)
  bench_seated_knee_tuck: {
    prop: 'bench',
    // 3/4 Side Profile with 12% padding, complete head & feet in frame
    cameraPreset: { pos: [2.85, 1.38, 1.60], target: [0, 0.55, 0.25] },
    primaryRegion: 'abs',
    secondaryRegion: 'adductors',
    animate: (t) => {
      // Cycle: 0 -> 0.5 (Tuck knees to chest), 0.5 -> 1.0 (Extend legs out)
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const eased = easeInOutCubic(cycle);

      // Trainee seated on bench cushion
      const hipY = 0.51 + 0.02 * eased;
      const hipZ = 0.08 - 0.03 * eased;
      const lean = -0.62 + 0.18 * eased;

      // Hands flat on bench cushion right behind hips
      const hands = [
        [-0.17, 0.49, -0.06],
        [0.17, 0.49, -0.06],
      ];
      const poles = [
        [-0.30, 0.48, -0.22],
        [0.30, 0.48, -0.22],
      ];

      // Knees: Start (extended forward/down) -> Peak (tucked high to chest)
      const kneeY = lerp(0.48, 0.76, eased);
      const kneeZ = lerp(0.68, 0.36, eased);
      const knees = [
        [-0.11, kneeY, kneeZ],
        [0.11, kneeY, kneeZ],
      ];

      // Feet: Start (extended ~30° outward) -> Peak (drawn in hovering over bench)
      const footY = lerp(0.32, 0.55, eased);
      const footZ = lerp(1.10, 0.68, eased);
      const feet = [
        [-0.09, footY, footZ],
        [0.09, footY, footZ],
      ];

      athlete.pose(
        [0, hipY, hipZ],
        lean,
        knees,
        feet,
        hands,
        poles,
        {
          pelvisTilt: lean + 0.14 * eased,
          trunkFlexion: 0.28 * eased,
          neckFlexion: 0.22 - 0.08 * eased,
          footRotations: [[0.55, 0, 0], [0.55, 0, 0]], // Pointed toes
          flatHands: true,
          flatDirections: [[0, 0, 1], [0, 0, 1]],
        }
      );

      athlete.style({
        primary: ['abs'],
        secondary: [],
        primaryIntensity: lerp(0.35, 1.0, eased),
      });
    },
  },

  // Pilot B: Incline Bench Push-Up
  incline_pushup: {
    prop: 'bench',
    // 3/4 Side Profile with 12% padding, complete head & feet in frame
    cameraPreset: { pos: [2.75, 1.45, 2.35], target: [0, 0.48, -0.25] },
    primaryRegion: 'chest',
    secondaryRegion: 'triceps',
    animate: (t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const eased = easeInOutCubic(cycle);
      const descent = eased; // 0 = lockout, 1 = chest touching bench cushion

      // Rigid body plank line with completely straight legs
      const footZ = -1.15;
      const footY = 0.08;
      const feet = [
        [-0.14, footY, footZ],
        [0.14, footY, footZ],
      ];

      const hipY = lerp(0.68, 0.48, descent);
      const hipZ = lerp(-0.46, -0.38, descent);
      const lean = Math.acos((hipY - footY) / 0.93);

      // Knees along straight line connecting hip to ankle
      const kneeY = (hipY + footY) / 2;
      const kneeZ = (hipZ + footZ) / 2;
      const knees = [
        [-0.14, kneeY, kneeZ],
        [0.14, kneeY, kneeZ],
      ];

      // Hands shoulder-width flat on bench cushion
      const hands = [
        [-0.23, 0.49, 0.12],
        [0.23, 0.49, 0.12],
      ];
      // Elbows track back and out at 45 degrees
      const elbowX = lerp(0.30, 0.46, descent);
      const elbowY = lerp(0.56, 0.47, descent);
      const elbowZ = lerp(-0.04, -0.08, descent);
      const poles = [
        [-elbowX, elbowY, elbowZ],
        [elbowX, elbowY, elbowZ],
      ];

      athlete.pose(
        [0, hipY, hipZ],
        lean,
        knees,
        feet,
        hands,
        poles,
        {
          footRotations: [[0.65, 0, 0], [0.65, 0, 0]],
          flatHands: true,
          flatDirections: [[0, 0, 1], [0, 0, 1]],
        }
      );

      athlete.style({
        primary: ['chest', 'triceps'],
        secondary: ['frontDelts'],
        primaryIntensity: lerp(0.3, 1.0, descent),
        secondaryIntensity: lerp(0.2, 0.65, descent),
      });
    },
  },

  // Pilot C: Wall Push-Up
  wall_pushup: {
    prop: 'wall',
    // 3/4 Side Profile with 12% padding, complete body from head to floor in frame
    cameraPreset: { pos: [2.90, 1.40, 2.35], target: [0, 0.88, 0.35] },
    primaryRegion: 'chest',
    secondaryRegion: 'frontDelts',
    animate: (t) => {
      const cycle = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const eased = easeInOutCubic(cycle);
      const descent = eased; // 0 = lockout, 1 = chest near wall

      const footZ = 0.82;
      const footY = 0.08;
      const feet = [
        [-0.15, footY, footZ],
        [0.15, footY, footZ],
      ];

      const hipY = 1.02;
      const hipZ = lerp(0.50, 0.30, descent);
      const lean = lerp(0.24, 0.36, descent);

      // Knees along straight leg line
      const kneeY = (hipY + footY) / 2;
      const kneeZ = (hipZ + footZ) / 2;
      const knees = [
        [-0.15, kneeY, kneeZ],
        [0.15, kneeY, kneeZ],
      ];

      // Hands flat on wall at shoulder height
      const hands = [
        [-0.25, 1.35, 0.02],
        [0.25, 1.35, 0.02],
      ];
      const elbowX = lerp(0.32, 0.50, descent);
      const elbowY = lerp(1.30, 1.25, descent);
      const elbowZ = lerp(0.24, 0.16, descent);
      const poles = [
        [-elbowX, elbowY, elbowZ],
        [elbowX, elbowY, elbowZ],
      ];

      athlete.pose(
        [0, hipY, hipZ],
        lean,
        knees,
        feet,
        hands,
        poles,
        {
          footRotations: [[0.35, 0, 0], [0.35, 0, 0]],
          flatHands: true,
          flatDirections: [[0, 1, 0], [0, 1, 0]],
        }
      );

      athlete.style({
        primary: ['chest'],
        secondary: ['frontDelts', 'triceps'],
        primaryIntensity: lerp(0.3, 1.0, descent),
        secondaryIntensity: lerp(0.2, 0.65, descent),
      });
    },
  },
};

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
    scene.add(athlete.root);
    isReady = true;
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

  if (!currentProp || currentProp.name !== `prop_${rig.prop}`) {
    setProp(rig.prop);
  }

  if (rig.cameraPreset) {
    camera.position.set(...rig.cameraPreset.pos);
    camera.lookAt(...rig.cameraPreset.target);
  }

  rig.animate(t);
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

// Start Studio
initStudio();
