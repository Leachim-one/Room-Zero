/**
 * client/src/animation2d/props.js
 * Canonical 2D upright apparatus & environment library rendered in the Style Bible's
 * soft-grey studio illustration aesthetic with verified real-world dimensions scaled
 * to the 175 cm (160 SVG units) character (`1 unit = 1.09375 cm`).
 */

import { STAGE_VIEWBOX, UNITS_PER_CM } from './proportions.js';

const FLOOR_Y = STAGE_VIEWBOX.floorY; // 225

export const PROP_DIMENSION_SPECS_CM = Object.freeze({
  floor: { widthCm: 360, heightCm: 2 },
  floor_mat: { lengthCm: 183, thicknessCm: 1.5, widthCm: 61 },
  wall: { heightCm: 224, thicknessCm: 18 },
  chair: { seatHeightCm: 46, seatDepthCm: 44, backrestHeightCm: 88 },
  bench: { heightCm: 44, lengthCm: 105, padThicknessCm: 8 },
  table: { heightCm: 76, widthCm: 120, topThicknessCm: 4.5 },
  doorframe: { heightCm: 204, jambWidthCm: 11, leafWidthCm: 66, handleHeightCm: 100 },
  towel: { lengthCm: 110, widthCm: 6 },
  dumbbell: { lengthCm: 32, plateDiameterCm: 16, gripDiameterCm: 3.2 },
  backpack: { heightCm: 45, widthCm: 30, depthCm: 18 },
});

/**
 * Builds canonical prop geometry given a prop descriptor `{ type, x, width, height, side }`.
 */
export function buildPropGeometry(propDesc) {
  if (!propDesc || !propDesc.type) return null;
  const type = propDesc.type;

  if (type === 'floor') {
    const x = propDesc.x ?? 24;
    const width = propDesc.width ?? 312;
    return {
      type: 'floor',
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.floor,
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
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.floor_mat,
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
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.bench,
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

  if (type === 'chair') {
    const x = propDesc.x ?? 56;
    const seatW = propDesc.width ?? 50;
    const seatH = propDesc.height ?? propDesc.seatHeight ?? 48; // ~46-52 cm
    const seatY = FLOOR_Y - seatH;
    const backrestSide = propDesc.backrestSide || 'left';
    const backX = backrestSide === 'left' ? x : x + seatW - 6;
    return {
      type: 'chair',
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.chair,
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
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.wall,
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
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.table,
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

  if (type === 'doorframe' || type === 'door') {
    const side = propDesc.side || 'left';
    const x = propDesc.x ?? (side === 'left' ? 76 : 272);
    const width = propDesc.width ?? 14;
    const hasBar = Boolean(propDesc.hasBar);
    const barY = propDesc.barY ?? 28;
    const barWidth = propDesc.barWidth ?? 118;
    const barX = propDesc.barX ?? (side === 'left' ? x + 6 : x - barWidth + 10);
    const contactX = side === 'left' ? x + width : x;
    const jambTopY = 22;
    const jambHeight = FLOOR_Y - jambTopY; // 203 SVG units (~222 cm top frame)
    const swingAngleDeg = propDesc.swingAngleDeg ?? 32;
    const leafW = propDesc.leafWidth ?? 38;
    const handleY = propDesc.handleY ?? FLOOR_Y - 92; // ~100 cm architectural handle height
    const anchorY = propDesc.anchorY ?? handleY;
    return {
      type: 'doorframe',
      realWorldDimensionsCm: PROP_DIMENSION_SPECS_CM.doorframe,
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

  return null;
}

export function buildPropsList(propDescs = []) {
  return (propDescs || []).map(buildPropGeometry).filter(Boolean);
}
