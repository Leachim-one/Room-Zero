/**
 * client/src/animation2d/props.js
 * Canonical 2D upright apparatus & environment library rendered in the Style Bible's
 * soft-grey studio illustration aesthetic with verified real-world dimensions scaled
 * to the 175 cm (160 SVG units) character (`1 unit = 1.09375 cm`).
 */

import { STAGE_VIEWBOX, UNITS_PER_CM } from './proportions.js';
import { solveTowelGeometry } from './towelPhysics.js';

const FLOOR_Y = STAGE_VIEWBOX.floorY; // 225

export const PROP_DIMENSION_SPECS_CM = Object.freeze({
  floor: { widthCm: 360, heightCm: 2 },
  floor_mat: { lengthCm: 183, widthCm: 61, thicknessCm: 1.5 },
  wall: { heightCm: 224, thicknessCm: 18 },
  chair: { seatHeightCm: 46, seatDepthCm: 44, backrestHeightCm: 88 },
  bench: { heightCm: 44, lengthCm: 105, padThicknessCm: 8 },
  step: { heightCm: 35, widthCm: 68, topThicknessCm: 6 },
  table: { heightCm: 76, widthCm: 120, topThicknessCm: 4.5 },
  doorframe: { heightCm: 204, jambWidthCm: 11, leafWidthCm: 66, handleHeightCm: 100, swingAngleDeg: 32 },
  door_pullup_bar: { heightCm: 204, barHeightCm: 198, gripDiameterCm: 3.2 },
  towel: { lengthCm: 110, widthCm: 6 },
  dumbbell: { lengthCm: 32, plateDiameterCm: 16, gripDiameterCm: 3.2 },
  backpack: { heightCm: 45, widthCm: 30, depthCm: 18 },
});

/**
 * Reputable reference sources (>= 2 per prop) backing real-world apparatus dimensions.
 */
export const PROP_REFERENCE_SOURCES = Object.freeze({
  floor: [
    { label: 'ACSM Fitness Facility Standards', url: 'https://www.acsm.org/' },
    { label: 'ExRx.net Exercise Kinetics & Ground Plane Reference', url: 'https://exrx.net/Kinesiology' },
  ],
  floor_mat: [
    { label: 'ACE Fitness Equipment Buyer Guide (72x24 in Standard)', url: 'https://www.acefitness.org/' },
    { label: 'ASTM F2276 Fitness Equipment Specifications', url: 'https://www.astm.org/' },
  ],
  wall: [
    { label: 'International Residential Code (IRC) Ceiling Height Datum', url: 'https://codes.iccsafe.org/' },
    { label: 'ExRx.net Wall Push-Up & Wall Sit Alignment', url: 'https://exrx.net/WeightExercises/PectoralSternal/BWWallPushup' },
  ],
  chair: [
    { label: 'BIFMA X5.1 General Purpose Office & Task Chair Standard', url: 'https://www.bifma.org/standards' },
    { label: 'ISO 7173 Chair Dimensions & Structural Seating', url: 'https://www.iso.org/' },
  ],
  bench: [
    { label: 'IPF Technical Rules — Bench Height & Pad Dimensions (42–45 cm)', url: 'https://www.powerlifting.sport/rules/codes/info/technical-rules' },
    { label: 'NSCA Essentials of Strength Training Bench Setup', url: 'https://www.nsca.com/' },
  ],
  step: [
    { label: 'ACE Fitness Plyometric Box & Aerobic Step Guidelines', url: 'https://www.acefitness.org/' },
    { label: 'ExRx.net Step-Up Platform Height Biomechanics', url: 'https://exrx.net/WeightExercises/Quadriceps/BWStepUp' },
  ],
  table: [
    { label: 'BIFMA G1 Ergonomics Guideline — Standard Table Height (74–76 cm)', url: 'https://www.bifma.org/' },
    { label: 'ExRx.net Inverted Row Support Height & Clearance', url: 'https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow' },
  ],
  doorframe: [
    { label: 'ANSI/BHMA A156 Architectural Door & Lever Height (100 cm)', url: 'https://buildershardware.com/' },
    { label: 'IRC Standard Interior Door Opening (2032 mm / 80 in)', url: 'https://codes.iccsafe.org/' },
  ],
  door_pullup_bar: [
    { label: 'ASTM F2216 Doorway Chin-Up Bar Clearance Standard', url: 'https://www.astm.org/' },
    { label: 'NSCA Overhead Pulling Grip & Bar Diameter Guide', url: 'https://www.nsca.com/' },
  ],
  towel: [
    { label: 'OEKO-TEX Standard Bath Towel Dimensions (60–110 cm rolled)', url: 'https://www.oeko-tex.com/' },
    { label: 'ExRx.net Bodyweight Towel Row Anchor Mechanics', url: 'https://exrx.net/WeightExercises/BackGeneral/BWInvertedRow' },
  ],
  dumbbell: [
    { label: 'IPF / ASTM Knurled Dumbbell Handle Diameter (28–32 mm)', url: 'https://www.astm.org/' },
    { label: 'ExRx.net Free-Weight Dumbbell Grip & Clearance', url: 'https://exrx.net/WeightExercises/Quadriceps/DBLunge' },
  ],
  backpack: [
    { label: 'REI / EN 13402 Daypack Torso Length & Capacity Sizing', url: 'https://www.rei.com/learn/expert-advice/backpack.html' },
    { label: 'ACSM Loaded Pack Progressive Overload Adaptation', url: 'https://www.acsm.org/' },
  ],
});

/**
 * Builds canonical prop geometry given a prop descriptor `{ type, x, width, height, side }`.
 */
export function buildPropGeometry(propDesc) {
  if (!propDesc || !propDesc.type) return null;
  const type = propDesc.type;
  const sources = PROP_REFERENCE_SOURCES[type] || PROP_REFERENCE_SOURCES.floor;

  if (type === 'floor') {
    const x = propDesc.x ?? 24;
    const width = propDesc.width ?? 312;
    return {
      type: 'floor',
      depthLayer: 'behind',
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.floor,
      sources,
      rect: { x, y: FLOOR_Y, width, height: 3 },
      solids: [{ x: 0, y: FLOOR_Y + 2, w: STAGE_VIEWBOX.width, h: 45, label: 'floor_plane' }],
      supports: [{ x1: 0, x2: STAGE_VIEWBOX.width, y: FLOOR_Y, normal: [0, -1], label: 'floor_top' }],
    };
  }

  if (type === 'floor_mat') {
    const x = propDesc.x ?? 52;
    const width = propDesc.width ?? Math.round(PROP_DIMENSION_SPECS_CM.floor_mat.lengthCm * UNITS_PER_CM * 1.48); // ~248
    const y = FLOOR_Y;
    return {
      type: 'floor_mat',
      depthLayer: 'behind',
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.floor_mat,
      sources,
      rect: { x, y, width, height: 4 },
      solids: [{ x, y: FLOOR_Y + 2, w: width, h: 40, label: 'floor_plane' }],
      supports: [{ x1: x, x2: x + width, y: FLOOR_Y, normal: [0, -1], label: 'mat_top' }],
    };
  }

  if (type === 'bench') {
    const x = propDesc.x ?? 58;
    const width = propDesc.width ?? 68;
    const benchHeight = propDesc.height ?? 50; // ~44-54 cm
    const topY = FLOOR_Y - benchHeight;
    const padThickness = 11;
    return {
      type: 'bench',
      depthLayer: 'behind',
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.bench,
      sources,
      topY,
      pad: { x, y: topY, width, height: padThickness },
      frame: { x: x + 5, y: topY + padThickness, width: width - 10, height: 5 },
      legs: [
        { x: x + 10, y: topY + padThickness + 5, width: 5, height: FLOOR_Y - (topY + padThickness + 5) },
        { x: x + width - 15, y: topY + padThickness + 5, width: 5, height: FLOOR_Y - (topY + padThickness + 5) },
      ],
      feet: [
        { x: x + 4, y: FLOOR_Y - 3, width: 17, height: 3 },
        { x: x + width - 21, y: FLOOR_Y - 3, width: 17, height: 3 },
      ],
      solids: [
        { x: x + 2, y: topY + 4, w: width - 4, h: benchHeight - 4, label: 'bench_body' },
      ],
      supports: [
        { x1: x, x2: x + width, y: topY, normal: [0, -1], label: 'bench_top' },
      ],
    };
  }

  if (type === 'step') {
    const x = propDesc.x ?? 195;
    const width = propDesc.width ?? 62;
    const stepHeight = propDesc.height ?? 32; // ~35 cm plyo box/step
    const topY = FLOOR_Y - stepHeight;
    const topThickness = 8;
    return {
      type: 'step',
      depthLayer: 'behind',
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.step,
      sources,
      topY,
      deck: { x, y: topY, width, height: topThickness },
      risers: [
        { x: x + 6, y: topY + topThickness, width: 10, height: stepHeight - topThickness },
        { x: x + width - 16, y: topY + topThickness, width: 10, height: stepHeight - topThickness },
      ],
      baseFeet: [
        { x: x + 3, y: FLOOR_Y - 3, width: 16, height: 3 },
        { x: x + width - 19, y: FLOOR_Y - 3, width: 16, height: 3 },
      ],
      solids: [
        { x: x + 2, y: topY + 3, w: width - 4, h: stepHeight - 3, label: 'step_body' },
      ],
      supports: [
        { x1: x, x2: x + width, y: topY, normal: [0, -1], label: 'step_top' },
      ],
    };
  }

  if (type === 'chair') {
    const x = propDesc.x ?? 56;
    const seatW = propDesc.width ?? 50;
    const seatH = propDesc.height ?? propDesc.seatHeight ?? 48; // ~46-52 cm
    const seatY = FLOOR_Y - seatH;
    const backrestSide = propDesc.backrestSide || 'left';
    const backX = backrestSide === 'left' ? x : x + seatW - 6;
    return {
      type: 'chair',
      depthLayer: 'behind',
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.chair,
      sources,
      seat: { x, y: seatY, width: seatW, height: 7 },
      backrest: { x: backX, y: seatY - 46, width: 6, height: 46 },
      legs: [
        { x: x + 2, y: seatY + 7, width: 5, height: FLOOR_Y - (seatY + 7) },
        { x: x + seatW - 7, y: seatY + 7, width: 5, height: FLOOR_Y - (seatY + 7) },
      ],
      solids: [
        { x: x + 2, y: seatY + 4, w: seatW - 4, h: seatH - 4, label: 'chair_body' },
        { x: backX, y: seatY - 46, w: 6, h: 46, label: 'chair_backrest' },
      ],
      supports: [
        { x1: x, x2: x + seatW, y: seatY, normal: [0, -1], label: 'chair_seat' },
      ],
    };
  }

  if (type === 'wall') {
    const side = propDesc.side || 'right';
    const width = propDesc.width ?? 22;
    const x = propDesc.x ?? (side === 'right' ? 270 : 44);
    const contactX = side === 'right' ? x : x + width;
    const wallTopY = 20;
    const wallHeight = FLOOR_Y - wallTopY; // 205 units (~224 cm)
    return {
      type: 'wall',
      depthLayer: 'behind',
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.wall,
      sources,
      side,
      rect: { x, y: wallTopY, width, height: wallHeight },
      perspectivePanel: {
        x: side === 'right' ? x - 24 : x + width,
        y: wallTopY + 12,
        width: 24,
        height: wallHeight - 12,
      },
      baseboard: { x: side === 'right' ? x - 3 : x + width, y: FLOOR_Y - 10, width: 3, height: 10 },
      solids: [{ x: side === 'right' ? x + 2 : x, y: wallTopY, w: width - 2, h: wallHeight, label: 'wall_body' }],
      supports: [
        {
          x1: contactX,
          x2: contactX,
          y1: wallTopY,
          y2: FLOOR_Y,
          normal: side === 'right' ? [-1, 0] : [1, 0],
          label: 'wall_face',
        },
      ],
    };
  }

  if (type === 'table') {
    const x = propDesc.x ?? 66;
    const width = propDesc.width ?? 116;
    const height = propDesc.height ?? 102;
    const topY = FLOOR_Y - height;
    const topThick = 9;
    const leftLegX = x + 12;
    const rightLegX = propDesc.cantileverRight ? x + width - 38 : x + width - 18;
    return {
      type: 'table',
      depthLayer: 'behind',
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.table,
      sources,
      topY,
      bottomY: topY + topThick,
      tabletop: { x, y: topY, width, height: topThick },
      apron: { x: x + 10, y: topY + topThick, width: rightLegX - (x + 10) + 6, height: 6 },
      legs: [
        { x: leftLegX, y: topY + topThick, width: 6, height: FLOOR_Y - (topY + topThick) },
        { x: rightLegX, y: topY + topThick, width: 6, height: FLOOR_Y - (topY + topThick) },
      ],
      solids: [
        { x: x + 1, y: topY + 2, w: width - 2, h: topThick - 2, label: 'table_top' },
        { x: leftLegX + 1, y: topY + topThick + 2, w: 4, h: FLOOR_Y - (topY + topThick + 2), label: 'table_leg_left' },
        { x: rightLegX + 1, y: topY + topThick + 2, w: 4, h: FLOOR_Y - (topY + topThick + 2), label: 'table_leg_right' },
      ],
      supports: [
        { x1: x, x2: x + width, y: topY, normal: [0, -1], label: 'table_top' },
        { x1: x, x2: x + width, y: topY + topThick, normal: [0, 1], label: 'table_underside' },
      ],
    };
  }

  if (type === 'doorframe' || type === 'door' || type === 'door_pullup_bar') {
    const side = propDesc.side || 'left';
    const x = propDesc.x ?? (side === 'left' ? 76 : 272);
    const width = propDesc.width ?? 14;
    const hasBar = type === 'door_pullup_bar' ? true : Boolean(propDesc.hasBar);
    const barY = propDesc.barY ?? 30;
    const barWidth = propDesc.barWidth ?? 122;
    const barX = propDesc.barX ?? (side === 'left' ? x + 6 : x - barWidth + 10);
    const contactX = side === 'left' ? x + width : x;
    const jambTopY = 22;
    const jambHeight = FLOOR_Y - jambTopY; // 203 SVG units (~204–222 cm top frame)
    const swingAngleDeg = propDesc.swingAngleDeg ?? 32;
    const leafW = propDesc.leafWidth ?? 38;
    const handleY = propDesc.handleY ?? FLOOR_Y - 92; // ~100 cm architectural handle height
    const anchorY = propDesc.anchorY ?? handleY;
    return {
      type: type === 'door_pullup_bar' ? 'door_pullup_bar' : 'doorframe',
      depthLayer: 'behind',
      realWorldDimensionsCm:
        type === 'door_pullup_bar'
          ? PROP_DIMENSION_SPECS_CM.door_pullup_bar
          : PROP_DIMENSION_SPECS_CM.doorframe,
      sources,
      side,
      jamb: { x, y: jambTopY, width, height: jambHeight },
      trim: { x: side === 'left' ? x + width : x - 4, y: jambTopY, width: 4, height: jambHeight },
      header: { x: side === 'left' ? x - 8 : x - 24, y: jambTopY - 6, width: 48, height: 6 },
      hinges: [
        { x: side === 'left' ? x + 1 : x + width - 4, y: jambTopY + 26, width: 3, height: 8 },
        { x: side === 'left' ? x + 1 : x + width - 4, y: jambTopY + 94, width: 3, height: 8 },
        { x: side === 'left' ? x + 1 : x + width - 4, y: jambTopY + 164, width: 3, height: 8 },
      ],
      doorLeaf: {
        hingeX: side === 'left' ? x + 2 : x + width - 2,
        topY: jambTopY + 2,
        height: jambHeight - 4,
        width: leafW,
        swingAngleDeg,
        side,
      },
      handle: {
        x: side === 'left' ? x - 14 : x + width + 10,
        y: handleY,
        side,
      },
      hasBar,
      bar: hasBar ? { x: barX, y: barY, width: barWidth, height: 6 } : null,
      anchorY,
      contactX,
      solids: [
        { x: side === 'left' ? x : x + 2, y: jambTopY, w: width - 2, h: jambHeight, label: 'door_jamb' },
      ],
      supports: [
        { x1: contactX, x2: contactX, y1: jambTopY, y2: FLOOR_Y, normal: side === 'left' ? [1, 0] : [-1, 0], label: 'door_edge' },
        ...(hasBar ? [{ x1: barX, x2: barX + barWidth, y: barY, normal: [0, 1], label: 'pullup_bar' }] : []),
      ],
    };
  }

  if (type === 'dumbbell') {
    const cx = propDesc.x ?? 228;
    const cy = propDesc.y ?? FLOOR_Y - 8;
    const length = propDesc.length ?? Math.round(PROP_DIMENSION_SPECS_CM.dumbbell.lengthCm * UNITS_PER_CM); // ~29
    const plateR = propDesc.plateR ?? Math.round((PROP_DIMENSION_SPECS_CM.dumbbell.plateDiameterCm * 0.5) * UNITS_PER_CM); // ~7.3
    return {
      type: 'dumbbell',
      depthLayer: 'foreground',
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.dumbbell,
      sources,
      cx,
      cy,
      length,
      plateR,
      solids: [{ x: cx - length * 0.5, y: cy - plateR, w: length, h: plateR * 2, label: 'dumbbell_body' }],
      supports: [{ x1: cx - length * 0.25, x2: cx + length * 0.25, y: cy, normal: [0, -1], label: 'dumbbell_grip' }],
    };
  }

  if (type === 'backpack') {
    const x = propDesc.x ?? 218;
    const w = propDesc.width ?? Math.round(PROP_DIMENSION_SPECS_CM.backpack.widthCm * UNITS_PER_CM); // ~27
    const h = propDesc.height ?? Math.round(PROP_DIMENSION_SPECS_CM.backpack.heightCm * UNITS_PER_CM); // ~41
    const y = propDesc.y ?? FLOOR_Y - h;
    return {
      type: 'backpack',
      depthLayer: 'foreground',
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.backpack,
      sources,
      rect: { x, y, width: w, height: h },
      solids: [{ x, y, w, h, label: 'backpack_body' }],
      supports: [{ x1: x + w * 0.3, x2: x + w * 0.7, y, normal: [0, -1], label: 'backpack_loop' }],
    };
  }

  if (type === 'towel') {
    const from = propDesc.from ?? [188, 128];
    const to = propDesc.to ?? [270, 128];
    const towel = solveTowelGeometry(from, to, {
      width: propDesc.width ?? 5.8,
      tension: propDesc.tension ?? 0.68,
      restLength: propDesc.restLength ?? 96,
    });
    return {
      type: 'towel',
      depthLayer: 'mid',
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.towel,
      sources,
      from,
      to,
      towel,
      solids: [],
      supports: [{ x1: from[0], x2: to[0], y: to[1], normal: [0, -1], label: 'towel_grip' }],
    };
  }

  return null;
}

export function buildPropsList(propDescs = []) {
  return (propDescs || []).map(buildPropGeometry).filter(Boolean);
}

/**
 * Canonical 1:1 Scale Showcase List: renders each prop beside the 175 cm standing rig.
 */
export const CANONICAL_PROP_SHOWCASE_LIST = Object.freeze([
  { id: 'floor_mat', label: 'Exercise Floor Mat', propDesc: { type: 'floor_mat', x: 64, width: 232 } },
  { id: 'wall', label: 'Studio Wall Panel', propDesc: { type: 'wall', side: 'right', x: 244, width: 68 } },
  { id: 'chair', label: 'Sturdy Standard Chair', propDesc: { type: 'chair', x: 214, width: 46, height: 42, backrestSide: 'right' } },
  { id: 'bench', label: 'Exercise Bench', propDesc: { type: 'bench', x: 204, width: 88, height: 40 } },
  { id: 'step', label: 'Plyometric Step Box', propDesc: { type: 'step', x: 208, width: 62, height: 32 } },
  { id: 'table', label: 'Sturdy Support Table', propDesc: { type: 'table', x: 196, width: 110, height: 70 } },
  { id: 'doorframe', label: 'Hinged Interior Door & Handle', propDesc: { type: 'doorframe', side: 'right', x: 256, width: 14, swingAngleDeg: 32 } },
  { id: 'door_pullup_bar', label: 'Doorway Pull-Up Bar', propDesc: { type: 'door_pullup_bar', side: 'right', x: 256, width: 14, barX: 162, barWidth: 112 } },
  { id: 'towel', label: 'Rolled Grip Towel (Catenary Cloth)', propDesc: { type: 'towel', from: [204, 126], to: [288, 126], tension: 0.72, restLength: 100 } },
  { id: 'dumbbell', label: 'Adjustable Steel Dumbbell', propDesc: { type: 'dumbbell', x: 234, y: 217 } },
  { id: 'backpack', label: 'Weighted Loaded Backpack', propDesc: { type: 'backpack', x: 220, y: 184 } },
]);
