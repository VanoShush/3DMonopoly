import {
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  InstancedMesh,
  Mesh,
  Object3D,
  SphereGeometry,
} from 'three';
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
  RIVER,
  ROADS,
  WATER_LEVEL,
  WORLD_BOUNDS,
  type PlatformDef,
} from '../../data/world';
import {
  groundHeightAt,
  isShallowWaterAt,
  terrainHeightAt,
} from '../world/heightfield';
import { boxCollider, type Collider, type WorldPart } from '../worldTypes';
import { toonMaterial } from './materials';
import { PALETTE } from './palette';

function rngFactory(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function material(color: number): ReturnType<typeof toonMaterial> {
  return toonMaterial(color);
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
  const t =
    lengthSq === 0
      ? 0
      : Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / lengthSq));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

interface Point {
  x: number;
  z: number;
}

function distanceToRoads(x: number, z: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (const road of ROADS) {
    for (let i = 0; i < road.points.length - 1; i += 1) {
      const [ax, az] = road.points[i];
      const [bx, bz] = road.points[i + 1];
      best = Math.min(
        best,
        distanceToSegment(x, z, ax, az, bx, bz) - road.width / 2,
      );
    }
  }
  return best;
}

const VILLAGE_SITES: Array<Point & { radius: number }> = [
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

export function isOpenGround(x: number, z: number, margin = 1): boolean {
  if (
    x < WORLD_BOUNDS.minX + 3 ||
    x > WORLD_BOUNDS.maxX - 3 ||
    z < WORLD_BOUNDS.minZ + 3 ||
    z > WORLD_BOUNDS.maxZ - 3
  ) {
    return false;
  }
  const height = terrainHeightAt(x, z);
  if (height < WATER_LEVEL + 0.7) return false;
  if (x > SQUARE.x - SQUARE.width / 2 - margin && x < SQUARE.x + SQUARE.width / 2 + margin) {
    if (z > SQUARE.z - SQUARE.depth / 2 - margin && z < SQUARE.z + SQUARE.depth / 2 + margin) {
      return false;
    }
  }
  if (Math.abs(x - BRIDGE.x) <= BRIDGE.width / 2 + margin) {
    if (Math.abs(z - BRIDGE.z) <= BRIDGE.depth / 2 + margin) return false;
  }
  for (const plot of PLOT_DEFS) {
    const box = plotAabb(plot);
    if (
      x > box.minX - 1.8 - margin &&
      x < box.maxX + 1.8 + margin &&
      z > box.minZ - 1.8 - margin &&
      z < box.maxZ + 1.8 + margin
    ) {
      return false;
    }
  }
  for (const site of VILLAGE_SITES) {
    if (Math.hypot(x - site.x, z - site.z) < site.radius + margin) {
      return false;
    }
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

function createTreeInstances(
  positions: Array<{ x: number; z: number; scale: number; rotation: number }>,
): Group {
  const group = new Group();
  group.name = 'trees';
  const trunk = new InstancedMesh(
    new CylinderGeometry(0.2, 0.32, 2.4, 5),
    material(0x6a4c34),
    positions.length,
  );
  const lower = new InstancedMesh(
    new ConeGeometry(2.1, 3.9, 6),
    toonMaterial(0xffffff),
    positions.length,
  );
  const upper = new InstancedMesh(
    new ConeGeometry(1.55, 3.1, 6),
    toonMaterial(0xffffff),
    positions.length,
  );
  const foliageColors = [
    PALETTE.grassDark,
    0x5f8f4e,
    0x46713f,
    0x6ea45a,
    0x527f45,
  ];
  const dummy = new Object3D();
  positions.forEach((tree, index) => {
    const height = terrainHeightAt(tree.x, tree.z);
    for (const [mesh, y, scaleXZ] of [
      [trunk, 1.2, 0.8],
      [lower, 3.1, 1],
      [upper, 4.9, 1],
    ] as Array<[InstancedMesh, number, number]>) {
      dummy.position.set(tree.x, height + y * tree.scale, tree.z);
      dummy.rotation.set(0, tree.rotation, 0);
      dummy.scale.set(
        tree.scale * scaleXZ,
        tree.scale,
        tree.scale * scaleXZ,
      );
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    }
    const color = new Color(foliageColors[index % foliageColors.length]);
    lower.setColorAt(index, color);
    upper.setColorAt(index, color.clone().offsetHSL(0, -0.02, 0.045));
  });
  for (const mesh of [trunk, lower, upper]) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function createTrees(rng: () => number): Group {
  const trees: Array<{ x: number; z: number; scale: number; rotation: number }> = [];
  for (let attempt = 0; attempt < 5000 && trees.length < 170; attempt += 1) {
    const x = WORLD_BOUNDS.minX + 3 + rng() * (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX - 6);
    const z = WORLD_BOUNDS.minZ + 3 + rng() * (WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ - 6);
    if (!isOpenGround(x, z, 1.5)) continue;
    const central = Math.hypot(x, z + 20);
    if (central < 58 && rng() < 0.88) continue;
    if (central > 110 && rng() < 0.25) continue;
    trees.push({
      x,
      z,
      scale: 0.72 + rng() * 0.55,
      rotation: rng() * Math.PI * 2,
    });
  }
  return createTreeInstances(trees);
}

function createBushes(rng: () => number): Group {
  const group = new Group();
  group.name = 'bushes';
  const positions: Array<{
    x: number;
    z: number;
    scale: number;
    rotation: number;
  }> = [];
  for (let attempt = 0; attempt < 4000 && positions.length < 70; attempt += 1) {
    const x = WORLD_BOUNDS.minX + 3 + rng() * (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX - 6);
    const z = WORLD_BOUNDS.minZ + 3 + rng() * (WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ - 6);
    if (!isOpenGround(x, z, 0.9)) continue;
    if (Math.hypot(x, z + 20) < 42) continue;
    positions.push({
      x,
      z,
      scale: 0.55 + rng() * 0.65,
      rotation: rng() * Math.PI * 2,
    });
  }

  const geometry = new SphereGeometry(1, 7, 5);
  const lower = new InstancedMesh(
    geometry,
    toonMaterial(PALETTE.grassDark),
    positions.length,
  );
  const upper = new InstancedMesh(
    geometry,
    toonMaterial(PALETTE.grass),
    positions.length,
  );
  const dummy = new Object3D();
  positions.forEach((bush, index) => {
    const height = terrainHeightAt(bush.x, bush.z);
    dummy.position.set(bush.x, height + 0.4 * bush.scale, bush.z);
    dummy.rotation.set(0, bush.rotation, 0);
    dummy.scale.set(bush.scale, bush.scale * 0.72, bush.scale * 0.9);
    dummy.updateMatrix();
    lower.setMatrixAt(index, dummy.matrix);

    dummy.position.set(
      bush.x + 0.32 * bush.scale,
      height + 0.82 * bush.scale,
      bush.z - 0.12 * bush.scale,
    );
    dummy.scale.setScalar(bush.scale * 0.72);
    dummy.updateMatrix();
    upper.setMatrixAt(index, dummy.matrix);
  });
  for (const mesh of [lower, upper]) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function createRocks(rng: () => number): Group {
  const group = new Group();
  group.name = 'rocks';
  const positions: Array<{ x: number; z: number; scale: number; rotation: number }> = [];
  for (let attempt = 0; attempt < 2000 && positions.length < 34; attempt += 1) {
    const x = WORLD_BOUNDS.minX + 3 + rng() * (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX - 6);
    const z = WORLD_BOUNDS.minZ + 3 + rng() * (WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ - 6);
    if (!isOpenGround(x, z, 0.6)) continue;
    if (rng() < 0.65 && x > -40 && z > -30) continue;
    positions.push({
      x,
      z,
      scale: 0.45 + rng() * 1.1,
      rotation: rng() * Math.PI * 2,
    });
  }
  const mesh = new InstancedMesh(
    new DodecahedronGeometry(1, 0),
    material(0x85857a),
    positions.length,
  );
  const dummy = new Object3D();
  positions.forEach((rock, index) => {
    dummy.position.set(
      rock.x,
      terrainHeightAt(rock.x, rock.z) + rock.scale * 0.35,
      rock.z,
    );
    dummy.rotation.set(0, rock.rotation, 0);
    dummy.scale.set(rock.scale, rock.scale * 0.72, rock.scale * 0.85);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}

function createReeds(rng: () => number): Group {
  const group = new Group();
  group.name = 'reeds';
  const positions: Array<{ x: number; z: number; scale: number; rotation: number }> = [];

  for (let attempt = 0; attempt < 4000 && positions.length < 170; attempt += 1) {
    let x: number;
    let z: number;
    if (rng() < 0.5) {
      const angle = rng() * Math.PI * 2;
      const radius = 0.82 + rng() * 0.35;
      x = LAKE.x + Math.cos(angle) * LAKE.rx * radius;
      z = LAKE.z + Math.sin(angle) * LAKE.rz * radius;
    } else {
      const index = Math.floor(rng() * (RIVER.points.length - 1));
      const [ax, az] = RIVER.points[index];
      const [bx, bz] = RIVER.points[index + 1];
      const t = rng();
      const dx = bx - ax;
      const dz = bz - az;
      const length = Math.hypot(dx, dz) || 1;
      const side = rng() < 0.5 ? -1 : 1;
      const offset = RIVER.width / 2 + 0.4 + rng() * 3.4;
      x = ax + dx * t + (-dz / length) * offset * side;
      z = az + dz * t + (dx / length) * offset * side;
    }
    if (!isShallowWaterAt(x, z)) continue;
    if (x < WORLD_BOUNDS.minX + 2 || x > WORLD_BOUNDS.maxX - 2) continue;
    if (z < WORLD_BOUNDS.minZ + 2 || z > WORLD_BOUNDS.maxZ - 2) continue;
    if (Math.abs(x - BRIDGE.x) < BRIDGE.width / 2 && Math.abs(z - BRIDGE.z) < 6) continue;
    positions.push({
      x,
      z,
      scale: 0.7 + rng() * 0.8,
      rotation: rng() * Math.PI * 2,
    });
  }

  const mesh = new InstancedMesh(
    new CylinderGeometry(0.025, 0.055, 1.5, 4),
    material(0x6f854c),
    positions.length,
  );
  const dummy = new Object3D();
  positions.forEach((reed, index) => {
    dummy.position.set(
      reed.x,
      terrainHeightAt(reed.x, reed.z) + 0.75 * reed.scale,
      reed.z,
    );
    dummy.rotation.set(0, reed.rotation, 0);
    dummy.scale.setScalar(reed.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = false;
  group.add(mesh);
  return group;
}

function createFlowers(rng: () => number): Group {
  const group = new Group();
  group.name = 'flowers';
  const positions: Array<{ x: number; z: number; color: Color }> = [];
  const palette = [0xe7c96a, 0xd97b6a, 0xe7e0c4, 0xbf8fc2];
  for (let attempt = 0; attempt < 3000 && positions.length < 130; attempt += 1) {
    const x = -110 + rng() * 220;
    const z = -120 + rng() * 205;
    if (!isOpenGround(x, z, 0.4)) continue;
    if (terrainHeightAt(x, z) < WATER_LEVEL + 1.2) continue;
    positions.push({
      x,
      z,
      color: new Color(palette[Math.floor(rng() * palette.length)]),
    });
  }
  const mesh = new InstancedMesh(
    new SphereGeometry(0.11, 5, 4),
    toonMaterial(0xffffff),
    positions.length,
  );
  const dummy = new Object3D();
  positions.forEach((flower, index) => {
    dummy.position.set(
      flower.x,
      terrainHeightAt(flower.x, flower.z) + 0.16,
      flower.z,
    );
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    mesh.setColorAt(index, flower.color);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  group.add(mesh);
  return group;
}

function createLilyPads(rng: () => number): Group {
  const group = new Group();
  group.name = 'lilies';
  const padMaterial = material(0x5e7d49);
  for (let i = 0; i < 16; i += 1) {
    const angle = rng() * Math.PI * 2;
    const radius = 0.72 + rng() * 0.24;
    const x = LAKE.x + Math.cos(angle) * LAKE.rx * radius;
    const z = LAKE.z + Math.sin(angle) * LAKE.rz * radius;
    if (terrainHeightAt(x, z) > WATER_LEVEL - 0.2) continue;
    if (Math.hypot(x + 35, z - 94) < 8) continue;
    const pad = new Mesh(new CircleGeometry(0.35 + rng() * 0.4, 7), padMaterial);
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = rng() * Math.PI;
    pad.position.set(x, WATER_LEVEL + 0.025, z);
    group.add(pad);
  }
  return group;
}

function addBox(
  parent: Object3D,
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  color: number,
  rotationY = 0,
): Mesh {
  const mesh = new Mesh(new BoxGeometry(width, height, depth), material(color));
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotationY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createPlatforms(): { group: Group; colliders: Collider[] } {
  const group = new Group();
  group.name = 'platforms';
  const colliders: Collider[] = [];

  for (const platform of PLATFORMS) {
    if (platform.kind === 'dock') continue;
    const ground = terrainHeightAt(platform.x, platform.z);
    const top = groundHeightAt(platform.x, platform.z);
    if (platform.kind === 'stone') {
      const blocks = 6;
      for (let i = 0; i < blocks; i += 1) {
        const x = platform.x - platform.width / 2 + ((i + 0.5) * platform.width) / blocks;
        const h = top - terrainHeightAt(x, platform.z);
        addBox(group,
          platform.width / blocks + 0.05,
          h,
          platform.depth,
          x,
          terrainHeightAt(x, platform.z) + h / 2,
          platform.z,
          i % 2 === 0 ? 0x918c7d : 0x858072,
        );
      }
    } else if (platform.kind === 'crate') {
      const size = Math.min(platform.width, platform.depth);
      addBox(group,
        size,
        Math.max(0.5, top - ground),
        size,
        platform.x,
        ground + (top - ground) / 2,
        platform.z,
        0x987246,
      );
      addBox(group,
        size + 0.12,
        0.1,
        size + 0.12,
        platform.x,
        top + 0.03,
        platform.z,
        0x6f512f,
      );
      for (const offset of [-0.32, 0.32]) {
        addBox(group,
          0.08,
          top - ground,
          size + 0.06,
          platform.x + size * offset,
          ground + (top - ground) / 2,
          platform.z,
          0x6f512f,
        );
      }
    } else if (platform.kind === 'boulder') {
      const rock = new Mesh(
        new DodecahedronGeometry(1, 0),
        material(0x8a8b80),
      );
      rock.scale.set(platform.width / 2, top - ground + 0.4, platform.depth / 2);
      rock.position.set(platform.x, ground + (top - ground) * 0.4, platform.z);
      rock.rotation.y = platform.x * 0.2;
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    } else if (platform.kind === 'hay') {
      for (const [offsetX, offsetZ, rotation] of [
        [-0.9, 0, 0.1],
        [0.9, 0.2, -0.08],
        [0, 1.05, Math.PI / 2 + 0.1],
      ] as Array<[number, number, number]>) {
        const bale = new Mesh(
          new CylinderGeometry(0.75, 0.75, 1.7, 9),
          material(0xc4a857),
        );
        bale.rotation.x = Math.PI / 2;
        bale.rotation.z = rotation;
        bale.position.set(
          platform.x + offsetX,
          top - 0.35,
          platform.z + offsetZ,
        );
        bale.castShadow = true;
        group.add(bale);
      }
    }
    colliders.push(
      boxCollider(
        platform.x,
        platform.z,
        platform.width,
        platform.depth,
        0,
        top,
      ),
    );
  }

  return { group, colliders };
}

function createDock(): { group: Group; collider: Collider } {
  const platform = PLATFORMS.find((item) => item.kind === 'dock');
  const group = new Group();
  group.name = 'dock';
  if (!platform) return { group, collider: boxCollider(0, 0, 0, 0) };
  const top = groundHeightAt(platform.x, platform.z);
  const planks = Math.round(platform.width / 0.7);
  for (let i = 0; i < planks; i += 1) {
    const x = platform.x - platform.width / 2 + ((i + 0.5) * platform.width) / planks;
    addBox(group,
      0.64,
      0.16,
      platform.depth,
      x,
      top - 0.08,
      platform.z,
      i % 2 === 0 ? 0x9a774c : 0x8d6c44,
    );
  }
  for (const x of [
    platform.x - platform.width / 2 + 0.4,
    platform.x - platform.width / 4,
    platform.x + platform.width / 4,
    platform.x + platform.width / 2 - 0.4,
  ]) {
    for (const side of [-1, 1]) {
      const z = platform.z + side * (platform.depth / 2 - 0.4);
      addBox(group, 0.26, 3.2, 0.26, x, top - 1.7, z, 0x5f4630);
    }
  }
  return {
    group,
    collider: boxCollider(
      platform.x,
      platform.z,
      platform.width,
      platform.depth,
      0,
      top,
    ),
  };
}

function createWindmill(): { group: Group; collider: Collider; update: (dt: number) => void } {
  const group = new Group();
  group.name = 'windmill';
  const x = -112;
  const z = 20;
  const ground = terrainHeightAt(x, z);
  group.position.set(x, ground, z);

  const tower = new Mesh(
    new CylinderGeometry(1.9, 2.8, 8.2, 7),
    material(0xd9cdb0),
  );
  tower.position.y = 4.1;
  tower.castShadow = true;
  tower.receiveShadow = true;
  group.add(tower);
  const roof = new Mesh(new ConeGeometry(2.35, 2.1, 7), material(0x7a4d39));
  roof.position.y = 9.1;
  roof.castShadow = true;
  group.add(roof);
  addBox(group, 1.1, 2.0, 0.16, 0, 1.1, 2.5, 0x5c402c);
  addBox(group, 0.8, 0.7, 0.12, -1.3, 4.0, 2.15, 0x4d6570);
  addBox(group, 0.8, 0.7, 0.12, 1.3, 4.0, 2.15, 0x4d6570);

  const blades = new Group();
  blades.position.set(0, 8.1, 2.9);
  for (let i = 0; i < 4; i += 1) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const spar = addBox(arm, 0.18, 4.6, 0.12, 0, 2.7, 0, 0x6b5238);
    spar.castShadow = true;
    addBox(arm, 1.25, 2.8, 0.1, 0.55, 3.4, 0.02, 0xe7dfc9);
    blades.add(arm);
  }
  const hub = new Mesh(new SphereGeometry(0.3, 7, 5), material(0x4e3d2c));
  blades.add(hub);
  group.add(blades);

  return {
    group,
    collider: boxCollider(x, z, 5.8, 5.8),
    update: (dt: number) => {
      blades.rotation.z += dt * 0.45;
    },
  };
}

function createBoat(): { group: Group; update: (dt: number) => void } {
  const group = new Group();
  group.name = 'boat';
  const x = -49;
  const z = 101;
  group.position.set(x, WATER_LEVEL + 0.05, z);
  group.rotation.y = -0.5;
  const hull = addBox(group, 5.4, 0.65, 1.8, 0, 0.15, 0, 0x6a4b32);
  hull.geometry.translate(0, 0, 0);
  addBox(group, 4.4, 0.12, 1.2, 0, 0.48, 0, 0x8a6a47);
  addBox(group, 4.9, 0.35, 0.14, 0, 0.45, 0.9, 0x5b3f2b);
  addBox(group, 4.9, 0.35, 0.14, 0, 0.45, -0.9, 0x5b3f2b);
  addBox(group, 0.12, 2.8, 0.12, 0.6, 1.8, 0, 0x6d5136);
  const sail = addBox(group, 0.06, 2.1, 1.45, 0.72, 2.1, 0, 0xe4dcc5);
  sail.rotation.y = 0.12;
  let time = 0;
  return {
    group,
    update: (dt: number) => {
      time += dt;
      group.position.y = WATER_LEVEL + 0.05 + Math.sin(time * 0.9) * 0.06;
      group.rotation.z = Math.sin(time * 0.7) * 0.015;
    },
  };
}

function fenceLine(
  group: Group,
  start: Point,
  end: Point,
  gap = false,
): void {
  const length = Math.hypot(end.x - start.x, end.z - start.z);
  const segments = Math.max(1, Math.round(length / 2.4));
  const angle = Math.atan2(end.z - start.z, end.x - start.x);
  for (let i = 0; i < segments; i += 1) {
    if (gap && i === Math.floor(segments / 2)) continue;
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const x0 = start.x + (end.x - start.x) * t0;
    const z0 = start.z + (end.z - start.z) * t0;
    const x1 = start.x + (end.x - start.x) * t1;
    const z1 = start.z + (end.z - start.z) * t1;
    const ground0 = terrainHeightAt(x0, z0);
    const ground1 = terrainHeightAt(x1, z1);
    addBox(group, 0.12, 1.0, 0.12, x0, ground0 + 0.5, z0, 0x6e5238);
    const lengthX = Math.hypot(x1 - x0, z1 - z0);
    const rail = addBox(group,
      lengthX,
      0.1,
      0.08,
      (x0 + x1) / 2,
      (ground0 + ground1) / 2 + 0.78,
      (z0 + z1) / 2,
      0x7d5d3d,
      -angle,
    );
    rail.rotation.z = Math.atan2(ground1 - ground0, lengthX);
  }
}

function createPaddock(): Group {
  const group = new Group();
  group.name = 'paddock';
  const corners: Point[] = [
    { x: -102, z: 38 },
    { x: -82, z: 38 },
    { x: -82, z: 58 },
    { x: -102, z: 58 },
  ];
  for (let i = 0; i < corners.length; i += 1) {
    fenceLine(group, corners[i], corners[(i + 1) % corners.length], i === 0);
  }
  const sheepRng = rngFactory(117);
  for (let i = 0; i < 6; i += 1) {
    const x = -98 + sheepRng() * 13;
    const z = 42 + sheepRng() * 12;
    const ground = terrainHeightAt(x, z);
    const sheep = new Group();
    sheep.position.set(x, ground, z);
    sheep.rotation.y = sheepRng() * Math.PI * 2;
    addBox(sheep, 1.05, 0.7, 0.62, 0, 0.72, 0, 0xe8e2d0);
    addBox(sheep, 0.4, 0.4, 0.38, 0.55, 0.74, 0, 0x413a31);
    for (const [legX, legZ] of [
      [-0.35, -0.2],
      [0.35, -0.2],
      [-0.35, 0.2],
      [0.35, 0.2],
    ] as Array<[number, number]>) {
      addBox(sheep, 0.12, 0.45, 0.12, legX, 0.25, legZ, 0x40382d);
    }
    group.add(sheep);
  }
  return group;
}

function createViewpoint(): { group: Group; colliders: Collider[] } {
  const group = new Group();
  group.name = 'viewpoint';
  const x = -118;
  const z = -66;
  const ground = terrainHeightAt(x, z);
  const deck = new Mesh(new CircleGeometry(5.2, 12), material(0xa49472));
  deck.rotation.x = -Math.PI / 2;
  deck.position.set(x, ground + 0.04, z);
  deck.receiveShadow = true;
  group.add(deck);

  addBox(group, 2.4, 0.16, 0.6, x + 1.5, ground + 0.6, z + 0.4, 0x7a5a3c);
  addBox(group, 2.4, 0.55, 0.14, x + 1.5, ground + 0.92, z + 0.1, 0x7a5a3c);
  for (const side of [-0.9, 0.9]) {
    addBox(group, 0.14, 0.6, 0.55, x + 1.5 + side, ground + 0.3, z + 0.4, 0x4c4b42);
  }

  const railing: Collider[] = [];
  for (let i = 0; i <= 4; i += 1) {
    const px = x - 1.8 + i * 0.9;
    const pz = z + 3.8;
    addBox(group, 0.1, 1.1, 0.1, px, ground + 0.55, pz, 0x6d5136);
  }
  addBox(group, 3.7, 0.1, 0.1, x, ground + 1.0, z + 3.8, 0x7b5c3c);
  railing.push(boxCollider(x, z + 3.8, 3.8, 0.25));
  return { group, colliders: railing };
}

function createSignpost(): Group {
  const group = new Group();
  group.name = 'signpost';
  const x = 2;
  const z = -138;
  const ground = terrainHeightAt(x, z);
  for (const side of [-1.2, 1.2]) {
    addBox(group, 0.16, 2.8, 0.16, x + side, ground + 1.4, z, 0x60462f);
  }
  addBox(group, 3.1, 0.9, 0.16, x, ground + 2.1, z, 0x7f6040);
  addBox(group, 2.7, 0.6, 0.05, x, ground + 2.1, z + 0.1, 0xe7dcc2);
  return group;
}

export function createNature(): WorldPart {
  const group = new Group();
  group.name = 'nature';
  const rng = rngFactory(202603);
  const colliders: Collider[] = [];
  const updates: Array<(dt: number) => void> = [];

  group.add(createTrees(rng));
  group.add(createBushes(rng));
  group.add(createRocks(rng));
  group.add(createReeds(rng));
  group.add(createFlowers(rng));
  group.add(createLilyPads(rng));

  const platforms = createPlatforms();
  group.add(platforms.group);
  colliders.push(...platforms.colliders);

  const dock = createDock();
  group.add(dock.group);
  colliders.push(dock.collider);

  const windmill = createWindmill();
  group.add(windmill.group);
  colliders.push(windmill.collider);
  updates.push(windmill.update);

  const boat = createBoat();
  group.add(boat.group);
  updates.push(boat.update);

  group.add(createPaddock());

  const viewpoint = createViewpoint();
  group.add(viewpoint.group);
  colliders.push(...viewpoint.colliders);

  group.add(createSignpost());

  return {
    group,
    colliders,
    update: (dt: number) => {
      for (const update of updates) update(dt);
    },
    setDensity: (ratio: number) => {
      group.traverse((child) => {
        if (!(child instanceof InstancedMesh)) return;
        const base = child.userData.baseCount ?? child.count;
        child.userData.baseCount = base;
        child.count = Math.max(
          1,
          Math.min(
            child.instanceMatrix.count,
            Math.floor(base * ratio),
          ),
        );
      });
    },
  };
}
