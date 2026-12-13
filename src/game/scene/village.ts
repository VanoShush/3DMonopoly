import {
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import {
  CLINIC_POSITION,
  NPC_CAFE_POSITION,
  NPC_HOTEL_POSITION,
  TOWN_HALL_POSITION,
  WORKSHOP_POSITION,
} from '../../data/plots';
import { boxCollider, type Collider, type WorldPart } from '../worldTypes';
import { groundHeightAt, terrainHeightAt } from '../world/heightfield';
import {
  createBarrel,
  createBench,
  createCart,
  createCrate,
  createFlowerBed,
  createMarketStall,
  createPottedPlant,
} from './props';
import { makeFacadeSign } from './text';
import { WindowGlow } from './windows';

function material(color: number, roughness = 0.95): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, flatShading: true });
}

function box(
  group: Group,
  width: number,
  height: number,
  depth: number,
  color: number,
  x: number,
  y: number,
  z: number,
): Mesh {
  const mesh = new Mesh(new BoxGeometry(width, height, depth), material(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function cylinder(
  group: Group,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  color: number,
  x: number,
  y: number,
  z: number,
): Mesh {
  const mesh = new Mesh(
    new CylinderGeometry(radiusTop, radiusBottom, height, 8),
    material(color),
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function gableRoof(
  group: Group,
  width: number,
  depth: number,
  baseY: number,
  height: number,
  color: number,
): void {
  const angle = Math.atan2(height, width / 2);
  const slopeLength = Math.hypot(width / 2, height) + 0.5;
  const left = box(
    group,
    slopeLength,
    0.22,
    depth + 0.7,
    color,
    -width / 4,
    baseY + height / 2,
    0,
  );
  left.rotation.z = angle;
  const right = box(
    group,
    slopeLength,
    0.22,
    depth + 0.7,
    color,
    width / 4,
    baseY + height / 2,
    0,
  );
  right.rotation.z = -angle;
  box(group, 0.24, 0.24, depth + 0.8, color, 0, baseY + height + 0.1, 0);
}

function addWindow(
  group: Group,
  x: number,
  y: number,
  z: number,
  width = 0.9,
  height = 1.15,
  side: 1 | -1 = 1,
): void {
  const glass = box(group, width, height, 0.09, 0x3b5869, x, y, z);
  glass.userData.windowLit = true;
  const frame = new MeshStandardMaterial({ color: 0xf0e3c7, roughness: 0.8 });
  const bar = new Mesh(new BoxGeometry(width + 0.14, 0.08, 0.12), frame);
  bar.position.set(x, y, z + 0.03 * side);
  group.add(bar);
  const bar2 = new Mesh(new BoxGeometry(0.07, height + 0.12, 0.12), frame);
  bar2.position.set(x, y, z + 0.03 * side);
  group.add(bar2);
  glass.castShadow = false;
}

function addDoor(
  group: Group,
  x: number,
  z: number,
  color = 0x5b4030,
  width = 1.2,
  height = 2.2,
  side: 1 | -1 = 1,
): void {
  box(group, width, height, 0.14, color, x, height / 2, z);
  const handle = new Mesh(
    new SphereGeometry(0.055, 6, 5),
    material(0xd9b86c),
  );
  handle.position.set(x + width * 0.28, height * 0.48, z + 0.1 * side);
  group.add(handle);
}

function addFacade(
  group: Group,
  text: string,
  width: number,
  height: number,
  x: number,
  y: number,
  z: number,
): void {
  const sign = makeFacadeSign(text, width, height);
  sign.position.set(x, y, z);
  group.add(sign);
}

function townHall(): { group: Group; collider: Collider } {
  const group = new Group();
  group.name = 'town-hall';
  box(group, 20, 6.4, 8, 0xe2d2b2, 0, 3.2, 0);
  box(group, 21, 0.35, 9, 0xc4ae8b, 0, 6.5, 0);
  box(group, 18.5, 0.5, 7.2, 0x8a5e4a, 0, 6.9, 0);
  box(group, 18.8, 0.18, 7.5, 0x6f8a75, 0, 7.2, 0);
  for (const x of [-7.4, -2.5, 2.5, 7.4]) {
    cylinder(group, 0.32, 0.34, 5.8, 0xf1e4ca, x, 3, 4.25);
  }
  box(group, 21.5, 0.45, 1.2, 0xcbb794, 0, 0.2, 4.6);
  box(group, 20.5, 0.35, 1, 0xd8c5a5, 0, 0.55, 4.9);
  addDoor(group, 0, 4.1, 0x4f3b2b, 1.5, 2.6);
  addWindow(group, -4.9, 3.8, 4.05);
  addWindow(group, 4.9, 3.8, 4.05);
  addFacade(group, 'РАТУША', 5.6, 1.5, 0, 5.35, 4.08);

  // Северный (задний) вход виден с подъездной дороги и с холма.
  box(group, 3.2, 0.22, 1.2, 0xcbb794, 0, 0.11, -4.55);
  box(group, 2.4, 0.22, 0.8, 0xd8c5a5, 0, 0.33, -4.8);
  addDoor(group, 0, -4.1, 0x4f3b2b, 1.3, 2.3, -1);
  addWindow(group, -4.9, 3.8, -4.05, 0.9, 1.15, -1);
  addWindow(group, 4.9, 3.8, -4.05, 0.9, 1.15, -1);

  const clock = new Mesh(
    new CircleGeometry(0.85, 24),
    material(0xf5e6c9, 0.5),
  );
  clock.position.set(0, 7.55, 4.05);
  group.add(clock);
  const clockHand = box(group, 0.06, 0.55, 0.04, 0x3a342d, 0, 7.7, 4.08);
  clockHand.rotation.z = Math.PI * 0.2;

  group.position.set(
    TOWN_HALL_POSITION.x,
    terrainHeightAt(TOWN_HALL_POSITION.x, TOWN_HALL_POSITION.z),
    TOWN_HALL_POSITION.z,
  );
  return {
    group,
    collider: boxCollider(
      TOWN_HALL_POSITION.x,
      TOWN_HALL_POSITION.z,
      21,
      9,
    ),
  };
}

function workshop(): { group: Group; collider: Collider } {
  const group = new Group();
  group.name = 'workshop';
  box(group, 11, 4.4, 6.6, 0x8a6a4c, 0, 2.2, 0);
  box(group, 11.2, 0.3, 6.8, 0x6d5139, 0, 4.45, 0);
  gableRoof(group, 11.8, 7.3, 4.55, 2.1, 0x6d4a39);
  box(group, 0.8, 2.2, 0.8, 0x8d8378, 3.5, 5.8, -1.4);
  addDoor(group, -1.5, 3.35, 0x4b3224, 1.4, 2.4);
  addWindow(group, 2.1, 2.6, 3.35, 1.3, 1);
  // Забитые досками окна.
  const boardMat = material(0x5b402c);
  for (const y of [2.3, 2.85]) {
    const board = new Mesh(new BoxGeometry(1.65, 0.18, 0.1), boardMat);
    board.position.set(2.1, y, 3.43);
    board.rotation.z = y > 2.5 ? 0.22 : -0.3;
    group.add(board);
  }
  addFacade(group, 'МАСТЕРСКАЯ', 4.4, 1.1, 0, 3.85, 3.36);
  box(group, 2.4, 0.6, 1, 0x72533a, -3.8, 0.3, 4.4);
  box(group, 1.1, 0.9, 1.1, 0x6f4d31, 4.2, 0.45, 4.1);
  box(group, 1.1, 0.9, 1.1, 0x795638, 3, 0.45, 4.5);
  cylinder(group, 0.5, 0.55, 1.2, 0x6c4c34, -4.5, 0.6, 3.9);
  group.position.set(
    WORKSHOP_POSITION.x,
    terrainHeightAt(WORKSHOP_POSITION.x, WORKSHOP_POSITION.z),
    WORKSHOP_POSITION.z,
  );
  return {
    group,
    collider: boxCollider(
      WORKSHOP_POSITION.x,
      WORKSHOP_POSITION.z,
      11,
      6.6,
    ),
  };
}

function npcCafe(): { group: Group; collider: Collider } {
  const group = new Group();
  group.name = 'npc-cafe';
  box(group, 10, 3.9, 6, 0xe8d2a8, 0, 1.95, 0);
  gableRoof(group, 10.8, 6.8, 3.95, 1.6, 0x9b5540);
  addDoor(group, 0, 3.05, 0x5a3a27, 1.25, 2.25);
  addWindow(group, -3.1, 2.25, 3.05);
  addWindow(group, 3.1, 2.25, 3.05);
  addFacade(group, 'КАФЕ «КЛЮЧ»', 5.2, 1.2, 0, 3.15, 3.06);

  for (let i = 0; i < 7; i += 1) {
    const stripe = box(
      group,
      1.42,
      0.1,
      1.5,
      i % 2 === 0 ? 0xd8a34c : 0xf2e4c8,
      -4.25 + i * 1.42,
      2.9,
      3.9,
    );
    stripe.rotation.x = -0.22;
  }
  for (const x of [-2.3, 2.4]) {
    cylinder(group, 0.55, 0.55, 0.12, 0x8a633f, x, 1.1, 4.6);
    cylinder(group, 0.12, 0.14, 1.05, 0x58432f, x, 0.55, 4.6);
    for (const offset of [-0.95, 0.95]) {
      cylinder(group, 0.2, 0.22, 0.5, 0x6f5138, x + offset, 0.25, 4.6);
    }
  }
  group.position.set(
    NPC_CAFE_POSITION.x,
    terrainHeightAt(NPC_CAFE_POSITION.x, NPC_CAFE_POSITION.z),
    NPC_CAFE_POSITION.z,
  );
  return {
    group,
    collider: boxCollider(
      NPC_CAFE_POSITION.x,
      NPC_CAFE_POSITION.z,
      10,
      6,
    ),
  };
}

function npcHotel(): { group: Group; collider: Collider } {
  const group = new Group();
  group.name = 'npc-hotel';
  box(group, 13, 7.4, 8, 0x8ba1ac, 0, 3.7, 0);
  box(group, 13.8, 0.35, 8.8, 0x5d7280, 0, 7.55, 0);
  box(group, 11, 0.7, 6.5, 0x6d818b, 0, 8, 0);
  for (const y of [2.2, 4.8]) {
    for (const x of [-4.6, -1.55, 1.55, 4.6]) {
      addWindow(group, x, y, 4.05);
    }
  }
  addDoor(group, 0, 4.15, 0x4a3328, 1.6, 2.5);
  box(group, 3.4, 0.2, 2, 0x6b6f6a, 0, 3.05, 4.8);
  for (const x of [-1.5, 1.5]) {
    cylinder(group, 0.08, 0.1, 3, 0x4d514c, x, 1.5, 5.55);
  }
  addFacade(group, 'ОТЕЛЬ «ТИХИЙ»', 6.5, 1.4, 0, 5.95, 4.08);
  box(group, 2.2, 0.7, 0.8, 0x7a5a3d, -5.4, 0.35, 4.7);
  cylinder(group, 0.5, 0.6, 0.8, 0x697d58, -5.4, 1.2, 4.7);
  group.position.set(
    NPC_HOTEL_POSITION.x,
    terrainHeightAt(NPC_HOTEL_POSITION.x, NPC_HOTEL_POSITION.z),
    NPC_HOTEL_POSITION.z,
  );
  return {
    group,
    collider: boxCollider(
      NPC_HOTEL_POSITION.x,
      NPC_HOTEL_POSITION.z,
      13,
      8,
    ),
  };
}

function clinic(): { group: Group; collider: Collider } {
  const group = new Group();
  group.name = 'clinic';
  box(group, 9, 5, 6, 0xe6e8e0, 0, 2.5, 0);
  box(group, 9.6, 0.3, 6.6, 0xbfc5bb, 0, 5.1, 0);
  box(group, 7.5, 0.7, 5, 0xd5d9d0, 0, 5.55, 0);
  addDoor(group, 0, 3.05, 0x6f7a78, 1.35, 2.35);
  addWindow(group, -2.9, 2.5, 3.05, 1.1, 1.2);
  addWindow(group, 2.9, 2.5, 3.05, 1.1, 1.2);
  addFacade(group, 'КЛИНИКА', 4.1, 1.1, 0, 3.7, 3.06);
  const red = material(0xb4483d);
  const crossV = new Mesh(new BoxGeometry(0.36, 1.4, 0.12), red);
  crossV.position.set(0, 6.15, 2.52);
  group.add(crossV);
  const crossH = new Mesh(new BoxGeometry(1.4, 0.36, 0.12), red);
  crossH.position.set(0, 6.15, 2.52);
  group.add(crossH);
  group.position.set(
    CLINIC_POSITION.x,
    terrainHeightAt(CLINIC_POSITION.x, CLINIC_POSITION.z),
    CLINIC_POSITION.z,
  );
  return {
    group,
    collider: boxCollider(CLINIC_POSITION.x, CLINIC_POSITION.z, 9, 6),
  };
}

function well(): { group: Group; collider: Collider } {
  const group = new Group();
  const x = -8;
  const z = -58;
  group.position.set(x, terrainHeightAt(x, z), z);
  cylinder(group, 1.55, 1.75, 0.9, 0x9b9483, 0, 0.45, 0);
  const water = new Mesh(
    new CircleGeometry(1.25, 20),
    new MeshStandardMaterial({ color: 0x375d6c, roughness: 0.3 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.86;
  group.add(water);
  for (const x of [-1.25, 1.25]) {
    cylinder(group, 0.12, 0.14, 2.8, 0x6a5138, x, 1.85, 0);
  }
  gableRoof(group, 3.3, 2.6, 3.15, 0.9, 0x7a4d38);
  cylinder(group, 0.06, 0.06, 1.4, 0x5d4934, 0, 2.8, 0);
  const bucket = new Mesh(
    new CylinderGeometry(0.24, 0.2, 0.38, 8),
    material(0x6d5238),
  );
  bucket.position.set(0, 2.25, 0);
  group.add(bucket);
  return { group, collider: boxCollider(x, z, 3.6, 3.6) };
}

function noticeBoard(): { group: Group; collider: Collider } {
  const group = new Group();
  const x = 12;
  const z = -50;
  group.position.set(x, terrainHeightAt(x, z), z);
  for (const x of [-1.1, 1.1]) {
    cylinder(group, 0.09, 0.11, 2.3, 0x634a33, x, 1.15, 0);
  }
  box(group, 2.8, 1.5, 0.14, 0x7b5b3d, 0, 1.75, 0);
  const paper = new MeshStandardMaterial({ color: 0xefe3c8, roughness: 0.9 });
  for (const [x, y, rotation] of [
    [-0.72, 1.9, -0.03],
    [0.15, 2.0, 0.04],
    [0.72, 1.55, -0.02],
  ] as Array<[number, number, number]>) {
    const sheet = new Mesh(new PlaneGeometry(0.6, 0.8), paper);
    sheet.position.set(x, y, 0.085);
    sheet.rotation.z = rotation;
    group.add(sheet);
  }
  addFacade(group, 'ОБЪЯВЛЕНИЯ', 1.9, 0.5, 0, 2.7, 0.09);
  return { group, collider: boxCollider(x, z, 2.8, 0.8) };
}

function bench(x: number, z: number, rotation = 0): Group {
  const group = createBench();
  group.position.set(x, terrainHeightAt(x, z), z);
  group.rotation.y = rotation;
  return group;
}

function flowerBed(x: number, z: number): Group {
  const group = createFlowerBed();
  group.position.set(x, terrainHeightAt(x, z), z);
  group.scale.setScalar(1.25);
  return group;
}

export function createVillage(): WorldPart {
  const group = new Group();
  group.name = 'village';
  const colliders: Collider[] = [];

  const buildings = [townHall(), workshop(), npcCafe(), npcHotel(), clinic()];
  for (const building of buildings) {
    group.add(building.group);
    colliders.push(building.collider);
  }

  const wellPart = well();
  group.add(wellPart.group);
  colliders.push(wellPart.collider);

  const boardPart = noticeBoard();
  group.add(boardPart.group);
  colliders.push(boardPart.collider);

  const benches: Array<[number, number, number]> = [
    [-16, -50, 0],
    [16, -50, 0],
    [-16, -70, Math.PI],
    [16, -70, Math.PI],
    [-20, -60, Math.PI / 2],
    [20, -60, -Math.PI / 2],
  ];
  for (const [x, z, rotation] of benches) {
    group.add(bench(x, z, rotation));
    colliders.push(boxCollider(x, z, rotation === 0 || rotation === Math.PI ? 2.5 : 0.8, rotation === 0 || rotation === Math.PI ? 0.8 : 2.5));
  }

  group.add(flowerBed(-19, -45));
  group.add(flowerBed(19, -45));
  group.add(flowerBed(-19, -75));
  group.add(flowerBed(19, -75));

  const cart = createCart();
  cart.position.set(-6, terrainHeightAt(-6, -77), -77);
  cart.rotation.y = 0.35;
  group.add(cart);
  colliders.push(boxCollider(-6, -77, 1.9, 1.1, 0, terrainHeightAt(-6, -77) + 1.2));

  for (const [x, z, rotation] of [
    [-52.8, -78.9, 0.2],
    [-51.4, -79.7, -0.3],
  ] as Array<[number, number, number]>) {
    const crate = createCrate();
    crate.position.set(x, terrainHeightAt(x, z), z);
    crate.rotation.y = rotation;
    group.add(crate);
    const barrel = createBarrel();
    barrel.position.set(x + 1.5, terrainHeightAt(x + 1.5, z - 0.4), z - 0.4);
    group.add(barrel);
  }

  for (const [x, z, rotation] of [
    [40.6, 1.8, -0.2],
    [43.1, 4.2, 0.1],
    [47.4, 1.8, -0.15],
  ] as Array<[number, number, number]>) {
    const table = createMarketStall();
    table.scale.setScalar(0.55);
    table.position.set(x, terrainHeightAt(x, z), z);
    table.rotation.y = rotation;
    group.add(table);
    colliders.push(
      boxCollider(x, z, 1.45, 0.8, 0, terrainHeightAt(x, z) + 1.5),
    );
  }

  for (const [x, z] of [
    [42.4, 0.4],
    [45.7, 0.4],
    [2.6, -80.8],
    [-2.6, -80.8],
  ] as Array<[number, number]>) {
    const pot = createPottedPlant();
    pot.position.set(x, terrainHeightAt(x, z), z);
    group.add(pot);
  }

  for (const [kind, x, z, rotation] of [
    ['crate', -39.6, 92.4, 0.2],
    ['crate', -41.1, 93.1, -0.35],
    ['barrel', -37.7, 92.2, 0],
  ] as Array<['crate' | 'barrel', number, number, number]>) {
    const prop = kind === 'crate' ? createCrate() : createBarrel();
    prop.position.set(x, groundHeightAt(x, z), z);
    prop.rotation.y = rotation;
    group.add(prop);
  }

  // Небольшая ярмарочная зона у площади.
  for (const [x, z] of [
    [-18, -56],
    [18, -56],
  ]) {
    const ground = terrainHeightAt(x, z);
    cylinder(group, 0.08, 0.1, 2.1, 0x6a513a, x, ground + 1.05, z);
    const awning = new Mesh(
      new ConeGeometry(1.7, 0.8, 6),
      material(x < 0 ? 0xc06b4d : 0x5f8469),
    );
    awning.position.set(x, ground + 2.3, z);
    awning.rotation.y = Math.PI / 6;
    group.add(awning);
    box(group, 1.7, 0.7, 1, 0x8a6a4a, x, ground + 0.7, z);
  }

  const windows = new WindowGlow();
  windows.collect(group);

  return {
    group,
    colliders,
    setNight: (night: number) => windows.update(night),
  };
}
