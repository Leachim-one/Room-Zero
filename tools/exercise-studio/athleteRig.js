import {
  Bone, Box3, Color, Euler, Group, Matrix4, Mesh, MeshStandardMaterial, Object3D,
  Quaternion, SkinnedMesh, Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const X = new Vector3(1, 0, 0);
const GRIP_DEPTH = 0.044;
const GRIP_LENGTH = 0.82;
const GRIP_FINGER_ANGLES = {
  index: [60, 100, 145],
  middle: [64, 110, 156],
  ring: [56, 92, 145],
  pinky: [46, 66, 90],
};

export function solveTwoBone(start, target, pole, upper, lower) {
  const direction = target.clone().sub(start);
  const rawDistance = direction.length();
  if (rawDistance < 1e-6) direction.set(0, -1, 0);
  else direction.divideScalar(rawDistance);
  const distance = Math.max(Math.abs(upper - lower) + 0.001, Math.min(upper + lower - 0.001, rawDistance));
  const end = start.clone().addScaledVector(direction, distance);
  const normal = pole.clone().sub(start);
  normal.addScaledVector(direction, -normal.dot(direction));
  if (normal.lengthSq() < 1e-8) normal.crossVectors(direction, Math.abs(direction.y) < 0.9 ? new Vector3(0, 1, 0) : X);
  normal.normalize();
  const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
  const perpendicular = Math.sqrt(Math.max(0, upper * upper - along * along));
  return { joint: start.clone().addScaledVector(direction, along).addScaledVector(normal, perpendicular), end };
}

export class Athlete {
  constructor(source, weights = {}) {
    this.weights = weights;
    this.root = new Group();
    this.manifest = source.manifest;
    const model = clone(source.gltf.scene);
    this.root.add(model);

    this.materials = new Map();
    this.geometries = new Set();
    this.ownedMaterials = new Set();
    this.rest = [];
    this.fingerDirections = new Map();
    this.calibratingTwist = false;

    let skinnedCount = 0;
    model.traverse((object) => {
      if (object.isSkinnedMesh) skinnedCount++;
      if (!object.isMesh) return;
      object.geometry = object.geometry.clone();
      this.geometries.add(object.geometry);
      const mats = [object.material].flat().map((sourceMaterial) => {
        const mat = sourceMaterial.clone();
        this.ownedMaterials.add(mat);
        if (mat.isMeshStandardMaterial) {
          const list = this.materials.get(mat.name) ?? [];
          list.push(mat);
          this.materials.set(mat.name, list);
          mat.roughness = 0.55;
          mat.metalness = 0.05;
        }
        return mat;
      });
      object.material = Array.isArray(object.material) ? mats : mats[0];
      object.castShadow = true;
      object.receiveShadow = true;
      object.frustumCulled = false;
    });

    this.root.updateMatrixWorld(true);
    const bones = new Map();
    model.traverse((object) => {
      if (!object.isBone) return;
      bones.set(object.name, object);
      this.rest.push({
        bone: object,
        position: object.position.clone(),
        quaternion: object.quaternion.clone(),
        scale: object.scale.clone(),
        world: object.getWorldQuaternion(new Quaternion()),
      });
    });

    const bone = (name) => bones.get(name);
    const chain = (first, middle, end) => {
      const a = bone(first), b = bone(middle), c = bone(end);
      const upper = b.getWorldPosition(new Vector3()).sub(a.getWorldPosition(new Vector3()));
      const lower = c.getWorldPosition(new Vector3()).sub(b.getWorldPosition(new Vector3()));
      return {
        first: a, middle: b, end: c,
        upper: upper.length(), lower: lower.length(),
        hingeNormal: upper.cross(lower).normalize().applyQuaternion(a.getWorldQuaternion(new Quaternion()).invert()),
      };
    };

    this.pelvis = bone(this.manifest.bones.pelvis);
    this.spine = this.manifest.bones.spine.map(bone);
    this.neck = bone(this.manifest.bones.neck);
    this.bindPelvis = this.pelvis.getWorldPosition(new Vector3());

    // Anatomical right (image left) first, then anatomical left
    this.sides = [this.manifest.bones.right, this.manifest.bones.left].map((side) => {
      const hand = bone(side.hand);
      let palm;
      if (side.palmLandmarks) {
        const wrist = hand.getWorldPosition(new Vector3());
        const middle = bone(side.palmLandmarks.middle).getWorldPosition(new Vector3());
        const index = bone(side.palmLandmarks.index).getWorldPosition(new Vector3());
        const pinky = bone(side.palmLandmarks.pinky).getWorldPosition(new Vector3());
        const length = middle.distanceTo(wrist);
        const along = middle.sub(wrist).normalize();
        const across = index.sub(pinky);
        across.addScaledVector(along, -across.dot(along)).normalize();
        palm = {
          frame: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(across, along, across.clone().cross(along).normalize())),
          handRotation: hand.getWorldQuaternion(new Quaternion()),
          length,
        };
      }
      return {
        arm: chain(side.upperArm, side.forearm, side.hand),
        leg: chain(side.thigh, side.shin, side.foot),
        clavicle: bone(side.clavicle),
        toe: side.toe ? bone(side.toe) : undefined,
        fingers: side.fingers ? Object.fromEntries(Object.entries(side.fingers).map(([name, names]) => [name, names.map(bone)])) : undefined,
        palm,
      };
    });

    for (const side of this.sides) {
      for (const names of Object.values(side.fingers ?? {})) {
        for (const joint of names) {
          const landmark = this.manifest.restLandmarks?.[joint.name];
          if (landmark) {
            this.fingerDirections.set(
              joint,
              new Vector3(...landmark.tail).sub(new Vector3(...landmark.head)).normalize()
                .applyQuaternion(joint.getWorldQuaternion(new Quaternion()).invert())
            );
          }
        }
      }
    }

    this.sides.forEach((side) => this.addForearmTwists(side));
  }

  static async load(modelUrl, manifestUrl, weights = {}) {
    const loader = new GLTFLoader();
    const [gltf, manifest] = await Promise.all([
      loader.loadAsync(modelUrl),
      fetch(manifestUrl).then((r) => r.json()),
    ]);
    return new Athlete({ gltf, manifest }, weights);
  }

  static createFromParsed(gltf, manifest, weights = {}) {
    return new Athlete({ gltf, manifest }, weights);
  }

  private_addForearmTwists = this.addForearmTwists;
  addForearmTwists(side) {
    const forearm = side.arm.middle;
    const origin = forearm.getWorldPosition(new Vector3());
    const axis = side.arm.end.getWorldPosition(new Vector3()).sub(origin).normalize();
    const twists = Array.from({ length: 4 }, (_, index) => {
      const b = new Bone();
      b.name = `${forearm.name}_twist_${index + 1}`;
      forearm.add(b);
      b.updateMatrixWorld(true);
      this.rest.push({
        bone: b,
        position: b.position.clone(),
        quaternion: b.quaternion.clone(),
        scale: b.scale.clone(),
        world: b.getWorldQuaternion(new Quaternion()),
      });
      return b;
    });
    side.twists = twists;
  }

  style({ primary = [], secondary = [], primaryIntensity = 1.0, secondaryIntensity = 0.6 } = {}) {
    const clayGrey = new Color(0xb0b8c4);
    const darkShorts = new Color(0x1e293b);
    const primaryColor = new Color(0xea580c).lerp(new Color(0xef4444), Math.max(0, (primaryIntensity - 0.7) / 0.3));
    const secondaryColor = new Color(0xf59e0b);

    const paint = (names, color, emissiveColor = null, emissiveIntensity = 0) => {
      for (const name of names) {
        for (const mat of this.materials.get(name) ?? []) {
          mat.color.copy(color);
          if (emissiveColor) {
            mat.emissive.copy(emissiveColor);
            mat.emissiveIntensity = emissiveIntensity;
          } else {
            mat.emissive.set(0x000000);
            mat.emissiveIntensity = 0;
          }
        }
      }
    };

    // 1. Reset all skin & shorts to default neutral matte clay
    paint(this.manifest.skinMaterials, clayGrey);
    paint(this.manifest.shortsMaterials, darkShorts);

    // 2. Secondary muscles
    for (const region of secondary) {
      const names = this.manifest.muscleMaterials[region] ?? [];
      const blended = secondaryColor.clone().lerp(clayGrey, 0.35);
      paint(names, blended, secondaryColor, secondaryIntensity * 0.4);
    }

    // 3. Primary muscles
    for (const region of primary) {
      const names = this.manifest.muscleMaterials[region] ?? [];
      paint(names, primaryColor, primaryColor, primaryIntensity * 0.65);
    }
  }

  worldRotation(object, target) {
    const parent = object.parent?.getWorldQuaternion(new Quaternion()) ?? new Quaternion();
    object.quaternion.copy(parent.invert().multiply(target));
    object.updateMatrixWorld(true);
  }

  aim(bone, child, point) {
    const origin = bone.getWorldPosition(new Vector3());
    const current = child.getWorldPosition(new Vector3()).sub(origin).normalize();
    const target = point.clone().sub(origin).normalize();
    const rotation = new Quaternion().setFromUnitVectors(current, target).multiply(bone.getWorldQuaternion(new Quaternion()));
    this.worldRotation(bone, rotation);
  }

  solve(chain, target, pole, alignHinge = false) {
    const start = chain.first.getWorldPosition(new Vector3());
    const result = solveTwoBone(start, target, pole, chain.upper, chain.lower);
    this.aim(chain.first, chain.middle, result.joint);
    if (alignHinge) {
      const axis = result.joint.clone().sub(start).normalize();
      const desired = axis.clone().cross(result.end.clone().sub(result.joint)).normalize();
      const rotation = chain.first.getWorldQuaternion(new Quaternion());
      const current = chain.hingeNormal.clone().applyQuaternion(rotation);
      const twist = Math.atan2(axis.dot(current.clone().cross(desired)), current.dot(desired));
      this.worldRotation(chain.first, new Quaternion().setFromAxisAngle(axis, twist).multiply(rotation));
    }
    this.aim(chain.middle, chain.end, result.end);
    return result.end;
  }

  grip(side, index, axis, flat = false, direction = null, closed = true) {
    if (!side.palm || !side.fingers) return side.arm.end.getWorldPosition(new Vector3());
    const wrist = side.arm.end.getWorldPosition(new Vector3());
    const along = flat
      ? new Vector3(...(direction ?? [0, 0, 1])).normalize()
      : direction
      ? new Vector3(...direction).normalize()
      : wrist.clone().sub(side.arm.middle.getWorldPosition(new Vector3())).normalize();
    const across = flat
      ? along.clone().cross(new Vector3(0, index === 0 ? -1 : 1, 0))
      : axis
      ? new Vector3(...axis)
      : new Vector3(0, 1, 0);
    across.addScaledVector(along, -across.dot(along)).normalize();
    if (across.lengthSq() < 0.1) across.set(1, 0, 0).addScaledVector(along, -along.x).normalize();
    const normal = across.clone().cross(along).normalize();
    const frame = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(across, along, normal));
    const handRotation = frame.clone().multiply(side.palm.frame.clone().invert()).multiply(side.palm.handRotation);
    const inherited = side.arm.end.getWorldQuaternion(new Quaternion());
    const delta = handRotation.clone().multiply(inherited.invert());
    const forearmAxis = wrist.clone().sub(side.arm.middle.getWorldPosition(new Vector3())).normalize();
    let twist = 2 * Math.atan2(new Vector3(delta.x, delta.y, delta.z).dot(forearmAxis), delta.w);
    if (twist > Math.PI) twist -= 2 * Math.PI;
    if (twist < -Math.PI) twist += 2 * Math.PI;
    const localAxis = forearmAxis.applyQuaternion(side.arm.middle.getWorldQuaternion(new Quaternion()).invert());
    side.twists?.forEach((b, idx) => {
      b.quaternion.setFromAxisAngle(localAxis, (twist * (idx + 1)) / side.twists.length);
      b.updateMatrixWorld(true);
    });
    this.worldRotation(side.arm.end, handRotation);
    const sign = index === 0 ? 1 : -1;
    if (flat || !closed) {
      for (const finger of ['index', 'middle', 'ring', 'pinky']) {
        for (const [joint, b] of side.fingers[finger].entries()) {
          const fAxis = this.fingerDirections.get(b);
          if (!fAxis) continue;
          const angle = flat ? 0 : [0, 0.20, 0.35][joint];
          const target = along.clone().multiplyScalar(Math.cos(angle)).addScaledVector(normal, sign * Math.sin(angle));
          const rotation = b.getWorldQuaternion(new Quaternion());
          this.worldRotation(b, new Quaternion().setFromUnitVectors(fAxis.clone().applyQuaternion(rotation), target).multiply(rotation));
        }
      }
      const thumbDirection = along.clone().multiplyScalar(0.55).addScaledVector(across, 0.84).normalize();
      for (let joint = 0; joint < side.fingers.thumb.length - 1; joint++) {
        const thumb = side.fingers.thumb[joint];
        this.aim(thumb, side.fingers.thumb[joint + 1], thumb.getWorldPosition(new Vector3()).add(thumbDirection));
      }
      return wrist.addScaledVector(along, side.palm.length * 0.70).addScaledVector(normal, flat ? sign * 0.016 : 0);
    }
    return wrist.clone().addScaledVector(along, side.palm.length * GRIP_LENGTH).addScaledVector(normal, sign * GRIP_DEPTH);
  }

  pose(hips, lean, knees, feet, hands, poles, options = {}) {
    this.root.position.set(0, 0, 0);
    for (const rest of this.rest) {
      rest.bone.position.copy(rest.position);
      rest.bone.quaternion.copy(rest.quaternion);
      rest.bone.scale.copy(rest.scale);
    }
    this.root.position.set(...hips).sub(this.bindPelvis);
    this.root.updateMatrixWorld(true);

    const pelvisRest = this.rest.find((r) => r.bone === this.pelvis);
    this.worldRotation(this.pelvis, new Quaternion().setFromAxisAngle(X, options.pelvisTilt ?? lean).multiply(pelvisRest.world));

    const bend = (lean - (options.pelvisTilt ?? lean) + (options.trunkFlexion ?? 0)) / this.spine.length;
    for (const spineBone of this.spine) {
      this.worldRotation(spineBone, new Quaternion().setFromAxisAngle(X, bend).multiply(spineBone.getWorldQuaternion(new Quaternion())));
    }

    if (options.neckFlexion) {
      this.worldRotation(this.neck, new Quaternion().setFromAxisAngle(X, options.neckFlexion).multiply(this.neck.getWorldQuaternion(new Quaternion())));
    }

    const resolvedHands = [];
    for (let i = 0; i < 2; i++) {
      const side = this.sides[i];
      this.solve(side.leg, new Vector3(...feet[i]), new Vector3(...knees[i]));
      resolvedHands.push(this.solve(side.arm, new Vector3(...hands[i]), new Vector3(...poles[i]), true));

      for (const [boneObj, rotations] of [[side.leg.end, options.footRotations], [side.arm.end, options.handRotations]]) {
        if (!rotations?.[i]) continue;
        const rest = this.rest.find((item) => item.bone === boneObj);
        this.worldRotation(boneObj, new Quaternion().setFromEuler(new Euler(...rotations[i])).multiply(rest.world));
      }

      if (options.flatToes?.[i] && side.toe) {
        this.worldRotation(side.toe, this.rest.find((item) => item.bone === side.toe).world.clone());
      }

      const flat = options.flatHands || options.flatHandSides?.[i];
      if (options.grip || options.openHands || flat) {
        resolvedHands[i] = this.grip(
          side,
          i,
          options.gripAxes?.[i],
          flat,
          flat ? options.flatDirections?.[i] : options.gripDirections?.[i],
          !options.openHands
        );
      }
    }

    this.root.updateMatrixWorld(true);
    return {
      hands: resolvedHands,
      elbows: this.sides.map((side) => side.arm.middle.getWorldPosition(new Vector3())),
      knees: this.sides.map((side) => side.leg.middle.getWorldPosition(new Vector3())),
      feet: this.sides.map((side) => side.leg.end.getWorldPosition(new Vector3())),
    };
  }

  getMuscleCenter(region) {
    const names = this.manifest.muscleMaterials[region] ?? [];
    if (!names.length) return new Vector3(0, 0.8, 0);
    const box = new Box3();
    let found = false;
    this.root.traverse((obj) => {
      if (obj.isSkinnedMesh) {
        const matNames = [obj.material].flat().map((m) => m.name);
        if (names.some((n) => matNames.includes(n))) {
          box.expandByObject(obj);
          found = true;
        }
      }
    });
    if (!found) return new Vector3(0, 0.8, 0);
    const center = new Vector3();
    box.getCenter(center);
    return center;
  }

  dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.ownedMaterials.forEach((m) => m.dispose());
    this.root.traverse((obj) => {
      if (obj.isSkinnedMesh) obj.skeleton.dispose();
    });
  }
}
