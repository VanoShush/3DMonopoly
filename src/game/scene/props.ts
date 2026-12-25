import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldAssetLibrary } from '../assets/worldAssets';
import { terrainHeightAt } from '../world/heightfield';
import { toonMaterial } from './materials';
import { PALETTE } from './palette';

type PropGeometry =
  | BoxGeometry
  | CylinderGeometry
  | SphereGeometry
  | RoundedBoxGeometry;

function add(
  parent: Group,
  geometry: PropGeometry,
  color: number,
  x = 0,
  y = 0,
  z = 0,
): Mesh {
  const mesh = new Mesh(geometry, toonMaterial(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function createBarrel(): Group {
  const group = new Group();
  add(
    group,
    new CylinderGeometry(0.38, 0.38, 0.9, 10),
    PALETTE.wood,
    0,
    0.45,
    0,
  );
  add(
    group,
    new CylinderGeometry(0.4, 0.4, 0.08, 10),
    PALETTE.woodDark,
    0,
    0.18,
    0,
  );
  add(
    group,
    new CylinderGeometry(0.4, 0.4, 0.08, 10),
    PALETTE.woodDark,
    0,
    0.72,
    0,
  );
  return group;
}

export function createCrate(): Group {
  const group = new Group();
  add(
    group,
    new RoundedBoxGeometry(0.8, 0.8, 0.8, 2, 0.06),
    PALETTE.wood,
    0,
    0.4,
    0,
  );
  add(group, new BoxGeometry(0.84, 0.08, 0.84), PALETTE.woodDark, 0, 0.4, 0);
  return group;
}

export function createBench(): Group {
  const group = new Group();
  add(
    group,
    new RoundedBoxGeometry(1.8, 0.12, 0.5, 2, 0.05),
    PALETTE.wood,
    0,
    0.55,
    0,
  );
  add(
    group,
    new RoundedBoxGeometry(1.8, 0.12, 0.4, 2, 0.05),
    PALETTE.wood,
    0,
    0.9,
    -0.2,
  );
  for (const x of [-0.7, 0.7]) {
    add(group, new BoxGeometry(0.1, 0.55, 0.45), PALETTE.woodDark, x, 0.28, 0);
  }
  return group;
}

export function createFlowerBed(): Group {
  const group = new Group();
  add(
    group,
    new RoundedBoxGeometry(1.6, 0.3, 0.9, 2, 0.08),
    PALETTE.woodDark,
    0,
    0.15,
    0,
  );
  for (let i = 0; i < 7; i += 1) {
    const x = -0.6 + i * 0.2;
    add(
      group,
      new SphereGeometry(0.12, 6, 5),
      i % 2 ? PALETTE.coral : PALETTE.mustard,
      x,
      0.4,
      0,
    );
  }
  return group;
}

export function createMarketStall(): Group {
  const group = new Group();
  add(
    group,
    new RoundedBoxGeometry(2.4, 0.8, 1.2, 2, 0.08),
    PALETTE.wood,
    0,
    0.4,
    0,
  );
  add(group, new BoxGeometry(2.6, 0.12, 1.4), PALETTE.teal, 0, 0.84, 0);
  for (const x of [-1, 1]) {
    add(
      group,
      new BoxGeometry(0.1, 1.8, 0.1),
      PALETTE.woodDark,
      x,
      1.7,
      -0.5,
    );
  }
  add(group, new BoxGeometry(2.6, 0.14, 1.4), PALETTE.coral, 0, 2.6, 0);
  return group;
}

export function createCart(): Group {
  const group = new Group();
  add(
    group,
    new RoundedBoxGeometry(1.8, 0.5, 1, 2, 0.06),
    PALETTE.wood,
    0,
    0.65,
    0,
  );
  for (const z of [-0.42, 0.42]) {
    const wheel = add(
      group,
      new CylinderGeometry(0.32, 0.32, 0.12, 10),
      PALETTE.woodDark,
      -0.5,
      0.32,
      z,
    );
    wheel.rotation.x = Math.PI / 2;
  }
  add(group, new BoxGeometry(0.1, 0.1, 1.2), PALETTE.woodDark, 0.9, 0.9, 0);
  return group;
}

export function createHaystack(): Group {
  const group = new Group();
  add(
    group,
    new SphereGeometry(0.8, 8, 6),
    PALETTE.mustard,
    0,
    0.7,
    0,
  ).scale.set(1.2, 0.8, 1.1);
  return group;
}

export function createPottedPlant(): Group {
  const group = new Group();
  add(
    group,
    new CylinderGeometry(0.22, 0.16, 0.35, 8),
    PALETTE.coral,
    0,
    0.18,
    0,
  );
  add(group, new SphereGeometry(0.32, 7, 6), PALETTE.grassDark, 0, 0.55, 0);
  return group;
}

export function createBush(): Group {
  const group = new Group();
  for (const [x, y, z, size] of [
    [-0.35, 0.4, 0, 0.5],
    [0.3, 0.5, 0.1, 0.6],
    [0, 0.75, -0.1, 0.45],
  ] as Array<[number, number, number, number]>) {
    add(group, new SphereGeometry(size, 7, 5), PALETTE.grassDark, x, y, z);
  }
  return group;
}

export function createFence(length = 4): Group {
  const group = new Group();
  for (let x = -length / 2; x <= length / 2; x += 0.8) {
    add(group, new BoxGeometry(0.08, 0.7, 0.08), PALETTE.woodDark, x, 0.35, 0);
  }
  add(group, new BoxGeometry(length, 0.08, 0.06), PALETTE.wood, 0, 0.5, 0);
  return group;
}

export interface TemplatePlacement {
  templateId: string;
  x: number;
  z: number;
  y?: number;
  rotation?: number;
  scale?: number;
}

export function buildTemplateBatch(
  assets: WorldAssetLibrary | undefined,
  items: TemplatePlacement[],
): Group {
  const group = new Group();
  group.name = 'template-batch';
  if (!assets || items.length === 0) return group;
  const buckets = new Map<'kaykit' | 'kenney', BufferGeometry[]>();
  for (const item of items) {
    const template = assets.templates.get(item.templateId);
    if (!template) continue;
    const s = item.scale ?? 1;
    const matrix = new Matrix4().compose(
      new Vector3(item.x, item.y ?? terrainHeightAt(item.x, item.z), item.z),
      new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), item.rotation ?? 0),
      new Vector3(s, s, s),
    );
    const g = template.geometry.clone().applyMatrix4(matrix);
    const list = buckets.get(template.materialKind) ?? [];
    list.push(g);
    buckets.set(template.materialKind, list);
  }
  for (const [kind, list] of buckets) {
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new Mesh(
      merged,
      kind === 'kaykit' ? assets.kaykitMaterial : assets.kenneyMaterial,
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export function buildFenceRun(
  assets: WorldAssetLibrary | undefined,
  corners: Array<{ x: number; z: number }>,
  withGate = false,
): Group {
  if (!assets) return new Group();
  const items: TemplatePlacement[] = [];
  for (let i = 0; i < corners.length - 1; i += 1) {
    const start = corners[i];
    const end = corners[i + 1];
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.2) continue;
    const pieces = Math.max(1, Math.round(length / 2.6));
    const rotation = Math.atan2(-dz, dx);
    const gateIndex = withGate && i === 0 ? Math.floor(pieces / 2) : -1;
    for (let piece = 0; piece < pieces; piece += 1) {
      const t = (piece + 0.5) / pieces;
      const x = start.x + dx * t;
      const z = start.z + dz * t;
      const pieceLength = length / pieces;
      const templateId = piece === gateIndex
        ? 'fence_gate'
        : piece % 4 === 3
          ? 'fence_simple'
          : 'fence_planks';
      items.push({
        templateId,
        x,
        z,
        rotation,
        scale: pieceLength / 2.8,
      });
    }
  }
  for (let i = 0; i < corners.length - 1; i += 1) {
    const corner = corners[i];
    const next = corners[i + 1];
    const rotation = Math.atan2(-(next.z - corner.z), next.x - corner.x);
    items.push({ templateId: 'fence_corner', x: corner.x, z: corner.z, rotation, scale: 0.8 });
  }
  return buildTemplateBatch(assets, items);
}

export function createLaundryLine(length = 4.5): Group {
  const group = new Group();
  group.name = 'laundry';
  const postHeight = 2.3;
  for (const side of [-1, 1]) {
    const post = add(
      group,
      new CylinderGeometry(0.07, 0.09, postHeight, 6),
      PALETTE.woodDark,
      (side * length) / 2,
      postHeight / 2,
      0,
    );
    post.castShadow = true;
  }
  add(
    group,
    new BoxGeometry(length, 0.03, 0.03),
    PALETTE.wood,
    0,
    postHeight - 0.12,
    0,
  );
  const clothes = [PALETTE.wallWhite, PALETTE.coral, PALETTE.mustard, PALETTE.teal, PALETTE.wall];
  const count = 5;
  for (let i = 0; i < count; i += 1) {
    const t = (i + 0.5) / count;
    const width = 0.62;
    const height = i % 2 === 0 ? 0.85 : 0.65;
    const cloth = new Mesh(
      new PlaneGeometry(width, height),
      toonMaterial(clothes[i % clothes.length], { side: DoubleSide }),
    );
    cloth.position.set(
      -length / 2 + length * t,
      postHeight - 0.2 - height / 2,
      0.03,
    );
    cloth.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.08;
    cloth.castShadow = true;
    group.add(cloth);
  }
  return group;
}

export function createGarland(length = 10, flags = 14): Group {
  const group = new Group();
  group.name = 'garland';
  const rope = add(
    group,
    new CylinderGeometry(0.02, 0.02, length, 4),
    PALETTE.woodDark,
    0,
    0,
    0,
  );
  rope.rotation.z = Math.PI / 2;
  const colors = [PALETTE.coral, PALETTE.mustard, PALETTE.teal, PALETTE.wallWhite, PALETTE.roof];
  for (let i = 0; i < flags; i += 1) {
    const t = (i + 0.5) / flags;
    const x = -length / 2 + length * t;
    const sag = -Math.sin(Math.PI * t) * 0.28;
    const flag = new Mesh(
      new PlaneGeometry(0.24, 0.32),
      toonMaterial(colors[i % colors.length], { side: DoubleSide }),
    );
    flag.position.set(x, sag - 0.18, 0.01);
    flag.rotation.z = Math.sin(Math.PI * t) * 0.12;
    group.add(flag);
  }
  return group;
}

export function createSackPile(): Group {
  const group = new Group();
  group.name = 'sacks';
  const spots: Array<[number, number, number, number]> = [
    [0, 0.34, 0, 1],
    [0.62, 0.3, 0.18, 0.9],
    [0.28, 0.3, 0.55, 0.85],
    [0.3, 0.82, 0.18, 0.8],
  ];
  for (const [x, y, z, s] of spots) {
    const sack = add(group, new SphereGeometry(0.42, 7, 5), 0xd9c39a, x, y, z);
    sack.scale.set(s * 1.05, s * 0.92, s * 0.9);
  }
  add(group, new CylinderGeometry(0.16, 0.2, 0.1, 6), PALETTE.woodDark, 0.3, 1.14, 0.18);
  return group;
}

export function createCampfire(): Group {
  const group = new Group();
  group.name = 'campfire';
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2;
    const stone = add(
      group,
      new SphereGeometry(0.16, 5, 4),
      PALETTE.stoneDark,
      Math.cos(angle) * 0.55,
      0.1,
      Math.sin(angle) * 0.55,
    );
    stone.scale.y = 0.7;
  }
  for (let i = 0; i < 3; i += 1) {
    const log = add(group, new CylinderGeometry(0.1, 0.1, 0.8, 6), PALETTE.woodDark, 0, 0.14, 0);
    log.rotation.z = Math.PI / 2.3;
    log.rotation.y = (i / 3) * Math.PI;
  }
  const ember = add(group, new SphereGeometry(0.22, 6, 4), 0xff8a3d, 0, 0.2, 0);
  ember.scale.y = 0.5;
  return group;
}

export function createBasket(): Group {
  const group = new Group();
  const body = add(group, new CylinderGeometry(0.3, 0.23, 0.32, 8, 1, true), PALETTE.wood, 0, 0.16, 0);
  const material = body.material as ReturnType<typeof toonMaterial>;
  material.side = DoubleSide;
  add(group, new CylinderGeometry(0.23, 0.23, 0.04, 8), PALETTE.woodDark, 0, 0.02, 0);
  const handle = new Mesh(
    new SphereGeometry(0.32, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
    toonMaterial(PALETTE.woodDark),
  );
  handle.scale.set(1, 0.7, 0.25);
  handle.position.y = 0.3;
  group.add(handle);
  return group;
}
