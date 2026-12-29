import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { MOUNTAIN_PEAKS, type MountainPeak } from '../../data/world';
import { terrainHeightAt } from '../world/heightfield';
import type { WorldPart } from '../worldTypes';
import { rngFactory } from '../world/placement';

type PaletteName = 'near' | 'mid' | 'far';

interface Palette {
  green: Color;
  low: Color;
  mid: Color;
  high: Color;
  snow: Color;
}

const PALETTES: Record<PaletteName, Palette> = {
  near: {
    green: new Color(0x4f7049),
    low: new Color(0x5d7a52),
    mid: new Color(0x727c66),
    high: new Color(0x8f9486),
    snow: new Color(0xdfe7e1),
  },
  mid: {
    green: new Color(0x4c6247),
    low: new Color(0x596354),
    mid: new Color(0x73776a),
    high: new Color(0x989b90),
    snow: new Color(0xe8edea),
  },
  far: {
    green: new Color(0x8ea3b3),
    low: new Color(0x9db1c1),
    mid: new Color(0xb2c4d1),
    high: new Color(0xcfdde6),
    snow: new Color(0xeff5f8),
  },
};

export interface RidgeStage {
  x: number;
  z: number;
  radius: number;
  height: number;
  snow: boolean;
  palette: PaletteName;
  detail: number;
  seed: number;
}

const SUB_RIDGES = [
  { angle: 0.35, dist: 0.3, height: 0.78, radius: 0.62 },
  { angle: 1.9, dist: 0.34, height: 0.66, radius: 0.58 },
  { angle: 3.35, dist: 0.24, height: 0.9, radius: 0.56 },
  { angle: 4.7, dist: 0.38, height: 0.55, radius: 0.52 },
];

const NEAR_HILLS: Array<[number, number, number, number]> = [
  [-118, -122, 34, 13],
  [-60, -160, 42, 16],
  [40, -168, 46, 18],
  [122, -124, 36, 14],
  [140, -20, 34, 12],
  [124, 96, 40, 15],
  [30, 150, 46, 17],
  [-92, 142, 38, 14],
  [-154, 40, 36, 13],
  [-150, -46, 32, 12],
];

const FAR_PEAKS: Array<[number, number, number, number]> = [
  [-260, -190, 92, 128],
  [-110, -290, 98, 138],
  [70, -300, 104, 146],
  [250, -210, 94, 132],
  [318, -20, 90, 122],
  [280, 200, 100, 136],
  [90, 310, 108, 142],
  [-130, 300, 96, 130],
  [-300, 120, 88, 118],
  [-330, -60, 90, 124],
];

export const MOUNTAIN_STAGES: RidgeStage[] = [
  ...NEAR_HILLS.map(([x, z, radius, height], index) => ({
    x, z, radius, height,
    snow: false,
    palette: 'near' as const,
    detail: 16,
    seed: 11 + index * 1.37,
  })),
  ...MOUNTAIN_PEAKS.map((peak: MountainPeak, index) => ({
    x: peak.x,
    z: peak.z,
    radius: peak.radius,
    height: peak.height,
    snow: peak.snow,
    palette: 'mid' as const,
    detail: 30,
    seed: 31 + index * 1.71,
  })),
  ...FAR_PEAKS.map(([x, z, radius, height], index) => ({
    x, z, radius, height,
    snow: true,
    palette: 'far' as const,
    detail: 12,
    seed: 71 + index * 2.13,
  })),
];

function ridgedNoise(x: number, z: number, seed: number): number {
  let sum = 0;
  let amplitude = 0.55;
  let fx = 0.055;
  let fz = 0.048;
  for (let octave = 0; octave < 4; octave += 1) {
    const wave = Math.abs(
      Math.sin(x * fx + seed * 1.3 + octave * 2.1) +
        Math.sin(z * fz - seed * 0.7 + octave * 1.7) * 0.6,
    );
    sum += (1 - Math.min(1, wave * 0.55)) * amplitude;
    fx *= 2.03;
    fz *= 1.97;
    amplitude *= 0.5;
  }
  return sum;
}

function lobe(angle: number, seed: number): number {
  return (
    0.82 +
    Math.sin(angle * 3 + seed) * 0.12 +
    Math.sin(angle * 5 - seed * 1.3) * 0.07 +
    Math.sin(angle * 2 + seed * 0.6) * 0.06
  );
}

export function ridgeHeightAt(x: number, z: number, stage: RidgeStage): number {
  let height = 0;
  const pieces = [
    { angle: 0, dist: 0, height: 1, radius: 1 },
    ...SUB_RIDGES,
  ];
  for (const piece of pieces) {
    const px = stage.x + Math.cos(piece.angle + stage.seed) * stage.radius * piece.dist;
    const pz = stage.z + Math.sin(piece.angle + stage.seed) * stage.radius * piece.dist;
    const dx = x - px;
    const dz = z - pz;
    const d = Math.hypot(dx, dz);
    const angle = Math.atan2(dz, dx);
    const limit = stage.radius * piece.radius * 1.12 * lobe(angle, stage.seed + piece.angle);
    if (d >= limit) continue;
    const t = d / limit;
    const profile = Math.pow(1 - t, 1.28);
    height = Math.max(height, stage.height * piece.height * profile);
  }
  if (height <= 0) return 0;
  const rough = ridgedNoise(x, z, stage.seed);
  height *= 0.8 + rough * 0.3;
  const band = Math.max(0.4, stage.height * 0.085);
  const terraced = Math.round(height / band) * band;
  height = height * 0.74 + terraced * 0.26;
  const saddleSeed = Math.sin(stage.seed * 2.7 + Math.atan2(z - stage.z, x - stage.x) * 4) * 5;
  return Math.max(0, height - Math.max(0, saddleSeed) * stage.height * 0.006);
}

/** Границы меша террейна: за ними terrainHeightAt() клампится к краю. */
const TERRAIN_BOUNDS = { minX: -180, maxX: 180, minZ: -210, maxZ: 170 };

export interface StagePlacement {
  /** Нижняя точка профиля горы в мировых координатах. */
  baseY: number;
  /** Вертикальный масштаб профиля: сохраняет вершину на прежней высоте. */
  lift: number;
}

function stageFootprint(stage: RidgeStage): number {
  // Активный след гребня с запасом на лопасти lobe() и суб-гребни.
  return stage.radius * 1.25;
}

export function stagePlacement(stage: RidgeStage): StagePlacement {
  const terrainBaseY = terrainHeightAt(stage.x, stage.z) - 2;
  const footprint = stageFootprint(stage);
  const outsideTerrain =
    stage.x - footprint < TERRAIN_BOUNDS.minX ||
    stage.x + footprint > TERRAIN_BOUNDS.maxX ||
    stage.z - footprint < TERRAIN_BOUNDS.minZ ||
    stage.z + footprint > TERRAIN_BOUNDS.maxZ;
  if (!outsideTerrain) {
    return { baseY: terrainBaseY, lift: 1 };
  }
  // Дальние пики стоят за краем меша террейна: там terrainHeightAt() возвращает
  // высоту кромки, и основание горы «висит» в воздухе. Опускаем подошву ниже
  // уровня воды и поднимаем профиль, чтобы вершина осталась на месте.
  const baseY = -12;
  const originalTop = terrainBaseY + stage.height;
  return {
    baseY,
    lift: Math.max(1, (originalTop - baseY) / stage.height),
  };
}

function ridgeVertexColor(
  stage: RidgeStage,
  x: number,
  z: number,
  height: number,
  target: Color,
): void {
  const pal = PALETTES[stage.palette];
  const t = Math.min(1, Math.max(0, height / stage.height));
  const snowLine = 0.62 + (ridgedNoise(x * 0.7, z * 0.7, stage.seed + 4) - 0.5) * 0.17;
  if (stage.snow && t > snowLine) {
    target.copy(pal.snow);
  } else if (t > 0.66) {
    target.copy(pal.high);
    if (stage.snow) {
      target.lerp(pal.snow, Math.max(0, (t - 0.78) / 0.22) * 0.55);
    }
  } else if (t > 0.4) {
    target.copy(pal.mid).lerp(pal.high, (t - 0.4) / 0.26);
  } else if (t > 0.14) {
    target.copy(pal.low).lerp(pal.mid, (t - 0.14) / 0.26);
  } else {
    target.copy(pal.green).lerp(pal.low, t / 0.14);
  }
  const variation = 0.92 + ridgedNoise(x * 2.1, z * 2.1, stage.seed + 9) * 0.16;
  target.multiplyScalar(variation);
}

function ridgeGeometry(stage: RidgeStage): BufferGeometry {
  const span = stage.radius * 1.32;
  const seg = stage.detail;
  const step = (span * 2) / seg;
  const placement = stagePlacement(stage);
  const grid: Array<{ x: number; z: number; h: number }> = [];
  for (let iz = 0; iz <= seg; iz += 1) {
    for (let ix = 0; ix <= seg; ix += 1) {
      const x = stage.x - span + ix * step;
      const z = stage.z - span + iz * step;
      grid.push({ x, z, h: ridgeHeightAt(x, z, stage) });
    }
  }
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new Color();
  const pushVertex = (v: { x: number; z: number; h: number }): void => {
    positions.push(v.x, placement.baseY + v.h * placement.lift, v.z);
    ridgeVertexColor(stage, v.x, v.z, v.h, color);
    colors.push(color.r, color.g, color.b);
  };
  const at = (ix: number, iz: number) => grid[iz * (seg + 1) + ix];
  for (let iz = 0; iz < seg; iz += 1) {
    for (let ix = 0; ix < seg; ix += 1) {
      const a = at(ix, iz);
      const b = at(ix + 1, iz);
      const c = at(ix, iz + 1);
      const d = at(ix + 1, iz + 1);
      if (Math.max(a.h, b.h, c.h, d.h) < 0.25) continue;
      if (Math.max(a.h, b.h, c.h) >= 0.02) {
        pushVertex(a); pushVertex(c); pushVertex(b);
      }
      if (Math.max(b.h, c.h, d.h) >= 0.02) {
        pushVertex(b); pushVertex(c); pushVertex(d);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function pyramidPart(
  positions: number[],
  colors: number[],
  radius: number,
  baseY: number,
  height: number,
  color: Color,
): void {
  const sides = 6;
  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = Math.cos(a0) * radius;
    const z0 = Math.sin(a0) * radius;
    const x1 = Math.cos(a1) * radius;
    const z1 = Math.sin(a1) * radius;
    positions.push(x0, baseY, z0, x1, baseY, z1, 0, baseY + height, 0);
    for (let k = 0; k < 3; k += 1) colors.push(color.r, color.g, color.b);
  }
}

function coniferGeometry(): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const dark = new Color(0x355f43);
  const light = new Color(0x447451);
  pyramidPart(positions, colors, 1.0, 0.2, 2.1, dark);
  pyramidPart(positions, colors, 0.74, 1.25, 1.9, light);
  pyramidPart(positions, colors, 0.48, 2.25, 1.6, dark);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function broadleafGeometry(): BufferGeometry {
  const geometry = new IcosahedronGeometry(1, 0).toNonIndexed();
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const green = new Color(0x4f7f4a);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = green.r;
    colors[i * 3 + 1] = green.g;
    colors[i * 3 + 2] = green.b;
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.scale(1.35, 1.1, 1.35);
  geometry.computeVertexNormals();
  return geometry;
}

function addGrove(
  group: Group,
  stages: RidgeStage[],
  material: MeshStandardMaterial,
): void {
  const random = rngFactory(0x470e5);
  const conifers: Matrix4[] = [];
  const broadleaf: Matrix4[] = [];
  for (const stage of stages) {
    const placement = stagePlacement(stage);
    for (let tree = 0; tree < 26; tree += 1) {
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const angle = random() * Math.PI * 2;
        const radius = Math.sqrt(random()) * stage.radius * 0.92;
        const x = stage.x + Math.cos(angle) * radius;
        const z = stage.z + Math.sin(angle) * radius;
        const h = ridgeHeightAt(x, z, stage);
        if (h < stage.height * 0.08 || h > stage.height * 0.62) continue;
        const scale = 0.8 + random() * 0.75;
        const matrix = new Matrix4().compose(
          new Vector3(x, placement.baseY + h * placement.lift, z),
          new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), random() * Math.PI * 2),
          new Vector3(scale, scale, scale),
        );
        if (random() < 0.72) conifers.push(matrix);
        else broadleaf.push(matrix);
        break;
      }
    }
  }
  const makeInstances = (
    geometry: BufferGeometry,
    matrices: Matrix4[],
    name: string,
  ): void => {
    if (matrices.length === 0) {
      geometry.dispose();
      return;
    }
    const mesh = new InstancedMesh(geometry, material, matrices.length);
    mesh.name = name;
    for (let i = 0; i < matrices.length; i += 1) mesh.setMatrixAt(i, matrices[i]);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    group.add(mesh);
  };
  makeInstances(coniferGeometry(), conifers, 'hill-conifers');
  makeInstances(broadleafGeometry(), broadleaf, 'hill-broadleaf');
}

export function createMountains(): WorldPart {
  const group = new Group();
  group.name = 'mountains';
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    flatShading: true,
  });
  for (const stage of MOUNTAIN_STAGES) {
    const mesh = new Mesh(ridgeGeometry(stage), material);
    mesh.name = `ridge-${stage.palette}`;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
  }
  addGrove(
    group,
    MOUNTAIN_STAGES.filter((stage) => stage.palette === 'near'),
    material,
  );
  return { group, colliders: [] };
}
