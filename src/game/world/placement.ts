import { MODEL_BY_ID, SPRITE_ASSETS } from '../assets/manifest';
import {
  CLINIC_POSITION,
  NPC_CAFE_POSITION,
  NPC_HOTEL_POSITION,
  PLOT_DEFS,
  SQUARE,
  TOWN_HALL_POSITION,
  WORKSHOP_POSITION,
  plotAabb,
} from '../../data/plots';
import {
  BRIDGE,
  LAKE,
  PLATFORMS,
  ROADS,
  WATER_LEVEL,
  WORLD_BOUNDS,
} from '../../data/world';
import {
  isShallowWaterAt,
  terrainHeightAt,
} from './heightfield';

export const CHUNK_SIZE = 36;
export const CHUNK_GRID = 7;
export const CHUNK_COUNT = CHUNK_GRID * CHUNK_GRID;

export interface ChunkCoord {
  cx: number;
  cz: number;
  index: number;
}

export interface Placement {
  templateId: string;
  x: number;
  y: number;
  z: number;
  rotation: number;
  scale: number;
}

export interface ChunkPlacement {
  cx: number;
  cz: number;
  index: number;
  trees: Placement[];
  bushes: Placement[];
  rocks: Placement[];
  deco: Placement[];
  lilies: Placement[];
  sprites: Placement[];
  grassBase: Placement[];
  grassExtra: Placement[];
}

const clampCell = (value: number): number =>
  Math.min(CHUNK_GRID - 1, Math.max(0, value));

export function chunkIndexFor(x: number, z: number): ChunkCoord {
  const cx = clampCell(Math.floor((x - WORLD_BOUNDS.minX) / CHUNK_SIZE));
  const cz = clampCell(Math.floor((z - WORLD_BOUNDS.minZ) / CHUNK_SIZE));
  return { cx, cz, index: cz * CHUNK_GRID + cx };
}

export function chunkCenter(cx: number, cz: number): { x: number; z: number } {
  return {
    x: WORLD_BOUNDS.minX + cx * CHUNK_SIZE + CHUNK_SIZE / 2,
    z: WORLD_BOUNDS.minZ + cz * CHUNK_SIZE + CHUNK_SIZE / 2,
  };
}

export function chunkCenterFor(x: number, z: number): { x: number; z: number } {
  const { cx, cz } = chunkIndexFor(x, z);
  return chunkCenter(cx, cz);
}

export function chunkCoordOf(index: number): ChunkCoord {
  const safe = Math.min(CHUNK_COUNT - 1, Math.max(0, Math.floor(index)));
  const cx = safe % CHUNK_GRID;
  const cz = Math.floor(safe / CHUNK_GRID);
  return { cx, cz, index: safe };
}

export function rngFactory(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function distanceToSegment(
  x: number, z: number, ax: number, az: number, bx: number, bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq === 0
    ? 0
    : Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / lengthSq));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

export function distanceToRoads(x: number, z: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (const road of ROADS) {
    for (let i = 0; i < road.points.length - 1; i += 1) {
      const [ax, az] = road.points[i];
      const [bx, bz] = road.points[i + 1];
      best = Math.min(best, distanceToSegment(x, z, ax, az, bx, bz) - road.width / 2);
    }
  }
  return best;
}

export interface VillageSite { x: number; z: number; radius: number; }

export const VILLAGE_SITES: VillageSite[] = [
  { ...TOWN_HALL_POSITION, radius: 14 },
  { ...WORKSHOP_POSITION, radius: 10 },
  { ...NPC_CAFE_POSITION, radius: 9 },
  { ...NPC_HOTEL_POSITION, radius: 10 },
  { ...CLINIC_POSITION, radius: 8 },
  { x: -112, z: 20, radius: 9 },
  { x: -118, z: -66, radius: 8 },
  { x: -35, z: 94, radius: 10 },
  { x: -92, z: 48, radius: 16 },
];

export function isOpenGround(x: number, z: number, margin = 0): boolean {
  if (
    x < WORLD_BOUNDS.minX + 3 + margin ||
    x > WORLD_BOUNDS.maxX - 3 - margin ||
    z < WORLD_BOUNDS.minZ + 3 + margin ||
    z > WORLD_BOUNDS.maxZ - 3 - margin
  ) {
    return false;
  }
  if (terrainHeightAt(x, z) < WATER_LEVEL + 0.7 + margin * 0.25) return false;
  if (
    Math.abs(x - SQUARE.x) < SQUARE.width / 2 + margin &&
    Math.abs(z - SQUARE.z) < SQUARE.depth / 2 + margin
  ) {
    return false;
  }
  if (
    Math.abs(x - BRIDGE.x) < BRIDGE.width / 2 + margin &&
    Math.abs(z - BRIDGE.z) < BRIDGE.depth / 2 + margin
  ) {
    return false;
  }
  for (const plot of PLOT_DEFS) {
    const box = plotAabb(plot);
    if (
      x > box.minX - 3.2 - margin &&
      x < box.maxX + 3.2 + margin &&
      z > box.minZ - 3.2 - margin &&
      z < box.maxZ + 3.2 + margin
    ) {
      return false;
    }
  }
  for (const site of VILLAGE_SITES) {
    if (Math.hypot(x - site.x, z - site.z) < site.radius + margin) return false;
  }
  for (const platform of PLATFORMS) {
    if (
      Math.abs(x - platform.x) < platform.width / 2 + 1 + margin &&
      Math.abs(z - platform.z) < platform.depth / 2 + 1 + margin
    ) {
      return false;
    }
  }
  return distanceToRoads(x, z) > 2 + margin;
}

const BROADLEAF = ['Tree_1_A', 'Tree_1_B', 'Tree_1_C', 'Tree_3_A', 'Tree_3_B', 'Tree_3_C', 'Tree_4_A', 'Tree_4_B', 'Tree_4_C'];
const PINES = ['Tree_2_A', 'Tree_2_B', 'Tree_2_C', 'Tree_2_D'];
const DRY = ['Tree_Bare_1_A', 'Tree_Bare_2_A'];
const BUSHES_KAYKIT = ['Bush_1_A', 'Bush_1_D', 'Bush_2_A', 'Bush_3_A', 'Bush_4_A'];
const BUSHES_KENNEY = ['plant_bush', 'plant_bushDetailed', 'plant_bushLarge', 'plant_bushSmall', 'plant_bushTriangle'];
const ROCKS = ['Rock_1_A', 'Rock_1_D', 'Rock_1_G', 'Rock_2_A', 'Rock_2_D', 'Rock_3_A', 'Rock_3_G'];
const FLOWERS = [
  'flower_redA', 'flower_redB', 'flower_redC',
  'flower_yellowA', 'flower_yellowB', 'flower_yellowC',
  'flower_purpleA', 'flower_purpleB', 'flower_purpleC',
];
const SMALL_GRASS = ['Grass_2_A', 'Grass_2_C', 'grass_large', 'grass_leafs', 'grass_leafsLarge'];
const MUSHROOMS = ['mushroom_redGroup', 'mushroom_tanGroup'];
const LOGS = ['log', 'log_large', 'log_stack', 'log_stackLarge', 'stump_round', 'stump_roundDetailed', 'stump_old'];
const LILIES = ['lily_large', 'lily_small'];
const SCREE_SITES = [
  [-104, -58], [-100, 68], [92, -42], [98, 62], [-58, -112],
  [36, -116], [-12, 94], [-88, -106], [72, 88], [-68, 76],
];
const TREE_TARGET = 360;
const BUSH_TARGET = 170;
const ROCK_TARGET = 80;
const GRASS_BASE_TARGET = 8400;
const GRASS_EXTRA_TARGET = 3360;
const OPEN_MARGIN = 0.15;
let cached: ChunkPlacement[] | null = null;

function pick<T>(random: () => number, list: T[]): T {
  return list[Math.floor(random() * list.length) % list.length];
}

function makePlacement(
  random: () => number,
  templateId: string,
  x: number,
  z: number,
  minScale: number,
  maxScale: number,
  y = terrainHeightAt(x, z),
): Placement {
  return {
    templateId,
    x,
    y,
    z,
    rotation: random() * Math.PI * 2,
    scale: minScale + random() * (maxScale - minScale),
  };
}

export function generateWorldPlacement(): ChunkPlacement[] {
  if (cached) return cached;
  const chunks: ChunkPlacement[] = [];
  for (let cz = 0; cz < CHUNK_GRID; cz += 1) {
    for (let cx = 0; cx < CHUNK_GRID; cx += 1) {
      chunks.push({
        cx, cz, index: cz * CHUNK_GRID + cx,
        trees: [], bushes: [], rocks: [], deco: [], lilies: [], sprites: [],
        grassBase: [], grassExtra: [],
      });
    }
  }
  const push = (item: Placement, key: 'trees' | 'bushes' | 'rocks' | 'deco' | 'lilies' | 'sprites' | 'grassBase' | 'grassExtra'): void => {
    chunks[chunkIndexFor(item.x, item.z).index][key].push(item);
  };
  const random = rngFactory(0x51f15e);
  const randX = () => WORLD_BOUNDS.minX + 3 + random() * (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX - 6);
  const randZ = () => WORLD_BOUNDS.minZ + 3 + random() * (WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ - 6);

  let trees = 0;
  for (let attempt = 0; attempt < 9000 && trees < TREE_TARGET; attempt += 1) {
    const x = randX();
    const z = randZ();
    if (!isOpenGround(x, z, 1.5)) continue;
    const roll = random();
    const templateId = roll < 0.65 ? pick(random, BROADLEAF) : roll < 0.9 ? pick(random, PINES) : pick(random, DRY);
    push(makePlacement(random, templateId, x, z, 0.85, 1.2), 'trees');
    trees += 1;
  }

  let bushes = 0;
  for (let attempt = 0; attempt < 5000 && bushes < BUSH_TARGET; attempt += 1) {
    const x = randX();
    const z = randZ();
    if (!isOpenGround(x, z, 0.8)) continue;
    const templateId = random() < 0.6 ? pick(random, BUSHES_KAYKIT) : pick(random, BUSHES_KENNEY);
    push(makePlacement(random, templateId, x, z, 0.85, 1.25), 'bushes');
    bushes += 1;
  }

  let rocks = 0;
  for (let attempt = 0; attempt < 4000 && rocks < ROCK_TARGET; attempt += 1) {
    const x = randX();
    const z = randZ();
    if (!isOpenGround(x, z, 0.8)) continue;
    push(makePlacement(random, pick(random, ROCKS), x, z, 0.8, 1.3), 'rocks');
    rocks += 1;
  }
  for (const [sx, sz] of SCREE_SITES) {
    for (let i = 0; i < 4; i += 1) {
      const angle = random() * Math.PI * 2;
      const radius = 0.8 + random() * 3.4;
      const x = sx + Math.cos(angle) * radius;
      const z = sz + Math.sin(angle) * radius;
      if (!isOpenGround(x, z, 0.5) || rocks >= 120) continue;
      push(makePlacement(random, pick(random, ROCKS), x, z, 0.75, 1.15), 'rocks');
      rocks += 1;
    }
  }

  for (let attempt = 0, clusters = 0; attempt < 900 && clusters < 46; attempt += 1) {
    const cx = randX();
    const cz = randZ();
    if (!isOpenGround(cx, cz, 1.2)) continue;
    clusters += 1;
    const count = 5 + Math.floor(random() * 3);
    const templateId = pick(random, FLOWERS);
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const radius = 0.25 + random() * 1.35;
      const x = cx + Math.cos(angle) * radius;
      const z = cz + Math.sin(angle) * radius;
      if (!isOpenGround(x, z, OPEN_MARGIN)) continue;
      push(makePlacement(random, random() < 0.75 ? templateId : pick(random, FLOWERS), x, z, 0.8, 1.2), 'deco');
    }
  }
  for (let attempt = 0, clusters = 0; attempt < 500 && clusters < 24; attempt += 1) {
    const cx = randX();
    const cz = randZ();
    if (!isOpenGround(cx, cz, 1)) continue;
    clusters += 1;
    const templateId = pick(random, MUSHROOMS);
    for (let i = 0; i < 3; i += 1) {
      const x = cx + (random() - 0.5) * 1.6;
      const z = cz + (random() - 0.5) * 1.6;
      if (!isOpenGround(x, z, OPEN_MARGIN)) continue;
      push(makePlacement(random, templateId, x, z, 0.8, 1.25), 'deco');
    }
  }
  for (let attempt = 0, placed = 0; attempt < 2000 && placed < 30; attempt += 1) {
    const x = randX();
    const z = randZ();
    if (!isOpenGround(x, z, 1)) continue;
    push(makePlacement(random, pick(random, LOGS), x, z, 0.85, 1.15), 'deco');
    placed += 1;
  }
  for (let attempt = 0, placed = 0; attempt < 4000 && placed < 70; attempt += 1) {
    const x = randX();
    const z = randZ();
    if (!isOpenGround(x, z, 0.4)) continue;
    push(makePlacement(random, pick(random, SMALL_GRASS), x, z, 0.85, 1.3), 'deco');
    placed += 1;
  }

  for (let attempt = 0, placed = 0; attempt < 5000 && placed < 70; attempt += 1) {
    const angle = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * 0.88;
    const x = LAKE.x + Math.cos(angle) * r * LAKE.rx;
    const z = LAKE.z + Math.sin(angle) * r * LAKE.rz;
    if (!isShallowWaterAt(x, z)) continue;
    if (terrainHeightAt(x, z) > WATER_LEVEL - 0.05) continue;
    const item = makePlacement(random, pick(random, LILIES), x, z, 0.75, 1.2, WATER_LEVEL - 0.02);
    push(item, 'lilies');
    placed += 1;
  }

  const randomGrass = rngFactory(0x9a55);
  const placeGrass = (target: number, key: 'grassBase' | 'grassExtra'): void => {
    let placed = 0;
    for (let attempt = 0; attempt < target * 12 && placed < target; attempt += 1) {
      const x = WORLD_BOUNDS.minX + 3 + randomGrass() * (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX - 6);
      const z = WORLD_BOUNDS.minZ + 3 + randomGrass() * (WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ - 6);
      if (!isOpenGround(x, z, 0.2)) continue;
      push(makePlacement(randomGrass, 'Grass_1_A', x, z, 0.8, 1.45), key);
      placed += 1;
    }
  };
  placeGrass(GRASS_BASE_TARGET, 'grassBase');
  placeGrass(GRASS_EXTRA_TARGET, 'grassExtra');

  const spriteIds = SPRITE_ASSETS.map((item) => item.id);
  for (const chunk of chunks) {
    const first = spriteIds[(chunk.cx * 3 + chunk.cz * 5) % spriteIds.length];
    const second = spriteIds[(chunk.cx + chunk.cz * 2 + 5) % spriteIds.length];
    for (const spriteId of [first, second]) {
      let placed = 0;
      for (let attempt = 0; attempt < 80 && placed < 5; attempt += 1) {
        const x = chunkCenter(chunk.cx, chunk.cz).x + (random() - 0.5) * (CHUNK_SIZE - 4);
        const z = chunkCenter(chunk.cx, chunk.cz).z + (random() - 0.5) * (CHUNK_SIZE - 4);
        if (!isOpenGround(x, z, 0.35)) continue;
        push(makePlacement(random, spriteId, x, z, 0.55, 1.1), 'sprites');
        placed += 1;
      }
    }
  }

  for (const chunk of chunks) {
    for (const key of ['trees', 'bushes', 'rocks', 'deco', 'lilies', 'sprites', 'grassBase', 'grassExtra'] as const) {
      for (const item of chunk[key]) {
        if (!SPRITE_ASSETS.some((sprite) => sprite.id === item.templateId)) {
          if (!MODEL_BY_ID.has(item.templateId)) throw new Error(`Нет шаблона ${item.templateId}`);
        }
      }
    }
  }
  cached = chunks;
  return chunks;
}

export function resetPlacementCache(): void {
  cached = null;
}
