import {
  CLINIC_POSITION,
  NPC_CAFE_POSITION,
  NPC_HOTEL_POSITION,
  PLOT_DEFS,
  SQUARE,
  TOWN_HALL_POSITION,
  WORKSHOP_POSITION,
} from '../../data/plots';
import {
  BRIDGE,
  LAKE,
  PLATFORMS,
  RIVER,
  WADE_DEPTH,
  WATER_LEVEL,
  type PlatformDef,
} from '../../data/world';

const GRID = {
  minX: -180,
  maxX: 180,
  minZ: -210,
  maxZ: 170,
  step: 2,
};

const COLS = Math.round((GRID.maxX - GRID.minX) / GRID.step) + 1;
const ROWS = Math.round((GRID.maxZ - GRID.minZ) / GRID.step) + 1;
const HEIGHTS = new Float32Array(COLS * ROWS);

const PLOT_BLEND = 6;
const SITE_BLEND = 4.5;

interface FlatZone {
  x: number;
  z: number;
  width: number;
  depth: number;
  rotation: number;
  blend: number;
  targetY?: number;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function distanceToSegment(
  x: number,
  z: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq === 0
    ? 0
    : Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / lengthSq));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

function distanceToPolyline(
  x: number,
  z: number,
  points: Array<[number, number]>,
): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < points.length - 1; i += 1) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    best = Math.min(best, distanceToSegment(x, z, ax, az, bx, bz));
  }
  return best;
}

function lakeDistance(x: number, z: number): number {
  const dx = (x - LAKE.x) / LAKE.rx;
  const dz = (z - LAKE.z) / LAKE.rz;
  return Math.sqrt(dx * dx + dz * dz);
}

export function rawTerrainHeight(x: number, z: number): number {
  const rolling =
    0.9 * Math.sin(x * 0.032 + 0.7) * Math.cos(z * 0.026 - 0.4) +
    0.45 * Math.sin(x * 0.071 - z * 0.05) +
    0.28 * Math.cos(x * 0.11 + z * 0.08);
  const westHill =
    7.5 *
    smoothstep(-45, -110, x) *
    (0.75 + 0.25 * Math.cos(z * 0.02));
  const northHill = 3.2 * smoothstep(-100, -145, z);
  const southRise = 1.2 * smoothstep(40, 110, z) * (0.6 + 0.4 * Math.sin(x * 0.03));
  const rim =
    10 *
    smoothstep(
      112,
      168,
      Math.max(Math.abs(x) * 0.95, Math.abs(z + 18)),
    );

  let height = 1.55 + rolling + westHill + northHill + southRise + rim;

  const river = distanceToPolyline(x, z, RIVER.points);
  height -=
    5.2 *
    (1 - smoothstep(RIVER.width * 0.5, RIVER.width * 0.5 + 7, river));

  const lake = lakeDistance(x, z);
  height -= 5.4 * (1 - smoothstep(0.55, 1.12, lake));

  return height;
}

function zoneWeight(zone: FlatZone, x: number, z: number): number {
  const cos = Math.cos(zone.rotation);
  const sin = Math.sin(zone.rotation);
  const dx = x - zone.x;
  const dz = z - zone.z;
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;
  const outsideX = Math.max(0, Math.abs(localX) - zone.width / 2);
  const outsideZ = Math.max(0, Math.abs(localZ) - zone.depth / 2);
  const distance = Math.hypot(outsideX, outsideZ);
  return 1 - smoothstep(0, zone.blend, distance);
}

const SQUARE_TARGET = rawTerrainHeight(SQUARE.x, SQUARE.z) + 0.05;
const SQUARE_TOP = SQUARE_TARGET + 0.08;

const SITE_ZONES: FlatZone[] = [
  // Ратуша примыкает к северному краю площади: её площадка должна быть
  // на уровне площади, иначе игрок и Марина проваливаются под мостовую.
  {
    ...TOWN_HALL_POSITION,
    width: 26,
    depth: 15,
    rotation: 0,
    blend: SITE_BLEND,
    targetY: SQUARE_TARGET,
  },
  { ...CLINIC_POSITION, width: 14, depth: 11, rotation: 0, blend: SITE_BLEND },
  { ...NPC_HOTEL_POSITION, width: 18, depth: 13, rotation: 0, blend: SITE_BLEND },
  { ...NPC_CAFE_POSITION, width: 15, depth: 11, rotation: 0, blend: SITE_BLEND },
  { ...WORKSHOP_POSITION, width: 16, depth: 12, rotation: 0, blend: SITE_BLEND },
  { x: -112, z: 20, width: 16, depth: 16, rotation: 0, blend: 5 },
];

const SITE_TARGETS = SITE_ZONES.map(
  (zone) =>
    zone.targetY ??
    Math.max(WATER_LEVEL + 0.9, rawTerrainHeight(zone.x, zone.z)),
);

const PLOT_TARGETS = PLOT_DEFS.map((plot) =>
  Math.max(WATER_LEVEL + 0.9, rawTerrainHeight(plot.x, plot.z) + 0.1),
);

function buildTerrainHeight(x: number, z: number): number {
  let height = rawTerrainHeight(x, z);

  const squareWeight = zoneWeight(
    {
      x: SQUARE.x,
      z: SQUARE.z,
      width: SQUARE.width,
      depth: SQUARE.depth,
      rotation: 0,
      blend: 8,
    },
    x,
    z,
  );
  height += (SQUARE_TARGET - height) * squareWeight;

  for (let i = 0; i < SITE_ZONES.length; i += 1) {
    const weight = zoneWeight(SITE_ZONES[i], x, z);
    if (weight > 0) height += (SITE_TARGETS[i] - height) * weight;
  }

  for (let i = 0; i < PLOT_DEFS.length; i += 1) {
    const plot = PLOT_DEFS[i];
    const weight = zoneWeight(
      {
        x: plot.x,
        z: plot.z,
        width: plot.width,
        depth: plot.depth,
        rotation: plot.rotation,
        blend: PLOT_BLEND,
      },
      x,
      z,
    );
    if (weight > 0) height += (PLOT_TARGETS[i] - height) * weight;
  }

  return height;
}

for (let row = 0; row < ROWS; row += 1) {
  const z = GRID.minZ + row * GRID.step;
  for (let col = 0; col < COLS; col += 1) {
    const x = GRID.minX + col * GRID.step;
    HEIGHTS[row * COLS + col] = buildTerrainHeight(x, z);
  }
}

export function terrainHeightAt(x: number, z: number): number {
  const gx = Math.min(COLS - 1, Math.max(0, (x - GRID.minX) / GRID.step));
  const gz = Math.min(ROWS - 1, Math.max(0, (z - GRID.minZ) / GRID.step));
  const x0 = Math.floor(gx);
  const z0 = Math.floor(gz);
  const x1 = Math.min(COLS - 1, x0 + 1);
  const z1 = Math.min(ROWS - 1, z0 + 1);
  const tx = gx - x0;
  const tz = gz - z0;
  const h00 = HEIGHTS[z0 * COLS + x0];
  const h10 = HEIGHTS[z0 * COLS + x1];
  const h01 = HEIGHTS[z1 * COLS + x0];
  const h11 = HEIGHTS[z1 * COLS + x1];
  return (
    h00 * (1 - tx) * (1 - tz) +
    h10 * tx * (1 - tz) +
    h01 * (1 - tx) * tz +
    h11 * tx * tz
  );
}

const PLATFORM_TOPS = PLATFORMS.map((platform: PlatformDef) => {
  if (platform.top !== undefined) return platform.top;
  return terrainHeightAt(platform.x, platform.z) + (platform.offset ?? 0.8);
});

function insidePlatform(platform: PlatformDef, x: number, z: number): boolean {
  return (
    Math.abs(x - platform.x) <= platform.width / 2 &&
    Math.abs(z - platform.z) <= platform.depth / 2
  );
}

function onBridge(x: number, z: number): boolean {
  return (
    Math.abs(x - BRIDGE.x) <= BRIDGE.width / 2 &&
    Math.abs(z - BRIDGE.z) <= BRIDGE.depth / 2
  );
}

function onSquare(x: number, z: number): boolean {
  return (
    Math.abs(x - SQUARE.x) <= SQUARE.width / 2 &&
    Math.abs(z - SQUARE.z) <= SQUARE.depth / 2
  );
}

function bridgeHeightAt(x: number, z: number): number {
  const minX = BRIDGE.x - BRIDGE.width / 2;
  const maxX = BRIDGE.x + BRIDGE.width / 2;
  const local = Math.min(BRIDGE.width, Math.max(0, x - minX));
  const west = terrainHeightAt(minX, z);
  const east = terrainHeightAt(maxX, z);
  if (local < BRIDGE.ramp) {
    const t = smoothstep(0, 1, local / BRIDGE.ramp);
    return west + (BRIDGE.deckY - west) * t;
  }
  if (local > BRIDGE.width - BRIDGE.ramp) {
    const t = smoothstep(
      0,
      1,
      (BRIDGE.width - local) / BRIDGE.ramp,
    );
    return east + (BRIDGE.deckY - east) * t;
  }
  return BRIDGE.deckY;
}

export function groundHeightAt(x: number, z: number): number {
  let height = terrainHeightAt(x, z);
  if (onSquare(x, z)) height = Math.max(height, SQUARE_TOP);
  if (onBridge(x, z)) height = Math.max(height, bridgeHeightAt(x, z));
  for (let i = 0; i < PLATFORMS.length; i += 1) {
    if (insidePlatform(PLATFORMS[i], x, z)) {
      height = Math.max(height, PLATFORM_TOPS[i]);
    }
  }
  return height;
}

export function waterDepthAt(x: number, z: number): number {
  return WATER_LEVEL - terrainHeightAt(x, z);
}

export function isDeepWaterAt(x: number, z: number): boolean {
  if (onBridge(x, z)) return false;
  for (const platform of PLATFORMS) {
    if (insidePlatform(platform, x, z)) return false;
  }
  return terrainHeightAt(x, z) < WATER_LEVEL - WADE_DEPTH;
}

export function isShallowWaterAt(x: number, z: number): boolean {
  if (isDeepWaterAt(x, z)) return false;
  return terrainHeightAt(x, z) < WATER_LEVEL + 0.2;
}

export function terrainSlopeAt(x: number, z: number): number {
  const delta = 1;
  const dx =
    terrainHeightAt(x + delta, z) - terrainHeightAt(x - delta, z);
  const dz =
    terrainHeightAt(x, z + delta) - terrainHeightAt(x, z - delta);
  return Math.hypot(dx, dz) / (delta * 2);
}

export function isOnBridge(x: number, z: number): boolean {
  return onBridge(x, z);
}

export function platformTop(kind: PlatformDef['kind']): number[] {
  return PLATFORMS.filter((platform) => platform.kind === kind).map(
    (platform) => PLATFORM_TOPS[PLATFORMS.indexOf(platform)],
  );
}
