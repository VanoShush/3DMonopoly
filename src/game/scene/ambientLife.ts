import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
  type MeshToonMaterial,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLOT_DEFS, plotLocalToWorld } from '../../data/plots';
import {
  BENCHES,
  BUILDINGS,
  FLOWER_BEDS,
  SQUARE_RESIDENT_ROUTE,
  buildingChimneyWorld,
  type BuildingId,
} from '../../data/villageLayout';
import type { BusinessType, PlotState } from '../../data/types';
import { LAKE, WATER_LEVEL } from '../../data/world';
import { terrainHeightAt } from '../world/heightfield';
import { rngFactory } from '../world/placement';
import { toonMaterial } from './materials';
import { PALETTE } from './palette';

export interface AmbientLifeStats {
  residents: number;
  animals: number;
  birds: number;
  butterflies: number;
  fireflies: number;
  leaves: number;
  smoke: number;
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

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
  if (!merged) return new BufferGeometry();
  merged.computeBoundingSphere();
  return merged;
}

function makeSmokeTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    const gradient = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
    gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
    gradient.addColorStop(0.5, 'rgba(245,248,250,0.55)');
    gradient.addColorStop(1, 'rgba(240,244,248,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  const texture = new CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

interface SmokeSpec {
  x: number;
  y: number;
  z: number;
  puffs: number;
  interval: number;
  driftX: number;
  driftZ: number;
  phase: number;
}

interface SmokeEntry {
  spec: SmokeSpec;
  sprites: Sprite[];
  materials: SpriteMaterial[];
}

const MAX_BUSINESS_PIPES = 4;
const CHIMNEY_BUSINESS: Partial<Record<BusinessType, { x: number; y: number; z: number }>> = {
  cafe: { x: 2.35, y: 6.25, z: -0.9 },
  shop: { x: 2.7, y: 6.7, z: -1.1 },
  bakery: { x: 2.35, y: 5.95, z: -0.9 },
};

function baseSmokeSpecs(): SmokeSpec[] {
  // Дым поднимается ровно из труб на крышах (координаты — из villageLayout).
  const at = (
    id: BuildingId,
    params: Pick<SmokeSpec, 'puffs' | 'interval' | 'driftX' | 'driftZ' | 'phase'>,
  ): SmokeSpec => {
    const building = BUILDINGS[id];
    const point = buildingChimneyWorld(building);
    return {
      x: point.x,
      y: terrainHeightAt(building.x, building.z) + building.chimney.y,
      z: point.z,
      ...params,
    };
  };
  return [
    at('town-hall', { puffs: 4, interval: 1.1, driftX: 0.9, driftZ: -0.35, phase: 0.1 }),
    at('workshop', { puffs: 4, interval: 0.95, driftX: 1.0, driftZ: -0.35, phase: 0.35 }),
    at('npc-cafe', { puffs: 3, interval: 1.25, driftX: 0.7, driftZ: -0.5, phase: 0.6 }),
    at('npc-hotel', { puffs: 4, interval: 1.35, driftX: 0.85, driftZ: -0.4, phase: 0.85 }),
    at('clinic', { puffs: 3, interval: 1.15, driftX: 0.65, driftZ: -0.3, phase: 0.2 }),
  ];
}

interface RoutePoint {
  x: number;
  z: number;
}

const BENCH = Object.fromEntries(BENCHES.map((bench) => [bench.id, bench])) as Record<
  string,
  (typeof BENCHES)[number]
>;

function benchSeatY(id: string): number {
  const bench = BENCH[id];
  return terrainHeightAt(bench.x, bench.z) + 0.62;
}

// Маршрут обходит колодец, навесы, скамейки, доску объявлений и клумбы.
const SQUARE_ROUTE: RoutePoint[] = SQUARE_RESIDENT_ROUTE;

const WEST_ROUTE: RoutePoint[] = [
  { x: -24, z: -44 },
  { x: -23, z: -33 },
  { x: -21.5, z: -22 },
  { x: -19.5, z: -9 },
  { x: -18, z: 4 },
  { x: -20, z: 12 },
  { x: -23, z: 6 },
  { x: -25, z: -5 },
  { x: -25.5, z: -20 },
  { x: -24.5, z: -34 },
];

interface ResidentDef {
  build: 'slim' | 'stout' | 'tall';
  shirt: number;
  pants: number;
  hair: number;
  skin: number;
  hat: 'straw' | 'kerchief' | 'cap' | 'none';
  hatColor: number;
  skirt: boolean;
  apron: number | null;
  route: 'square' | 'west';
  start: number;
  speed: number;
  seed: number;
  sitIndex?: number;
  sitX?: number;
  sitZ?: number;
  sitYaw?: number;
  talkIndex?: number;
  talkOffsetX?: number;
  talkYaw?: number;
}

const RESIDENT_DEFS: ResidentDef[] = [
  {
    build: 'stout', shirt: PALETTE.coral, pants: 0x5e4a3c, hair: 0x9a9a9a,
    skin: 0xf0bd92, hat: 'kerchief', hatColor: PALETTE.teal, skirt: true,
    apron: PALETTE.wallWhite, route: 'square', start: 0, speed: 1.05, seed: 1,
    sitIndex: 0,
    sitX: BENCH['south-west'].x,
    sitZ: BENCH['south-west'].z,
    sitYaw: BENCH['south-west'].rotation,
  },
  {
    build: 'slim', shirt: 0x7d9a5b, pants: 0x3b4250, hair: 0x4b3626,
    skin: 0xe9b58c, hat: 'straw', hatColor: 0xe8c987, skirt: false,
    apron: null, route: 'square', start: 2, speed: 1.3, seed: 2,
    talkIndex: 8, talkOffsetX: -0.55, talkYaw: Math.PI / 2,
  },
  {
    build: 'stout', shirt: PALETTE.mustard, pants: 0x6e452c, hair: 0x6b4028,
    skin: 0xf0bd92, hat: 'kerchief', hatColor: PALETTE.roof, skirt: true,
    apron: PALETTE.wallWhite, route: 'square', start: 4, speed: 1.0, seed: 3,
  },
  {
    build: 'tall', shirt: 0x5f8469, pants: 0x454b58, hair: 0x3a2a20,
    skin: 0xe9b58c, hat: 'cap', hatColor: 0x3d6668, skirt: false,
    apron: null, route: 'square', start: 6, speed: 1.25, seed: 4,
    sitIndex: 5,
    sitX: BENCH['north-west'].x,
    sitZ: BENCH['north-west'].z + 0.1,
    sitYaw: BENCH['north-west'].rotation,
  },
  {
    build: 'slim', shirt: 0x9b7fe0, pants: 0x4f3f6e, hair: 0x8a5a3a,
    skin: 0xf0bd92, hat: 'kerchief', hatColor: PALETTE.mustard, skirt: true,
    apron: null, route: 'square', start: 8, speed: 1.15, seed: 5,
    talkIndex: 8, talkOffsetX: 0.55, talkYaw: -Math.PI / 2,
  },
  {
    build: 'tall', shirt: PALETTE.teal, pants: 0x3b4250, hair: 0x3a2a20,
    skin: 0xe9b58c, hat: 'cap', hatColor: PALETTE.woodDark, skirt: false,
    apron: null, route: 'square', start: 1, speed: 1.45, seed: 6,
  },
  {
    build: 'stout', shirt: 0x8a6a4a, pants: 0x3b4250, hair: 0x5a4636,
    skin: 0xe9b58c, hat: 'cap', hatColor: 0x4c6b43, skirt: false,
    apron: null, route: 'west', start: 0, speed: 1.1, seed: 7,
  },
  {
    build: 'slim', shirt: PALETTE.coral, pants: 0x2f6f78, hair: 0x6b4028,
    skin: 0xf0bd92, hat: 'kerchief', hatColor: PALETTE.wallWhite, skirt: true,
    apron: 0x9fd6c8, route: 'west', start: 4, speed: 1.3, seed: 8,
  },
];

interface Resident {
  def: ResidentDef;
  root: Group;
  pose: Group;
  body: Mesh;
  legLeft: Mesh;
  legRight: Mesh;
  armLeft: Mesh;
  armRight: Mesh;
  route: RoutePoint[];
  target: number;
  x: number;
  z: number;
  yaw: number;
  state: 'walk' | 'pause' | 'sit' | 'talk';
  timer: number;
  phase: number;
  loops: number;
  pauseYaw: number;
}

interface ShadowActor {
  root: Object3D;
  meshes: Mesh[];
}

interface Bird {
  angle: number;
  radius: number;
  height: number;
  speed: number;
  phase: number;
  flap: number;
  size: number;
}

interface BirdFlock {
  mesh: Mesh;
  material: MeshBasicMaterial;
  positions: Float32Array;
  birds: Bird[];
  centerX: number;
  centerZ: number;
  capacity: number;
}

const BUTTERFLY_SPOTS: Array<[number, number]> = [
  ...FLOWER_BEDS.map((bed) => [bed.x, bed.z] as [number, number]),
  [-30, 20], [28, 42], [-55, 62], [52, 72], [-15, -24], [8, 64], [-70, -12],
];
const BUTTERFLY_COLORS = [0xef7d6a, 0xf2b544, 0x8fd3c7, 0xfff4dc, 0xb58be8, 0xff9e4f];

interface ButterflySeed {
  cx: number;
  cz: number;
  radius: number;
  speed: number;
  phase: number;
  height: number;
  scale: number;
}

const FIREFLY_SPOTS: Array<[number, number]> = [
  [-20, 10], [30, 30], [-50, 58], [-72, 84], [-25, 78], [15, 68],
  [60, 60], [-35, -20], [84, 30], [-90, 40], [40, -100], [-88, -30],
  [4, 38], [-60, 25], [70, -16], [-110, 62],
];

interface FireflySeed {
  cx: number;
  cz: number;
  radius: number;
  speed: number;
  phase: number;
  height: number;
  warm: number;
}

const GROVES: Array<[number, number]> = [
  [-96, -108], [98, -104], [-46, 62], [62, 64],
  [-26, -112], [92, 82], [-72, -80], [40, 92],
];

interface LeafSeed {
  cx: number;
  cz: number;
  phase: number;
  life: number;
  drift: number;
  spin: number;
  scale: number;
}

interface GroundBird {
  root: Group;
  x: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  state: 'peck' | 'walk';
  timer: number;
  phase: number;
  speed: number;
  rooster: boolean;
  walkTime: number;
}

interface PetSpot {
  x: number;
  z: number;
  y: number;
  yaw: number;
}

interface Pet {
  kind: 'cat' | 'dog';
  root: Group;
  body: Mesh;
  tail: Group;
  spots: PetSpot[];
  spotIndex: number;
  state: 'rest' | 'walk';
  timer: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  speed: number;
  wagSpeed: number;
  restMin: number;
  restMax: number;
  phase: number;
}

interface DuckState {
  root: Group;
  orbit: number;
  speed: number;
  phase: number;
  zRatio: number;
}

interface Grazer {
  root: Group;
  tail: Group;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
  grazeAmp: number;
  tailSpeed: number;
}

const DUCK_ANCHOR = { x: -66, z: 86 };
const CHICKEN_YARD = { x: -25, z: 66 };

function makeResidentBody(def: ResidentDef): BufferGeometry {
  const width = def.build === 'stout' ? 1.14 : def.build === 'slim' ? 0.9 : 1;
  const parts: BufferGeometry[] = [];
  const add = (
    geometry: BufferGeometry,
    color: number,
    x = 0, y = 0, z = 0,
    sx = 1, sy = 1, sz = 1,
    rx = 0, ry = 0, rz = 0,
  ): void => {
    parts.push(coloredPart(geometry, color, x, y, z, sx, sy, sz, rx, ry, rz));
  };
  add(new RoundedBoxGeometry(0.6 * width, 0.68, 0.34, 2, 0.12), def.shirt, 0, 1.2, 0);
  if (def.skirt) {
    add(new CylinderGeometry(0.27 * width, 0.42 * width, 0.42, 8), def.pants, 0, 0.72, 0);
  }
  if (def.apron !== null) {
    add(new BoxGeometry(0.42 * width, 0.52, 0.06), def.apron, 0, 1.08, 0.19);
  }
  add(new CylinderGeometry(0.085, 0.1, 0.14, 8), def.skin, 0, 1.58, 0);
  add(new SphereGeometry(0.26, 12, 9), def.skin, 0, 1.84, 0);
  add(
    new SphereGeometry(0.275, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.52),
    def.hair,
    0, 1.86, -0.01,
  );
  for (const side of [-1, 1]) {
    add(new SphereGeometry(0.028, 6, 4), 0x2b2420, side * 0.085, 1.86, 0.235);
  }
  if (def.hat === 'straw') {
    add(new CylinderGeometry(0.42, 0.44, 0.05, 10), def.hatColor, 0, 2.08, 0);
    add(new CylinderGeometry(0.21, 0.24, 0.22, 10), def.hatColor, 0, 2.2, 0);
    add(new CylinderGeometry(0.245, 0.245, 0.05, 10), def.shirt, 0, 2.1, 0);
  } else if (def.hat === 'kerchief') {
    add(
      new SphereGeometry(0.29, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.58),
      def.hatColor,
      0, 1.88, -0.01,
    );
    add(
      new CylinderGeometry(0.09, 0.04, 0.28, 6),
      def.hatColor,
      0, 1.7, -0.27,
      1, 1, 1,
      0.45, 0, 0,
    );
  } else if (def.hat === 'cap') {
    add(new CylinderGeometry(0.265, 0.28, 0.14, 10), def.hatColor, 0, 2.04, 0);
    add(new BoxGeometry(0.34, 0.045, 0.26), def.hatColor, 0, 2.0, 0.24);
  }
  return mergeColored(parts);
}

function makeResidentLeg(def: ResidentDef): BufferGeometry {
  return mergeColored([
    coloredPart(new RoundedBoxGeometry(0.18, 0.6, 0.2, 2, 0.06), def.pants, 0, -0.3, 0),
    coloredPart(new RoundedBoxGeometry(0.2, 0.12, 0.3, 2, 0.04), 0x4c3a2b, 0, -0.63, 0.06),
  ]);
}

function makeResidentArm(def: ResidentDef): BufferGeometry {
  return mergeColored([
    coloredPart(new RoundedBoxGeometry(0.14, 0.46, 0.15, 2, 0.05), def.shirt, 0, -0.23, 0),
    coloredPart(new SphereGeometry(0.085, 8, 6), def.skin, 0, -0.5, 0),
  ]);
}

function makeChickenGeometry(rooster: boolean): BufferGeometry {
  const bodyColor = rooster ? 0xb85f3f : 0xfff4dc;
  const wingColor = rooster ? 0x8f452d : 0xe7d7bc;
  const tailColor = rooster ? 0x2f4a3f : 0xd9c8aa;
  const parts: BufferGeometry[] = [];
  parts.push(coloredPart(new SphereGeometry(0.26, 8, 6), bodyColor, 0, 0.34, 0, 1, 0.9, 1.15));
  parts.push(coloredPart(new SphereGeometry(0.17, 7, 5), wingColor, -0.2, 0.35, 0, 0.55, 0.8, 1));
  parts.push(coloredPart(new SphereGeometry(0.17, 7, 5), wingColor, 0.2, 0.35, 0, 0.55, 0.8, 1));
  parts.push(
    coloredPart(new RoundedBoxGeometry(0.18, 0.24, 0.18, 2, 0.05), tailColor, 0, 0.48, -0.26, 1, 1, 1, -0.4, 0, 0),
  );
  parts.push(coloredPart(new SphereGeometry(0.14, 8, 6), bodyColor, 0, 0.57, 0.2));
  parts.push(coloredPart(new BoxGeometry(0.07, 0.055, 0.13), PALETTE.mustard, 0, 0.56, 0.35));
  for (const dx of [-0.045, 0, 0.045]) {
    parts.push(coloredPart(new SphereGeometry(0.04, 5, 4), 0xc9423a, dx, 0.7, 0.18));
  }
  if (rooster) {
    parts.push(
      coloredPart(new RoundedBoxGeometry(0.08, 0.32, 0.2, 2, 0.04), tailColor, 0, 0.62, -0.33, 1, 1, 1, -0.55, 0, 0),
    );
  }
  for (const side of [-1, 1]) {
    parts.push(coloredPart(new BoxGeometry(0.045, 0.2, 0.045), PALETTE.mustard, side * 0.09, 0.1, 0.02));
  }
  return mergeColored(parts);
}

function makeCatGeometry(): BufferGeometry {
  const fur = 0xd98b4f;
  return mergeColored([
    coloredPart(new SphereGeometry(0.25, 9, 7), fur, 0, 0.32, -0.02, 1, 1.25, 0.92),
    coloredPart(new SphereGeometry(0.14, 8, 6), PALETTE.wallWhite, 0, 0.34, 0.17, 1, 1.1, 0.55),
    coloredPart(new SphereGeometry(0.16, 9, 7), fur, 0, 0.69, 0.14),
    coloredPart(new SphereGeometry(0.08, 7, 5), PALETTE.wallWhite, 0, 0.65, 0.27, 1, 0.75, 0.7),
    coloredPart(new BoxGeometry(0.09, 0.12, 0.05), fur, -0.1, 0.84, 0.12, 1, 1, 1, 0, 0, 0.32),
    coloredPart(new BoxGeometry(0.09, 0.12, 0.05), fur, 0.1, 0.84, 0.12, 1, 1, 1, 0, 0, -0.32),
    coloredPart(new SphereGeometry(0.07, 6, 5), PALETTE.wallWhite, -0.11, 0.08, 0.22),
    coloredPart(new SphereGeometry(0.07, 6, 5), PALETTE.wallWhite, 0.11, 0.08, 0.22),
    coloredPart(new SphereGeometry(0.2, 8, 6), fur, 0, 0.21, -0.12, 1.05, 0.85, 1),
  ]);
}

function makeDogGeometry(): BufferGeometry {
  const fur = 0x8a5a3a;
  return mergeColored([
    coloredPart(new RoundedBoxGeometry(0.42, 0.34, 0.85, 2, 0.14), fur, 0, 0.27, 0),
    coloredPart(new RoundedBoxGeometry(0.3, 0.18, 0.62, 2, 0.08), 0xcaa777, 0, 0.14, 0.05),
    coloredPart(new SphereGeometry(0.21, 9, 7), fur, 0, 0.41, 0.46),
    coloredPart(new BoxGeometry(0.11, 0.17, 0.08), 0x5a3a26, -0.17, 0.42, 0.4, 1, 1, 1, 0, 0, 0.35),
    coloredPart(new BoxGeometry(0.11, 0.17, 0.08), 0x5a3a26, 0.17, 0.42, 0.4, 1, 1, 1, 0, 0, -0.35),
    coloredPart(new RoundedBoxGeometry(0.2, 0.14, 0.24, 2, 0.05), 0x5a3a26, 0, 0.34, 0.64),
    coloredPart(new RoundedBoxGeometry(0.13, 0.13, 0.34, 2, 0.05), fur, -0.14, 0.1, 0.42),
    coloredPart(new RoundedBoxGeometry(0.13, 0.13, 0.34, 2, 0.05), fur, 0.14, 0.1, 0.42),
    coloredPart(new SphereGeometry(0.19, 7, 5), fur, -0.17, 0.2, -0.25),
    coloredPart(new SphereGeometry(0.19, 7, 5), fur, 0.17, 0.2, -0.25),
  ]);
}

function makeTail(
  material: MeshToonMaterial,
  color: number,
  length: number,
  thickness: number,
): Group {
  const root = new Group();
  const geometry = mergeColored([
    coloredPart(new CylinderGeometry(thickness, thickness * 0.45, length, 6), color, 0, -length / 2, 0),
  ]);
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);
  return root;
}

function makeDuckGeometry(mallard: boolean): BufferGeometry {
  const body = mallard ? 0xb9a28a : 0xfff4dc;
  const head = mallard ? 0x2f6f5a : body;
  return mergeColored([
    coloredPart(new SphereGeometry(0.25, 8, 6), body, 0, 0.16, 0, 0.9, 0.72, 1.4),
    coloredPart(new SphereGeometry(0.12, 7, 5), 0xd9c8aa, -0.16, 0.17, 0, 0.5, 0.75, 1.2),
    coloredPart(new SphereGeometry(0.12, 7, 5), 0xd9c8aa, 0.16, 0.17, 0, 0.5, 0.75, 1.2),
    coloredPart(new CylinderGeometry(0.07, 0.085, 0.2, 6), head, 0, 0.34, 0.2, 1, 1, 1, -0.25, 0, 0),
    coloredPart(new SphereGeometry(0.105, 8, 6), head, 0, 0.45, 0.25),
    coloredPart(new BoxGeometry(0.08, 0.04, 0.12), PALETTE.mustard, 0, 0.44, 0.37),
  ]);
}

function makeHorseGeometry(): BufferGeometry {
  const coat = 0x8a5a3a;
  const mane = 0x3a2a20;
  const parts: BufferGeometry[] = [];
  parts.push(coloredPart(new RoundedBoxGeometry(0.7, 0.8, 1.7, 2, 0.2), coat, 0, 1.25, 0));
  parts.push(
    coloredPart(new RoundedBoxGeometry(0.38, 0.85, 0.42, 2, 0.12), coat, 0, 1.78, 0.72, 1, 1, 1, -0.45, 0, 0),
  );
  parts.push(coloredPart(new RoundedBoxGeometry(0.34, 0.36, 0.72, 2, 0.12), coat, 0, 2.12, 1.08));
  parts.push(coloredPart(new RoundedBoxGeometry(0.26, 0.26, 0.3, 2, 0.08), 0x5d3d28, 0, 2.05, 1.44));
  parts.push(coloredPart(new BoxGeometry(0.09, 0.22, 0.08), coat, -0.12, 2.36, 1.0));
  parts.push(coloredPart(new BoxGeometry(0.09, 0.22, 0.08), coat, 0.12, 2.36, 1.0));
  parts.push(coloredPart(new RoundedBoxGeometry(0.1, 0.5, 0.22, 2, 0.04), mane, 0, 1.95, 0.6));
  parts.push(coloredPart(new RoundedBoxGeometry(0.12, 0.26, 0.3, 2, 0.04), mane, 0, 2.36, 0.95));
  for (const side of [-1, 1]) {
    for (const z of [-0.55, 0.55]) {
      parts.push(coloredPart(new RoundedBoxGeometry(0.17, 1.0, 0.19, 2, 0.05), coat, side * 0.25, 0.5, z));
      parts.push(coloredPart(new RoundedBoxGeometry(0.2, 0.12, 0.24, 2, 0.04), 0x3a2a20, side * 0.25, 0.06, z));
    }
  }
  return mergeColored(parts);
}

function makeCowGeometry(): BufferGeometry {
  const hide = 0xfff4dc;
  const dark = 0x4a3f36;
  const parts: BufferGeometry[] = [];
  parts.push(coloredPart(new RoundedBoxGeometry(1.0, 0.95, 1.9, 2, 0.24), hide, 0, 1.15, 0));
  parts.push(coloredPart(new SphereGeometry(0.3, 7, 5), dark, -0.38, 1.4, 0.3, 0.35, 0.85, 1.1));
  parts.push(coloredPart(new SphereGeometry(0.26, 7, 5), dark, 0.32, 1.0, -0.5, 0.35, 0.8, 1.2));
  parts.push(coloredPart(new SphereGeometry(0.22, 7, 5), dark, 0.2, 1.55, 0.1, 0.35, 0.6, 0.9));
  parts.push(coloredPart(new RoundedBoxGeometry(0.55, 0.55, 0.65, 2, 0.16), hide, 0, 1.3, 1.15));
  parts.push(coloredPart(new RoundedBoxGeometry(0.38, 0.26, 0.2, 2, 0.08), 0xe5a9a0, 0, 1.12, 1.46));
  for (const side of [-1, 1]) {
    parts.push(coloredPart(new BoxGeometry(0.08, 0.2, 0.08), 0xd9c8aa, side * 0.2, 1.62, 1.08, 1, 1, 1, 0, 0, side * 0.5));
    parts.push(coloredPart(new BoxGeometry(0.2, 0.08, 0.1), dark, side * 0.38, 1.38, 1.05));
    for (const z of [-0.6, 0.6]) {
      parts.push(coloredPart(new BoxGeometry(0.22, 0.62, 0.24), hide, side * 0.34, 0.34, z));
      parts.push(coloredPart(new BoxGeometry(0.24, 0.1, 0.26), dark, side * 0.34, 0.05, z));
    }
  }
  parts.push(coloredPart(new SphereGeometry(0.16, 7, 5), 0xe5a9a0, 0, 0.68, -0.1));
  return mergeColored(parts);
}

export class AmbientLife {
  readonly group = new Group();
  private readonly smokeGroup = new Group();
  private readonly smokeTexture: CanvasTexture;
  private readonly basePipes: SmokeSpec[];
  private businessPipes: SmokeSpec[] = [];
  private smokeEntries: SmokeEntry[] = [];
  private readonly creatureMaterial: MeshToonMaterial;
  private readonly residents: Resident[] = [];
  private readonly shadowActors: ShadowActor[] = [];
  private readonly chickens: GroundBird[] = [];
  private readonly pets: Pet[] = [];
  private readonly ducks: DuckState[] = [];
  private readonly grazers: Grazer[] = [];
  private readonly flocks: BirdFlock[] = [];
  private birdActive: [number, number] = [6, 5];
  private readonly butterflySeeds: ButterflySeed[] = [];
  private butterflies!: InstancedMesh;
  private activeButterflies = 12;
  private readonly fireflySeeds: FireflySeed[] = [];
  private fireflies!: Points;
  private activeFireflies = 24;
  private leaves!: InstancedMesh;
  private readonly leafSeeds: LeafSeed[] = [];
  private activeLeaves = 10;
  private readonly dummy = new Object3D();
  private readonly tempColor = new Color();
  private ratio = 1;
  private viewerX = 0;
  private viewerZ = 0;
  private animalCount = 0;

  constructor() {
    this.group.name = 'ambient-life';
    this.group.add(this.smokeGroup);
    this.smokeTexture = makeSmokeTexture();
    this.basePipes = baseSmokeSpecs();
    this.creatureMaterial = toonMaterial(0xffffff);
    this.creatureMaterial.vertexColors = true;
    this.rebuildSmokeSprites();
    this.buildResidents();
    this.buildBirds();
    this.buildButterflies();
    this.buildFireflies();
    this.buildLeaves();
    this.buildChickens();
    this.buildPets();
    this.buildDucks();
    this.buildGrazers();
    this.setRatio(1);
  }

  setViewer(x: number, z: number): void {
    this.viewerX = x;
    this.viewerZ = z;
    for (const actor of this.shadowActors) {
      const far = Math.hypot(actor.root.position.x - x, actor.root.position.z - z) > 45;
      for (const mesh of actor.meshes) mesh.castShadow = !far;
    }
  }

  setRatio(ratio: number): void {
    this.ratio = Math.max(0, ratio);
    const low = this.ratio < 0.75;
    const high = this.ratio > 1.15;
    this.birdActive = low ? [4, 0] : high ? [7, 6] : [6, 5];
    this.activeButterflies = low ? 5 : high ? 16 : 12;
    this.activeFireflies = low ? 12 : high ? 36 : 24;
    this.activeLeaves = low ? 4 : high ? 12 : 10;
    this.butterflies.count = this.activeButterflies;
    this.leaves.count = this.activeLeaves;
    this.fireflies.geometry.setDrawRange(0, this.activeFireflies);
  }

  syncBusinesses(plots: Record<string, PlotState>): void {
    this.businessPipes = [];
    for (const plot of PLOT_DEFS) {
      const business = plots[plot.id]?.business;
      if (!business || business.constructionEndsCycle !== null) continue;
      const def = CHIMNEY_BUSINESS[business.type];
      if (!def) continue;
      const point = plotLocalToWorld(plot, def.x, def.z);
      const index = this.businessPipes.length;
      this.businessPipes.push({
        x: point.x,
        y: terrainHeightAt(plot.x, plot.z) + 0.02 + def.y,
        z: point.z,
        puffs: 3 + (index % 2),
        interval: 0.95 + (index % 3) * 0.15,
        driftX: 0.8,
        driftZ: -0.35,
        phase: (index * 0.27 + 0.15) % 1,
      });
      if (this.businessPipes.length >= MAX_BUSINESS_PIPES) break;
    }
    this.rebuildSmokeSprites();
  }

  update(dt: number, time: number, night: number): void {
    this.updateSmoke(time, night);
    this.updateFlocks(dt, time, night);
    this.updateButterflies(time, night);
    this.updateFireflies(time, night);
    this.updateLeaves(time, night);
    this.updateResidents(dt, time);
    this.updateChickens(dt, time);
    for (const pet of this.pets) this.updatePet(pet, dt, time);
    this.updateDucks(time);
    this.updateGrazers(time);
  }

  /** Опорные точки для контактных теней: жители, птицы, питомцы и пастбищные животные. */
  getContactAnchors(): Array<{ object: Object3D; radius: number }> {
    const anchors: Array<{ object: Object3D; radius: number }> = [];
    for (const resident of this.residents) {
      anchors.push({ object: resident.root, radius: 0.5 });
    }
    for (const bird of this.chickens) {
      anchors.push({ object: bird.root, radius: bird.rooster ? 0.24 : 0.2 });
    }
    for (const pet of this.pets) {
      anchors.push({ object: pet.root, radius: pet.kind === 'dog' ? 0.36 : 0.28 });
    }
    for (const grazer of this.grazers) {
      anchors.push({ object: grazer.root, radius: 1.05 });
    }
    return anchors;
  }

  getStats(): AmbientLifeStats {
    return {
      residents: this.residents.length,
      animals: this.animalCount,
      birds: this.flocks.reduce(
        (sum, _flock, index) => sum + Math.min(_flock.capacity, this.birdActive[index] ?? 0),
        0,
      ),
      butterflies: this.activeButterflies,
      fireflies: this.activeFireflies,
      leaves: this.activeLeaves,
      smoke: this.smokeEntries.length,
    };
  }

  dispose(): void {
    for (const entry of this.smokeEntries) {
      for (const material of entry.materials) material.dispose();
    }
    this.smokeEntries = [];
    this.group.traverse((object) => {
      const mesh = object as Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = mesh.material as unknown;
      if (!material) return;
      const list = Array.isArray(material) ? material : [material];
      for (const item of list) {
        if (item === this.creatureMaterial) continue;
        if (item && typeof (item as { dispose?: () => void }).dispose === 'function') {
          (item as { dispose: () => void }).dispose();
        }
      }
    });
    this.creatureMaterial.dispose();
    this.smokeTexture.dispose();
    this.group.clear();
  }

  private rebuildSmokeSprites(): void {
    for (const entry of this.smokeEntries) {
      for (const sprite of entry.sprites) this.smokeGroup.remove(sprite);
      for (const material of entry.materials) material.dispose();
    }
    this.smokeEntries = [];
    for (const spec of [...this.basePipes, ...this.businessPipes]) {
      const sprites: Sprite[] = [];
      const materials: SpriteMaterial[] = [];
      for (let i = 0; i < spec.puffs; i += 1) {
        const material = new SpriteMaterial({
          map: this.smokeTexture,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const sprite = new Sprite(material);
        sprite.visible = false;
        this.smokeGroup.add(sprite);
        sprites.push(sprite);
        materials.push(material);
      }
      this.smokeEntries.push({ spec, sprites, materials });
    }
  }

  private updateSmoke(time: number, night: number): void {
    const low = this.ratio < 0.75;
    for (const entry of this.smokeEntries) {
      const { spec, sprites, materials } = entry;
      const puffs = low ? Math.max(2, spec.puffs - 1) : spec.puffs;
      for (let i = 0; i < sprites.length; i += 1) {
        const sprite = sprites[i];
        if (i >= puffs) {
          sprite.visible = false;
          continue;
        }
        const progress =
          ((time / (spec.interval * puffs) + i / puffs + spec.phase) % 1 + 1) % 1;
        sprite.visible = true;
        sprite.position.set(
          spec.x + progress * spec.driftX + Math.sin(time * 0.8 + i * 1.9 + spec.phase * 6) * 0.16,
          spec.y + progress * 2.9,
          spec.z + progress * spec.driftZ + Math.cos(time * 0.6 + i) * 0.1,
        );
        const scale = 0.55 + progress * 1.65;
        sprite.scale.set(scale, scale, 1);
        const material = materials[i];
        material.opacity = 0.34 * Math.sin(Math.min(1, progress) * Math.PI);
        material.rotation = spec.phase * 2.4 + progress * 1.1 + i * 0.7;
        material.color.setHex(night > 0.5 ? 0xc5d0dc : 0xffffff);
      }
    }
  }

  private createResident(def: ResidentDef): Resident {
    const root = new Group();
    const pose = new Group();
    root.add(pose);
    const body = new Mesh(makeResidentBody(def), this.creatureMaterial);
    const legGeometry = makeResidentLeg(def);
    const armGeometry = makeResidentArm(def);
    const legLeft = new Mesh(legGeometry, this.creatureMaterial);
    const legRight = new Mesh(legGeometry, this.creatureMaterial);
    const armLeft = new Mesh(armGeometry, this.creatureMaterial);
    const armRight = new Mesh(armGeometry, this.creatureMaterial);
    const width = def.build === 'stout' ? 1.14 : def.build === 'slim' ? 0.9 : 1;
    legLeft.position.set(-0.14 * width, 0.76, 0);
    legRight.position.set(0.14 * width, 0.76, 0);
    armLeft.position.set(-(0.3 * width + 0.06), 1.45, 0);
    armRight.position.set(0.3 * width + 0.06, 1.45, 0);
    const meshes = [body, legLeft, legRight, armLeft, armRight];
    for (const mesh of meshes) {
      // Тень отбрасывает только корпус: конечности маленькие и почти не видны в тени.
      mesh.castShadow = mesh === body;
      mesh.receiveShadow = true;
      pose.add(mesh);
    }
    pose.scale.setScalar(def.build === 'tall' ? 1.06 : def.build === 'stout' ? 0.98 : 0.95);
    const route = def.route === 'square' ? SQUARE_ROUTE : WEST_ROUTE;
    const start = route[def.start % route.length];
    root.position.set(start.x, terrainHeightAt(start.x, start.z), start.z);
    this.group.add(root);
    this.shadowActors.push({ root, meshes: [body] });
    return {
      def,
      root,
      pose,
      body,
      legLeft,
      legRight,
      armLeft,
      armRight,
      route,
      target: def.start % route.length,
      x: start.x,
      z: start.z,
      yaw: 0,
      state: 'walk',
      timer: 0,
      phase: def.seed * 1.7,
      loops: 0,
      pauseYaw: 0,
    };
  }

  private buildResidents(): void {
    for (const def of RESIDENT_DEFS) {
      this.residents.push(this.createResident(def));
    }
  }

  private updateResidents(dt: number, time: number): void {
    for (const r of this.residents) {
      const def = r.def;
      const pose = r.pose;
      if (r.state === 'walk') {
        const target = r.route[r.target];
        const dx = target.x - r.x;
        const dz = target.z - r.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.12) {
          r.x = target.x;
          r.z = target.z;
          if (def.sitIndex === r.target) {
            const shouldSit = (r.loops + def.seed) % 3 === 0;
            if (shouldSit && def.sitX !== undefined && def.sitZ !== undefined) {
              r.state = 'sit';
              r.timer = 3.6;
              r.x = def.sitX;
              r.z = def.sitZ;
              r.yaw = def.sitYaw ?? r.yaw;
            } else {
              r.state = 'pause';
              r.timer = 1.5 + ((def.seed * 7 + r.loops * 3 + r.target) % 25) / 10;
              r.pauseYaw = r.yaw;
            }
          } else if (def.talkIndex === r.target) {
            r.state = 'talk';
            r.timer = 4;
            r.x = target.x + (def.talkOffsetX ?? 0);
            r.z = target.z;
            r.yaw = def.talkYaw ?? r.yaw;
          } else {
            r.state = 'pause';
            r.timer = 1.5 + ((def.seed * 7 + r.loops * 3 + r.target) % 25) / 10;
            r.pauseYaw = r.yaw;
          }
          if (r.target === 0) r.loops += 1;
        } else {
          const step = Math.min(dist, def.speed * dt);
          r.x += (dx / dist) * step;
          r.z += (dz / dist) * step;
          r.yaw = Math.atan2(dx, dz);
          r.phase += dt * def.speed * 5.4;
          const swing = Math.sin(r.phase);
          r.legLeft.rotation.x = swing * 0.55;
          r.legRight.rotation.x = -swing * 0.55;
          r.armLeft.rotation.x = -swing * 0.42;
          r.armRight.rotation.x = swing * 0.42;
          pose.position.y = Math.abs(Math.sin(r.phase)) * 0.05;
          pose.rotation.x = 0.03;
          r.root.rotation.y = r.yaw;
        }
      } else if (r.state === 'pause') {
        r.timer -= dt;
        pose.position.y = MathUtils.damp(pose.position.y, 0, 8, dt);
        r.legLeft.rotation.x = MathUtils.damp(r.legLeft.rotation.x, 0, 8, dt);
        r.legRight.rotation.x = MathUtils.damp(r.legRight.rotation.x, 0, 8, dt);
        r.armLeft.rotation.x = MathUtils.damp(r.armLeft.rotation.x, 0.02, 6, dt);
        r.armRight.rotation.x = MathUtils.damp(r.armRight.rotation.x, -0.02, 6, dt);
        pose.rotation.x = MathUtils.damp(pose.rotation.x, 0, 6, dt);
        r.root.rotation.y = r.pauseYaw + Math.sin(time * 0.9 + def.seed * 1.7) * 0.42;
      } else if (r.state === 'sit') {
        r.timer -= dt;
        pose.position.y = MathUtils.damp(pose.position.y, -0.18, 6, dt);
        r.legLeft.rotation.x = MathUtils.damp(r.legLeft.rotation.x, -1.35, 7, dt);
        r.legRight.rotation.x = MathUtils.damp(r.legRight.rotation.x, -1.35, 7, dt);
        r.armLeft.rotation.x = MathUtils.damp(r.armLeft.rotation.x, -0.32, 6, dt);
        r.armRight.rotation.x = MathUtils.damp(r.armRight.rotation.x, -0.32, 6, dt);
        pose.rotation.x = MathUtils.damp(pose.rotation.x, -0.1, 5, dt);
        r.root.rotation.y = r.yaw;
      } else {
        r.timer -= dt;
        pose.position.y = MathUtils.damp(pose.position.y, 0, 8, dt);
        r.legLeft.rotation.x = MathUtils.damp(r.legLeft.rotation.x, 0, 8, dt);
        r.legRight.rotation.x = MathUtils.damp(r.legRight.rotation.x, 0, 8, dt);
        r.armLeft.rotation.x = MathUtils.damp(r.armLeft.rotation.x, 0.02, 6, dt);
        r.armRight.rotation.x = MathUtils.damp(r.armRight.rotation.x, -0.02, 6, dt);
        pose.rotation.x = Math.sin(time * 4 + def.seed) * 0.05;
        r.root.rotation.y = r.yaw;
      }
      if (r.state !== 'walk' && r.timer <= 0) {
        r.state = 'walk';
        r.target = (r.target + 1) % r.route.length;
      }
      r.root.position.set(r.x, terrainHeightAt(r.x, r.z), r.z);
    }
  }

  private createFlock(centerX: number, centerZ: number, seed: number): BirdFlock {
    const capacity = 7;
    const random = rngFactory(seed);
    const birds: Bird[] = [];
    for (let i = 0; i < capacity; i += 1) {
      birds.push({
        angle: random() * Math.PI * 2,
        radius: 15 + random() * 11,
        height: 14 + random() * 7,
        speed: 0.18 + random() * 0.12,
        phase: random() * Math.PI * 2,
        flap: 7 + random() * 3.5,
        size: 0.9 + random() * 0.45,
      });
    }
    const geometry = new BufferGeometry();
    const positions = new Float32Array(capacity * 9 * 3);
    const attribute = new Float32BufferAttribute(positions, 3);
    attribute.setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', attribute);
    const material = new MeshBasicMaterial({
      color: 0x3d4858,
      side: DoubleSide,
      transparent: true,
      opacity: 1,
    });
    const mesh = new Mesh(geometry, material);
    mesh.name = `bird-flock-${seed}`;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    this.group.add(mesh);
    return { mesh, material, positions, birds, centerX, centerZ, capacity };
  }

  private buildBirds(): void {
    this.flocks.push(this.createFlock(0, -60, 0xb12d));
    this.flocks.push(this.createFlock(38, 34, 0xb13e));
  }

  private updateFlocks(dt: number, time: number, night: number): void {
    const visible = night < 0.6;
    this.flocks.forEach((flock, index) => {
      const active = Math.min(flock.capacity, this.birdActive[index] ?? 0);
      flock.mesh.visible = visible && active > 0;
      if (!flock.mesh.visible) return;
      flock.material.opacity = clamp01(1 - night * 1.6);
      const ground = terrainHeightAt(flock.centerX, flock.centerZ);
      const pos = flock.positions;
      for (let i = 0; i < active; i += 1) {
        const b = flock.birds[i];
        b.angle += dt * b.speed;
        const cosA = Math.cos(b.angle);
        const sinA = Math.sin(b.angle);
        const cx = flock.centerX + cosA * b.radius;
        const cz = flock.centerZ + sinA * b.radius * 0.72;
        const cy = ground + b.height + Math.sin(time * 0.7 + b.phase) * 1.1;
        let fx = -sinA;
        let fz = cosA * 0.72;
        const fl = Math.hypot(fx, fz) || 1;
        fx /= fl;
        fz /= fl;
        let rx = cosA;
        let rz = sinA * 0.72;
        const rl = Math.hypot(rx, rz) || 1;
        rx /= rl;
        rz /= rl;
        const flap = Math.sin(time * b.flap + b.phase) * 0.58;
        const s = b.size;
        const base = i * 27;
        const put = (slot: number, ox: number, oy: number, oz: number): void => {
          const offset = base + slot * 3;
          pos[offset] = cx + ox;
          pos[offset + 1] = cy + oy;
          pos[offset + 2] = cz + oz;
        };
        put(0, fx * 0.55 * s, 0, fz * 0.55 * s);
        put(1, -fx * 0.42 * s - rx * 0.16 * s, 0, -fz * 0.42 * s - rz * 0.16 * s);
        put(2, -fx * 0.42 * s + rx * 0.16 * s, 0, -fz * 0.42 * s + rz * 0.16 * s);
        put(3, -rx * 0.1 * s, 0, -rz * 0.1 * s);
        put(4, fx * 0.2 * s - rx * 0.1 * s, 0, fz * 0.2 * s - rz * 0.1 * s);
        put(5, fx * 0.05 * s - rx * 0.95 * s, flap * s, fz * 0.05 * s - rz * 0.95 * s);
        put(6, rx * 0.1 * s, 0, rz * 0.1 * s);
        put(7, fx * 0.2 * s + rx * 0.1 * s, 0, fz * 0.2 * s + rz * 0.1 * s);
        put(8, fx * 0.05 * s + rx * 0.95 * s, flap * s, fz * 0.05 * s + rz * 0.95 * s);
      }
      const attribute = flock.mesh.geometry.getAttribute('position') as Float32BufferAttribute;
      attribute.needsUpdate = true;
      flock.mesh.geometry.setDrawRange(0, active * 9);
    });
  }

  private buildButterflies(): void {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      'position',
      new Float32BufferAttribute(
        [
          -0.04, 0, 0, -0.55, 0, 0.34, -0.48, 0, -0.3,
          0.04, 0, 0, 0.48, 0, -0.3, 0.55, 0, 0.34,
        ],
        3,
      ),
    );
    geometry.computeVertexNormals();
    const material = new MeshBasicMaterial({
      color: 0xffffff,
      side: DoubleSide,
      transparent: true,
      opacity: 1,
    });
    this.butterflies = new InstancedMesh(geometry, material, 16);
    this.butterflies.name = 'butterflies';
    this.butterflies.frustumCulled = false;
    this.butterflies.castShadow = false;
    this.butterflies.receiveShadow = false;
    this.butterflies.instanceMatrix.setUsage(DynamicDrawUsage);
    this.group.add(this.butterflies);
    const random = rngFactory(0xb077);
    for (let i = 0; i < 16; i += 1) {
      const spot = BUTTERFLY_SPOTS[i % BUTTERFLY_SPOTS.length];
      this.butterflySeeds.push({
        cx: spot[0],
        cz: spot[1],
        radius: 1.2 + random() * 1.6,
        speed: 0.7 + random() * 0.8,
        phase: random() * Math.PI * 2,
        height: 0.75 + random() * 0.55,
        scale: 0.42 + random() * 0.16,
      });
      this.butterflies.setColorAt(
        i,
        new Color(BUTTERFLY_COLORS[i % BUTTERFLY_COLORS.length]),
      );
    }
    if (this.butterflies.instanceColor) this.butterflies.instanceColor.needsUpdate = true;
  }

  private updateButterflies(time: number, night: number): void {
    const visible = night < 0.55 && this.activeButterflies > 0;
    this.butterflies.visible = visible;
    if (!visible) return;
    const material = this.butterflies.material as MeshBasicMaterial;
    material.opacity = clamp01(1 - night * 1.7);
    const dummy = this.dummy;
    for (let i = 0; i < this.activeButterflies; i += 1) {
      const b = this.butterflySeeds[i];
      const angle = time * b.speed + b.phase;
      const x = b.cx + Math.cos(angle) * b.radius;
      const z = b.cz + Math.sin(angle) * b.radius * 0.75;
      const y = terrainHeightAt(b.cx, b.cz) + b.height + Math.sin(time * 3 + b.phase) * 0.32;
      const vx = -Math.sin(angle);
      const vz = Math.cos(angle) * 0.75;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, Math.atan2(vx, vz), Math.sin(time * 2.1 + b.phase) * 0.2);
      const flap = 0.25 + Math.abs(Math.sin(time * 13 + b.phase)) * 0.85;
      dummy.scale.set(b.scale * flap, b.scale, b.scale);
      dummy.updateMatrix();
      this.butterflies.setMatrixAt(i, dummy.matrix);
    }
    this.butterflies.count = this.activeButterflies;
    this.butterflies.instanceMatrix.needsUpdate = true;
  }

  private buildFireflies(): void {
    const capacity = 36;
    const geometry = new BufferGeometry();
    const positions = new Float32Array(capacity * 3);
    const colors = new Float32Array(capacity * 3);
    const positionAttribute = new Float32BufferAttribute(positions, 3);
    positionAttribute.setUsage(DynamicDrawUsage);
    const colorAttribute = new Float32BufferAttribute(colors, 3);
    colorAttribute.setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', positionAttribute);
    geometry.setAttribute('color', colorAttribute);
    const material = new PointsMaterial({
      size: 0.3,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
    });
    this.fireflies = new Points(geometry, material);
    this.fireflies.name = 'fireflies';
    this.fireflies.frustumCulled = false;
    this.fireflies.visible = false;
    this.group.add(this.fireflies);
    const random = rngFactory(0xf1ef);
    for (let i = 0; i < capacity; i += 1) {
      const spot = FIREFLY_SPOTS[i % FIREFLY_SPOTS.length];
      this.fireflySeeds.push({
        cx: spot[0] + (random() - 0.5) * 8,
        cz: spot[1] + (random() - 0.5) * 8,
        radius: 1.2 + random() * 2.4,
        speed: 0.25 + random() * 0.45,
        phase: random() * Math.PI * 2,
        height: 0.4 + random() * 1.3,
        warm: random(),
      });
    }
  }

  private updateFireflies(time: number, night: number): void {
    const visible = night > 0.22 && this.activeFireflies > 0;
    this.fireflies.visible = visible;
    if (!visible) return;
    const material = this.fireflies.material as PointsMaterial;
    material.opacity = clamp01((night - 0.22) / 0.3) * 0.95;
    const geometry = this.fireflies.geometry as BufferGeometry;
    const positions = geometry.getAttribute('position') as Float32BufferAttribute;
    const colors = geometry.getAttribute('color') as Float32BufferAttribute;
    for (let i = 0; i < this.activeFireflies; i += 1) {
      const f = this.fireflySeeds[i];
      const angle = time * f.speed + f.phase;
      const x = f.cx + Math.cos(angle) * f.radius;
      const z = f.cz + Math.sin(angle * 0.8 + f.phase) * f.radius * 0.8;
      const baseY = Math.max(terrainHeightAt(f.cx, f.cz), WATER_LEVEL);
      const y = baseY + f.height + Math.sin(time * 1.3 + f.phase) * 0.35;
      positions.setXYZ(i, x, y, z);
      const flicker = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 3.1 + f.phase * 5));
      this.tempColor.setHex(f.warm > 0.4 ? 0xd6ff7c : 0xffec8a).multiplyScalar(flicker);
      colors.setXYZ(i, this.tempColor.r, this.tempColor.g, this.tempColor.b);
    }
    positions.needsUpdate = true;
    colors.needsUpdate = true;
  }

  private buildLeaves(): void {
    const capacity = 12;
    const geometry = new PlaneGeometry(0.34, 0.2);
    const material = new MeshBasicMaterial({
      color: 0xffffff,
      side: DoubleSide,
      transparent: true,
      opacity: 1,
    });
    this.leaves = new InstancedMesh(geometry, material, capacity);
    this.leaves.name = 'leaves';
    this.leaves.frustumCulled = false;
    this.leaves.castShadow = false;
    this.leaves.receiveShadow = false;
    this.leaves.instanceMatrix.setUsage(DynamicDrawUsage);
    this.group.add(this.leaves);
    const colors = [0xd98b3d, 0xc96a35, 0xe2b84a, 0x9bb04e];
    const random = rngFactory(0x1eaf);
    for (let i = 0; i < capacity; i += 1) {
      const grove = GROVES[i % GROVES.length];
      this.leafSeeds.push({
        cx: grove[0] + (random() - 0.5) * 7,
        cz: grove[1] + (random() - 0.5) * 7,
        phase: random(),
        life: 8.5 + random() * 3.5,
        drift: 1.6 + random() * 1.8,
        spin: 1.0 + random() * 1.2,
        scale: 0.8 + random() * 0.6,
      });
      this.leaves.setColorAt(i, new Color(colors[i % colors.length]));
    }
    if (this.leaves.instanceColor) this.leaves.instanceColor.needsUpdate = true;
  }

  private updateLeaves(time: number, night: number): void {
    const visible = night < 0.6 && this.activeLeaves > 0;
    this.leaves.visible = visible;
    if (!visible) return;
    const material = this.leaves.material as MeshBasicMaterial;
    material.opacity = clamp01(1 - night * 1.6);
    const dummy = this.dummy;
    for (let i = 0; i < this.activeLeaves; i += 1) {
      const leaf = this.leafSeeds[i];
      const progress = ((time + leaf.phase * leaf.life) / leaf.life) % 1;
      const ground = terrainHeightAt(leaf.cx, leaf.cz);
      dummy.position.set(
        leaf.cx + Math.sin(time * 0.7 + leaf.phase * 5) * leaf.drift + progress * 1.6,
        ground + (1 - progress) * 7.5 + 0.25,
        leaf.cz + Math.cos(time * 0.5 + leaf.phase * 4) * leaf.drift * 0.8,
      );
      dummy.rotation.set(
        time * leaf.spin + leaf.phase * 6,
        time * leaf.spin * 0.7 + leaf.phase * 3,
        time * leaf.spin * 1.2,
      );
      dummy.scale.setScalar(leaf.scale);
      dummy.updateMatrix();
      this.leaves.setMatrixAt(i, dummy.matrix);
    }
    this.leaves.count = this.activeLeaves;
    this.leaves.instanceMatrix.needsUpdate = true;
  }

  private buildChickens(): void {
    const random = rngFactory(0xc0c0);
    for (let i = 0; i < 6; i += 1) {
      const rooster = i === 5;
      const homeX = CHICKEN_YARD.x + (random() - 0.5) * 5.2;
      const homeZ = CHICKEN_YARD.z + (random() - 0.5) * 4.2;
      const mesh = new Mesh(makeChickenGeometry(rooster), this.creatureMaterial);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.scale.setScalar(rooster ? 1.3 : 1);
      const root = new Group();
      root.add(mesh);
      root.position.set(homeX, terrainHeightAt(homeX, homeZ), homeZ);
      this.group.add(root);
      this.chickens.push({
        root,
        x: homeX,
        z: homeZ,
        yaw: random() * Math.PI * 2,
        homeX,
        homeZ,
        targetX: homeX,
        targetZ: homeZ,
        state: 'peck',
        timer: 0.8 + random() * 2.2,
        phase: random() * Math.PI * 2,
        speed: rooster ? 0.95 : 0.55 + random() * 0.25,
        rooster,
        walkTime: 0,
      });
      this.animalCount += 1;
    }
  }

  private updateChickens(dt: number, time: number): void {
    for (const bird of this.chickens) {
      if (bird.state === 'peck') {
        bird.timer -= dt;
        const depth = bird.rooster ? 0.16 : 0.32;
        bird.root.rotation.x = Math.max(0, Math.sin(time * 7 + bird.phase)) * depth;
        bird.root.rotation.z = Math.sin(time * 1.6 + bird.phase) * 0.04;
        if (bird.timer <= 0) {
          const angle = (bird.phase * 4.7 + time * 0.37) % (Math.PI * 2);
          const radius = 0.5 + Math.abs(Math.sin(bird.phase * 3 + time * 0.21)) * 3.2;
          bird.targetX = bird.homeX + Math.cos(angle) * radius;
          bird.targetZ = bird.homeZ + Math.sin(angle) * radius;
          bird.walkTime = 0;
          bird.state = 'walk';
        }
      } else {
        const dx = bird.targetX - bird.x;
        const dz = bird.targetZ - bird.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.12 || bird.walkTime > 5) {
          bird.state = 'peck';
          bird.timer = 1.2 + Math.abs(Math.sin(time * 0.9 + bird.phase)) * 1.8;
          bird.walkTime = 0;
        } else {
          bird.walkTime += dt;
          const step = Math.min(dist, bird.speed * dt);
          bird.x += (dx / dist) * step;
          bird.z += (dz / dist) * step;
          bird.yaw = Math.atan2(dx, dz);
          bird.root.rotation.x = bird.rooster ? -0.06 : 0;
          bird.root.rotation.z = Math.sin(time * 9 + bird.phase) * (bird.rooster ? 0.05 : 0.08);
        }
      }
      bird.root.position.set(bird.x, terrainHeightAt(bird.x, bird.z), bird.z);
      bird.root.rotation.y = bird.yaw;
    }
  }

  private createPet(
    kind: 'cat' | 'dog',
    spots: PetSpot[],
    speed: number,
    restMin: number,
    restMax: number,
    seed: number,
  ): Pet {
    const root = new Group();
    const body = new Mesh(
      kind === 'cat' ? makeCatGeometry() : makeDogGeometry(),
      this.creatureMaterial,
    );
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);
    const tail = makeTail(
      this.creatureMaterial,
      kind === 'cat' ? 0xd98b4f : 0x8a5a3a,
      kind === 'cat' ? 0.52 : 0.42,
      kind === 'cat' ? 0.035 : 0.06,
    );
    tail.position.set(0, kind === 'cat' ? 0.2 : 0.36, kind === 'cat' ? -0.27 : -0.42);
    root.add(tail);
    const spot = spots[0];
    root.position.set(spot.x, spot.y, spot.z);
    root.rotation.y = spot.yaw;
    this.group.add(root);
    const tailMesh = tail.children[0];
    this.shadowActors.push({
      root,
      meshes: tailMesh instanceof Mesh ? [body, tailMesh] : [body],
    });
    this.animalCount += 1;
    return {
      kind,
      root,
      body,
      tail,
      spots,
      spotIndex: 0,
      state: 'rest',
      timer: restMin + (seed % 5),
      x: spot.x,
      y: spot.y,
      z: spot.z,
      yaw: spot.yaw,
      targetX: spot.x,
      targetY: spot.y,
      targetZ: spot.z,
      targetYaw: spot.yaw,
      speed,
      wagSpeed: kind === 'cat' ? 2.4 : 6.5,
      restMin,
      restMax,
      phase: seed * 1.3,
    };
  }

  private buildPets(): void {
    const southWest = BENCH['south-west'];
    const northWest = BENCH['north-west'];
    const southEast = BENCH['south-east'];
    const east = BENCH['east'];
    const catSeat = (bench: (typeof BENCHES)[number], along: number, yaw: number): PetSpot => {
      // along — смещение вдоль скамьи в её локальной оси X.
      const cos = Math.cos(bench.rotation);
      const sin = Math.sin(bench.rotation);
      return {
        x: bench.x + cos * along,
        z: bench.z - sin * along,
        y: benchSeatY(bench.id),
        yaw: bench.rotation + yaw,
      };
    };
    this.pets.push(
      this.createPet(
        'cat',
        [
          catSeat(southWest, 0.6, 0.4),
          catSeat(northWest, 0.5, -0.3),
          catSeat(southEast, -0.7, 0.25),
          catSeat(east, 0.8, -0.15),
          { x: 9.5, z: -48.5, y: terrainHeightAt(9.5, -48.5), yaw: -0.6 },
        ],
        0.95,
        12,
        18,
        1,
      ),
    );
    const dogSpots: PetSpot[] = [
      { x: -50.4, z: -75.6, y: terrainHeightAt(-50.4, -75.6), yaw: 1.4 },
      { x: -46.5, z: -84.5, y: terrainHeightAt(-46.5, -84.5), yaw: 0.2 },
      { x: -57.0, z: -74.3, y: terrainHeightAt(-57.0, -74.3), yaw: -0.8 },
      { x: -44.2, z: -80.8, y: terrainHeightAt(-44.2, -80.8), yaw: 2.1 },
      { x: -66.2, z: -86.2, y: terrainHeightAt(-66.2, -86.2), yaw: -1.2 },
    ];
    this.pets.push(
      this.createPet('dog', dogSpots, 1.25, 14, 20, 2),
    );
  }

  private updatePet(pet: Pet, dt: number, time: number): void {
    if (pet.state === 'rest') {
      pet.timer -= dt;
      pet.tail.rotation.x = 0.3 + Math.sin(time * 1.3 + pet.phase) * 0.18;
      pet.tail.rotation.z = Math.sin(time * pet.wagSpeed + pet.phase) * (pet.kind === 'dog' ? 0.55 : 0.35);
      pet.root.position.set(pet.x, pet.y, pet.z);
      pet.root.rotation.y = pet.yaw;
      if (pet.timer <= 0) {
        pet.spotIndex = (pet.spotIndex + 1) % pet.spots.length;
        const next = pet.spots[pet.spotIndex];
        pet.targetX = next.x;
        pet.targetY = next.y;
        pet.targetZ = next.z;
        pet.targetYaw = next.yaw;
        pet.state = 'walk';
      }
      return;
    }
    const dx = pet.targetX - pet.x;
    const dz = pet.targetZ - pet.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.1) {
      pet.x = pet.targetX;
      pet.z = pet.targetZ;
      pet.y = pet.targetY;
      pet.yaw = pet.targetYaw;
      pet.state = 'rest';
      pet.timer = pet.restMin + Math.abs(Math.sin(pet.phase + time)) * (pet.restMax - pet.restMin);
      pet.root.position.set(pet.x, pet.y, pet.z);
      pet.root.rotation.y = pet.yaw;
      return;
    }
    const step = Math.min(dist, pet.speed * dt);
    pet.x += (dx / dist) * step;
    pet.z += (dz / dist) * step;
    pet.y = MathUtils.lerp(pet.y, pet.targetY, Math.min(1, dt * 5));
    pet.yaw = Math.atan2(dx, dz);
    pet.tail.rotation.x = 0.35;
    pet.tail.rotation.z = Math.sin(time * pet.wagSpeed + pet.phase) * 0.4;
    const hop = Math.abs(Math.sin(time * 8 + pet.phase)) * 0.05;
    pet.root.position.set(pet.x, pet.y + hop, pet.z);
    pet.root.rotation.y = pet.yaw;
  }

  private buildDucks(): void {
    const random = rngFactory(0xd0c);
    for (let i = 0; i < 4; i += 1) {
      const mesh = new Mesh(makeDuckGeometry(i === 0), this.creatureMaterial);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      const root = new Group();
      root.add(mesh);
      this.group.add(root);
      this.ducks.push({
        root,
        orbit: 4 + random() * 6,
        speed: 0.12 + random() * 0.1,
        phase: (i / 4) * Math.PI * 2 + random() * 0.5,
        zRatio: 0.75 + random() * 0.25,
      });
      this.animalCount += 1;
    }
  }

  private updateDucks(time: number): void {
    for (const duck of this.ducks) {
      const angle = duck.phase + time * duck.speed;
      const x = DUCK_ANCHOR.x + Math.cos(angle) * duck.orbit;
      const z = DUCK_ANCHOR.z + Math.sin(angle) * duck.orbit * duck.zRatio;
      const y = WATER_LEVEL + 0.05 + Math.sin(time * 1.4 + duck.phase * 3) * 0.025;
      const yaw = Math.atan2(-Math.sin(angle), Math.cos(angle) * duck.zRatio);
      duck.root.position.set(x, y, z);
      duck.root.rotation.set(
        Math.sin(time * 1.1 + duck.phase) * 0.04,
        yaw,
        Math.sin(time * 1.5 + duck.phase) * 0.06,
      );
    }
  }

  private buildGrazers(): void {
    const horseRoot = new Group();
    const horse = new Mesh(makeHorseGeometry(), this.creatureMaterial);
    horse.castShadow = true;
    horse.receiveShadow = true;
    horseRoot.add(horse);
    const horseTail = makeTail(this.creatureMaterial, 0x3a2a20, 0.85, 0.07);
    horseTail.position.set(0, 1.55, -0.88);
    horseRoot.add(horseTail);
    this.group.add(horseRoot);
    const horseTailMesh = horseTail.children[0];
    this.shadowActors.push({
      root: horseRoot,
      meshes: horseTailMesh instanceof Mesh ? [horse, horseTailMesh] : [horse],
    });
    this.grazers.push({
      root: horseRoot,
      tail: horseTail,
      centerX: -96,
      centerZ: 45,
      radiusX: 1.7,
      radiusZ: 1.4,
      speed: 0.06,
      phase: 0.4,
      grazeAmp: 0.12,
      tailSpeed: 1.7,
    });
    this.animalCount += 1;

    const cowRoot = new Group();
    const cow = new Mesh(makeCowGeometry(), this.creatureMaterial);
    cow.castShadow = true;
    cow.receiveShadow = true;
    cowRoot.add(cow);
    const cowTail = makeTail(this.creatureMaterial, 0x4a3f36, 0.72, 0.055);
    cowTail.position.set(0, 1.32, -0.92);
    cowRoot.add(cowTail);
    this.group.add(cowRoot);
    const cowTailMesh = cowTail.children[0];
    this.shadowActors.push({
      root: cowRoot,
      meshes: cowTailMesh instanceof Mesh ? [cow, cowTailMesh] : [cow],
    });
    this.grazers.push({
      root: cowRoot,
      tail: cowTail,
      centerX: -88,
      centerZ: 52.5,
      radiusX: 1.3,
      radiusZ: 1.1,
      speed: 0.045,
      phase: 2.1,
      grazeAmp: 0.1,
      tailSpeed: 1.3,
    });
    this.animalCount += 1;
  }

  private updateGrazers(time: number): void {
    for (const grazer of this.grazers) {
      const angle = time * grazer.speed + grazer.phase;
      const x = grazer.centerX + Math.cos(angle) * grazer.radiusX;
      const z = grazer.centerZ + Math.sin(angle) * grazer.radiusZ;
      const vx = -Math.sin(angle);
      const vz = Math.cos(angle) * (grazer.radiusZ / grazer.radiusX);
      const yaw = Math.atan2(vx, vz);
      const graze = Math.max(0, Math.sin(time * 0.35 + grazer.phase)) * grazer.grazeAmp;
      grazer.root.position.set(x, terrainHeightAt(x, z), z);
      grazer.root.rotation.set(graze, yaw, 0);
      grazer.tail.rotation.x = 0.32 + Math.sin(time * grazer.tailSpeed * 0.6 + grazer.phase) * 0.22;
      grazer.tail.rotation.z = Math.sin(time * grazer.tailSpeed + grazer.phase) * 0.5;
    }
  }
}
