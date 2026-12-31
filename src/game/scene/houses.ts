import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Quaternion,
  Shape,
  ShapeGeometry,
  Vector3,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DISTRICT_DEFS, DISTRICTS } from '../../data/residents';
import { terrainHeightAt } from '../world/heightfield';
import { orientedBoxCollider, type Collider } from '../worldTypes';
import { toonGradient } from './materials';
import { PALETTE } from './palette';

const WALL_COLORS = [PALETTE.wood, 0xb98a5a, 0xa97a52];
const ROOF_COLORS = [PALETTE.roof, PALETTE.roofDark, PALETTE.teal];
const ROOF_TRIMS = [PALETTE.roofDark, 0x8f3a2b, 0x1f7f7a];
const LOG_SEAM = 0x7d5233;
const DOOR_COLOR = 0x5b4030;
const WINDOW_COLOR = 0xffcc66;

function coloredPart(
  geometry: BufferGeometry,
  color: number,
  x = 0,
  y = 0,
  z = 0,
  sx = 1,
  sy = 1,
  sz = 1,
  rx = 0,
  ry = 0,
  rz = 0,
): BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  geometry.dispose();
  const matrix = new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(rx, ry, rz)),
    new Vector3(sx, sy, sz),
  );
  g.applyMatrix4(matrix);
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const count = g.getAttribute('position').count;
  const c = new Color(color);
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    data[i * 3] = c.r;
    data[i * 3 + 1] = c.g;
    data[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new Float32BufferAttribute(data, 3));
  return g;
}

function mergeColored(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) {
    throw new Error('createDistrictHouses: failed to merge house geometry (attribute mismatch)');
  }
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

function box(
  target: BufferGeometry[],
  color: number,
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  target.push(
    coloredPart(new BoxGeometry(width, height, depth), color, x, y, z, 1, 1, 1, rx, ry, rz),
  );
}

function gableShape(halfWidth: number, height: number): Shape {
  const shape = new Shape();
  shape.moveTo(-halfWidth, 0);
  shape.lineTo(halfWidth, 0);
  shape.lineTo(0, height);
  shape.closePath();
  return shape;
}

/** Процедурный домик в локальных координатах: +Z — фасад с крыльцом. */
function buildHouseParts(
  variant: number,
  structure: BufferGeometry[],
  windows: BufferGeometry[],
): void {
  const index = ((variant % 3) + 3) % 3;
  const wall = WALL_COLORS[index];
  const roof = ROOF_COLORS[index];
  const roofTrim = ROOF_TRIMS[index];

  // Каменный цоколь и сруб.
  box(structure, PALETTE.stone, 5.9, 0.35, 4.7, 0, 0.175, 0);
  box(structure, wall, 5.6, 3.0, 4.4, 0, 1.85, 0);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(structure, PALETTE.woodDark, 0.28, 3.05, 0.28, sx * 2.7, 1.85, sz * 2.1);
    }
  }
  // Горизонтальные швы брёвен на всех четырёх стенах.
  for (const y of [1.15, 1.85, 2.55]) {
    box(structure, LOG_SEAM, 5.68, 0.07, 0.1, 0, y, 2.21);
    box(structure, LOG_SEAM, 5.68, 0.07, 0.1, 0, y, -2.21);
    box(structure, LOG_SEAM, 0.1, 0.07, 4.48, 2.81, y, 0);
    box(structure, LOG_SEAM, 0.1, 0.07, 4.48, -2.81, y, 0);
  }

  // Двускатная крыша с коньком и фронтонами. Скаты слегка опущены, чтобы
  // карниз перекрывал верх стены, а фронтон был выровнен по линии кровли.
  const roofBaseY = 3.35;
  const roofHeight = 1.8;
  const roofHalf = 3.1;
  const roofThickness = 0.2;
  const roofDrop = 0.12;
  const angle = Math.atan2(roofHeight, roofHalf);
  const slopeLength = Math.hypot(roofHalf, roofHeight) + 0.45;
  const slopeX = roofHalf / 2;
  const roofMidY = roofBaseY + roofHeight / 2 - roofDrop;
  box(
    structure,
    roof,
    slopeLength,
    roofThickness,
    5.0,
    -slopeX,
    roofMidY,
    0,
    0,
    0,
    angle,
  );
  box(
    structure,
    roof,
    slopeLength,
    roofThickness,
    5.0,
    slopeX,
    roofMidY,
    0,
    0,
    0,
    -angle,
  );
  box(structure, roofTrim, 0.26, 0.26, 5.1, 0, roofBaseY + roofHeight - roofDrop + 0.1, 0);

  // Низ фронтона утоплен в стену, а его скаты идут выше линии кровли.
  const gableHalf = 2.8;
  const gableBaseY = roofBaseY - 0.05;
  const roofUndersideAtRidge =
    roofMidY + Math.tan(angle) * slopeX - roofThickness / 2 / Math.cos(angle);
  const gableHeight = roofUndersideAtRidge + 0.15 - gableBaseY;
  const gable = gableShape(gableHalf, gableHeight);
  structure.push(coloredPart(new ShapeGeometry(gable), wall, 0, gableBaseY, 2.21));
  structure.push(
    coloredPart(new ShapeGeometry(gable), wall, 0, gableBaseY, -2.21, 1, 1, 1, 0, Math.PI, 0),
  );

  // Труба на левом скате.
  box(structure, PALETTE.stone, 0.62, 1.9, 0.62, -1.6, 5.05, -1.0);
  box(structure, PALETTE.stoneDark, 0.78, 0.14, 0.78, -1.6, 6.07, -1.0);

  // Дверь с наличником и ручкой.
  box(structure, DOOR_COLOR, 1.05, 2.05, 0.12, 0, 1.375, 2.25);
  box(structure, PALETTE.wallWhite, 1.38, 0.16, 0.16, 0, 2.47, 2.27);
  box(structure, PALETTE.wallWhite, 0.13, 2.22, 0.16, -0.6, 1.46, 2.27);
  box(structure, PALETTE.wallWhite, 0.13, 2.22, 0.16, 0.6, 1.46, 2.27);
  box(structure, 0xd9b86c, 0.07, 0.07, 0.08, 0.34, 1.35, 2.34);

  // Два окна с тёплым стеклом, переплётом, подоконником и ставнями.
  for (const side of [-1, 1]) {
    const wx = side * 1.72;
    box(structure, PALETTE.wallWhite, 1.02, 1.14, 0.12, wx, 1.95, 2.25);
    windows.push(coloredPart(new BoxGeometry(0.78, 0.9, 0.08), WINDOW_COLOR, wx, 1.95, 2.325));
    box(structure, PALETTE.woodDark, 0.06, 0.9, 0.05, wx, 1.95, 2.37);
    box(structure, PALETTE.woodDark, 0.78, 0.06, 0.05, wx, 1.95, 2.37);
    box(structure, PALETTE.wallWhite, 1.26, 0.09, 0.3, wx, 1.33, 2.36);
    for (const shutterSide of [-1, 1]) {
      box(
        structure,
        PALETTE.woodDark,
        0.28,
        1.0,
        0.07,
        wx + shutterSide * 0.67,
        1.95,
        2.27,
      );
    }
  }

  // Крыльцо: площадка, ступень, столбики и навес.
  box(structure, PALETTE.stone, 2.3, 0.34, 1.0, 0, 0.17, 2.7);
  box(structure, PALETTE.stone, 2.6, 0.17, 0.45, 0, 0.085, 3.25);
  for (const side of [-1, 1]) {
    box(structure, PALETTE.woodDark, 0.13, 2.2, 0.13, side * 1.02, 1.45, 3.05);
  }
  box(structure, roof, 2.7, 0.12, 1.3, 0, 2.6, 2.72, 0.16, 0, 0);
}

export function createDistrictHouses(): { group: Object3D; colliders: Collider[] } {
  const group = new Group();
  group.name = 'district-houses';
  const structureParts: BufferGeometry[] = [];
  const windowParts: BufferGeometry[] = [];
  const colliders: Collider[] = [];

  for (const district of DISTRICTS) {
    for (const house of DISTRICT_DEFS[district].houses) {
      const localStructure: BufferGeometry[] = [];
      const localWindows: BufferGeometry[] = [];
      buildHouseParts(house.variant, localStructure, localWindows);
      const matrix = new Matrix4().compose(
        new Vector3(house.x, terrainHeightAt(house.x, house.z), house.z),
        new Quaternion().setFromEuler(new Euler(0, house.yaw, 0)),
        new Vector3(1, 1, 1),
      );
      for (const part of localStructure) {
        part.applyMatrix4(matrix);
        structureParts.push(part);
      }
      for (const part of localWindows) {
        part.applyMatrix4(matrix);
        windowParts.push(part);
      }
      colliders.push(orientedBoxCollider(house.x, house.z, 5.8, 4.6, house.yaw));
    }
  }

  if (structureParts.length > 0) {
    const structure = new Mesh(
      mergeColored(structureParts),
      new MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() }),
    );
    structure.name = 'district-houses-structure';
    structure.castShadow = true;
    structure.receiveShadow = true;
    group.add(structure);
  }
  if (windowParts.length > 0) {
    const windows = new Mesh(
      mergeColored(windowParts),
      new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    );
    windows.name = 'district-houses-windows';
    group.add(windows);
  }

  return { group, colliders };
}
