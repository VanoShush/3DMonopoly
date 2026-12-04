import {
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Vector3,
} from 'three';
import type { WorldPart } from '../worldTypes';
import { boxCollider } from '../worldTypes';

const GRASS = 0x78965c;
const GRASS_LIGHT = 0x88a56a;
const ROAD = 0x8a8377;
const STONE = 0xb9aa8d;

function plane(
  width: number,
  depth: number,
  x: number,
  z: number,
  color: number,
  y = 0.01,
): Mesh {
  const mesh = new Mesh(
    new PlaneGeometry(width, depth),
    new MeshStandardMaterial({ color, roughness: 1 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  return mesh;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function createFence(group: Group): void {
  const postsPositions: Array<[number, number]> = [];
  const segments: Array<{ x: number; z: number; rotation: number }> = [];
  const minX = -100;
  const maxX = 100;
  const minZ = -125;
  const maxZ = 85;

  for (let x = minX; x <= maxX; x += 10) {
    postsPositions.push([x, minZ], [x, maxZ]);
  }
  for (let z = minZ; z <= maxZ; z += 10) {
    postsPositions.push([minX, z], [maxX, z]);
  }
  for (let x = minX + 5; x < maxX; x += 10) {
    segments.push({ x, z: minZ, rotation: 0 });
    segments.push({ x, z: maxZ, rotation: 0 });
  }
  for (let z = minZ + 5; z < maxZ; z += 10) {
    segments.push({ x: minX, z, rotation: Math.PI / 2 });
    segments.push({ x: maxX, z, rotation: Math.PI / 2 });
  }

  const postGeometry = new CylinderGeometry(0.13, 0.17, 2.1, 6);
  const postMaterial = new MeshStandardMaterial({ color: 0x6b5138, roughness: 1 });
  const posts = new InstancedMesh(postGeometry, postMaterial, postsPositions.length);
  const dummy = new Object3D();
  postsPositions.forEach(([x, z], index) => {
    dummy.position.set(x, 1.05, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    posts.setMatrixAt(index, dummy.matrix);
  });
  posts.castShadow = true;
  posts.receiveShadow = true;
  group.add(posts);

  const railGeometry = new BoxGeometry(10, 0.12, 0.09);
  const railMaterial = new MeshStandardMaterial({ color: 0x806247, roughness: 1 });
  const rails = new InstancedMesh(railGeometry, railMaterial, segments.length * 2);
  let railIndex = 0;
  for (const segment of segments) {
    for (const y of [0.7, 1.45]) {
      dummy.position.set(segment.x, y, segment.z);
      dummy.rotation.set(0, segment.rotation, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rails.setMatrixAt(railIndex, dummy.matrix);
      railIndex += 1;
    }
  }
  rails.castShadow = true;
  group.add(rails);
}

function createTrees(group: Group): void {
  const random = mulberry32(104729);
  const positions: Array<{ x: number; z: number; scale: number; tint: number }> = [];

  const manual: Array<[number, number, number]> = [
    [-92, -116, 1.25],
    [92, -116, 1.1],
    [-92, 76, 1.2],
    [92, 76, 0.95],
    [-90, -54, 0.9],
    [-90, 8, 1.05],
    [-91, 47, 0.9],
    [91, -35, 1.0],
    [90, 29, 1.1],
  ];
  for (const [x, z, scale] of manual) {
    positions.push({ x, z, scale, tint: random() });
  }

  let attempts = 0;
  while (positions.length < 180 && attempts < 900) {
    attempts += 1;
    const x = -175 + random() * 350;
    const z = -200 + random() * 360;
    const insideFence = x > -108 && x < 108 && z > -133 && z < 93;
    if (insideFence) continue;
    if (x > -115 && x < 115 && z > -140 && z < 100) continue;
    positions.push({
      x,
      z,
      scale: 0.65 + random() * 0.8,
      tint: random(),
    });
  }

  const dummy = new Object3D();
  const trunkMaterial = new MeshStandardMaterial({ color: 0x6a4b32, roughness: 1 });
  const foliageMaterial = new MeshStandardMaterial({
    color: 0x436b3d,
    roughness: 1,
    flatShading: true,
  });
  const foliageLightMaterial = new MeshStandardMaterial({
    color: 0x5d8249,
    roughness: 1,
    flatShading: true,
  });
  const trunks = new InstancedMesh(
    new CylinderGeometry(0.22, 0.4, 2.3, 6),
    trunkMaterial,
    positions.length,
  );
  const foliage = new InstancedMesh(
    new IcosahedronGeometry(1.75, 0),
    foliageMaterial,
    positions.length,
  );
  const tops = new InstancedMesh(
    new IcosahedronGeometry(1.2, 0),
    foliageLightMaterial,
    positions.length,
  );

  positions.forEach((tree, index) => {
    const height = 2.3 * tree.scale;
    dummy.position.set(tree.x, height / 2, tree.z);
    dummy.rotation.set(0, tree.tint * Math.PI * 2, 0);
    dummy.scale.set(tree.scale, tree.scale, tree.scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(index, dummy.matrix);

    dummy.position.set(tree.x, height + 1.0 * tree.scale, tree.z);
    dummy.rotation.set(tree.tint * 0.4, tree.tint * 3.1, 0);
    dummy.scale.set(tree.scale, tree.scale * 1.15, tree.scale);
    dummy.updateMatrix();
    foliage.setMatrixAt(index, dummy.matrix);

    dummy.position.set(
      tree.x + (tree.tint - 0.5) * 0.9,
      height + 2.1 * tree.scale,
      tree.z + (tree.tint - 0.5) * 0.6,
    );
    dummy.rotation.set(0, tree.tint * 5.0, 0);
    dummy.scale.set(tree.scale * 0.85, tree.scale * 0.9, tree.scale * 0.85);
    dummy.updateMatrix();
    tops.setMatrixAt(index, dummy.matrix);
  });

  trunks.castShadow = true;
  foliage.castShadow = true;
  tops.castShadow = true;
  foliage.receiveShadow = true;
  group.add(trunks, foliage, tops);

  const bushMaterial = new MeshStandardMaterial({
    color: 0x5d7e46,
    roughness: 1,
    flatShading: true,
  });
  const bushes = new InstancedMesh(new IcosahedronGeometry(0.7, 0), bushMaterial, 90);
  for (let i = 0; i < 90; i += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 112 + random() * 36;
    const x = Math.cos(angle) * radius;
    const z = -20 + Math.sin(angle) * radius * 0.85;
    const scale = 0.55 + random() * 0.85;
    dummy.position.set(x, 0.4 * scale, z);
    dummy.rotation.set(0, random() * Math.PI, 0);
    dummy.scale.set(scale, scale * 0.8, scale);
    dummy.updateMatrix();
    bushes.setMatrixAt(i, dummy.matrix);
  }
  bushes.castShadow = true;
  group.add(bushes);

  const rocks = new InstancedMesh(
    new DodecahedronGeometry(0.65, 0),
    new MeshStandardMaterial({ color: 0x86827b, roughness: 1, flatShading: true }),
    34,
  );
  for (let i = 0; i < 34; i += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 118 + random() * 40;
    const scale = 0.6 + random() * 1.2;
    dummy.position.set(
      Math.cos(angle) * radius,
      0.25 * scale,
      -20 + Math.sin(angle) * radius * 0.8,
    );
    dummy.rotation.set(random() * 2, random() * 3, random() * 2);
    dummy.scale.set(scale, scale * 0.65, scale);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  group.add(rocks);
}

function createHills(group: Group): void {
  const hills = [
    { x: -190, z: 30, scale: 48, color: 0x5f7b4d },
    { x: 195, z: -70, scale: 56, color: 0x547049 },
    { x: 150, z: 150, scale: 44, color: 0x6c8858 },
    { x: -160, z: -150, scale: 52, color: 0x58744b },
    { x: 20, z: 190, scale: 58, color: 0x5d7a4e },
  ];
  for (const hill of hills) {
    const mesh = new Mesh(
      new IcosahedronGeometry(hill.scale, 1),
      new MeshStandardMaterial({
        color: hill.color,
        roughness: 1,
        flatShading: true,
      }),
    );
    mesh.position.set(hill.x, -hill.scale * 0.72, hill.z);
    mesh.scale.set(1.4, 0.7, 1.2);
    group.add(mesh);
  }
}

function createLake(group: Group): void {
  const water = new Mesh(
    new CircleGeometry(31, 40),
    new MeshStandardMaterial({
      color: 0x4d7f92,
      roughness: 0.25,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(-153, -0.08, 17);
  group.add(water);

  const shore = new Mesh(
    new CircleGeometry(35, 40),
    new MeshStandardMaterial({ color: 0x9a916f, roughness: 1 }),
  );
  shore.rotation.x = -Math.PI / 2;
  shore.position.set(-153, -0.12, 17);
  group.add(shore);

  const dock = new Mesh(
    new BoxGeometry(2.4, 0.18, 9),
    new MeshStandardMaterial({ color: 0x6a4f36, roughness: 1 }),
  );
  dock.position.set(-125, 0.1, 17);
  dock.rotation.y = 0.1;
  dock.castShadow = true;
  group.add(dock);
}

function createLamps(group: Group): void {
  const metal = new MeshStandardMaterial({ color: 0x39453d, roughness: 0.8 });
  const glass = new MeshStandardMaterial({
    color: 0xffe3a1,
    emissive: new Color(0xffc766),
    emissiveIntensity: 0.8,
    roughness: 0.4,
  });
  const positions: Array<[number, number]> = [
    [-23, -69],
    [23, -69],
    [-23, -111],
    [23, -111],
    [-61, -39],
    [61, -39],
    [-61, 19],
    [61, 19],
    [-61, 79],
    [61, 79],
    [-4, -39],
    [4, 19],
  ];
  for (const [x, z] of positions) {
    const pole = new Mesh(new CylinderGeometry(0.09, 0.12, 4.2, 6), metal);
    pole.position.set(x, 2.1, z);
    pole.castShadow = true;
    group.add(pole);
    const lamp = new Mesh(new IcosahedronGeometry(0.28, 0), glass);
    lamp.position.set(x, 4.3, z);
    group.add(lamp);
  }
}

export function createTerrain(): WorldPart {
  const group = new Group();
  group.name = 'terrain';
  const colliders = [];

  const ground = plane(340, 340, 0, -20, GRASS, 0);
  group.add(ground);

  const lightPatch = plane(210, 240, 0, -20, GRASS_LIGHT, 0.006);
  group.add(lightPatch);

  const square = plane(44, 44, 0, -90, STONE, 0.02);
  group.add(square);

  const squareInner = plane(31, 31, 0, -90, 0xc6b89c, 0.028);
  group.add(squareInner);

  // Дороги: главная ось и поперечные улицы.
  group.add(plane(8, 155, 0, 7.5, ROAD, 0.018));
  group.add(plane(184, 7, 0, -69, ROAD, 0.019));
  for (const z of [-40, -10, 20, 50, 80]) {
    group.add(plane(184, 6, 0, z, ROAD, 0.017));
  }
  for (const x of [-60, 60]) {
    group.add(plane(5, 155, x, 7.5, ROAD, 0.016));
  }

  // Тротуары по периметру площади.
  for (const [x, z, w, d] of [
    [0, -68, 46, 1.6],
    [0, -112, 46, 1.6],
    [-22.6, -90, 1.6, 44],
    [22.6, -90, 1.6, 44],
  ] as Array<[number, number, number, number]>) {
    group.add(plane(w, d, x, z, 0xa89b81, 0.035));
  }

  createLake(group);
  createHills(group);
  createFence(group);
  createTrees(group);
  createLamps(group);

  colliders.push(
    boxCollider(-100, -20, 2, 210, 0),
    boxCollider(100, -20, 2, 210, 0),
    boxCollider(0, -125, 200, 2, 0),
    boxCollider(0, 85, 200, 2, 0),
  );

  return { group, colliders };
}

export const BOUNDS = {
  minX: -97.5,
  maxX: 97.5,
  minZ: -122.5,
  maxZ: 82.5,
};

export const VILLAGE_CENTER = new Vector3(0, 0, -20);
