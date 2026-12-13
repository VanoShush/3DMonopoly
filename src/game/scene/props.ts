import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  SphereGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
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
