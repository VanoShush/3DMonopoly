import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshToonMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  BENCHES,
  BUILDINGS,
  CANOPIES,
  CART,
  CLOTHESLINES,
  FLOWER_BEDS,
  GARLANDS,
  GARDEN_FENCES,
  NOTICE_BOARD,
  POTTED_PLANTS,
  STALLS,
  WELL_COLLIDER,
  WELL_POSITION,
  localToWorld,
  type BuildingDef,
} from '../../data/villageLayout';
import type { WorldAssetLibrary } from '../assets/worldAssets';
import {
  boxCollider,
  orientedBoxCollider,
  type Collider,
  type WorldPart,
} from '../worldTypes';
import { groundHeightAt, terrainHeightAt } from '../world/heightfield';
import { batchStaticGroup } from './batch';
import { toonMaterial } from './materials';
import { PALETTE } from './palette';
import {
  buildFenceRun,
  buildTemplateBatch,
  createBarrel,
  createBasket,
  createBench,
  createCart,
  createCrate,
  createFlowerBed,
  createGarland,
  createLaundryLine,
  createMarketStall,
  createPottedPlant,
  createSackPile,
  type TemplatePlacement,
} from './props';
import { makeFacadeSign } from './text';
import {
  brickTexture,
  doorTexture,
  fitShapeUv,
  normalOf,
  plasterTexture,
  roofTexture,
  woodTexture,
} from './textures';
import { WindowGlow } from './windows';

function material(color: number, map: Texture | null = null): MeshToonMaterial {
  return toonMaterial(color, {
    map,
    normalMap: map ? normalOf(map) : null,
  });
}

function roundedBox(
  group: Group,
  width: number,
  height: number,
  depth: number,
  color: number,
  x: number,
  y: number,
  z: number,
  radius = 0.18,
  map: Texture | null = null,
): Mesh {
  const mesh = new Mesh(
    new RoundedBoxGeometry(width, height, depth, 2, radius),
    toonMaterial(color, { map }),
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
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
  map: Texture | null = null,
): Mesh {
  const mesh = new Mesh(
    new BoxGeometry(width, height, depth),
    material(color, map),
  );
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
  map: Texture | null = null,
): Mesh {
  const mesh = new Mesh(
    new CylinderGeometry(radiusTop, radiusBottom, height, 8),
    material(color, map),
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function marketCanopy(
  group: Group,
  colliders: Collider[],
  x: number,
  z: number,
  colorA: number,
  colorB: number,
): void {
  const ground = terrainHeightAt(x, z);
  for (const dx of [-1.05, 1.05]) {
    for (const dz of [-0.65, 0.65]) {
      cylinder(group, 0.07, 0.09, 2.2, PALETTE.woodDark, x + dx, ground + 1.1, z + dz);
    }
  }
  for (const side of [-1, 1]) {
    const panel = new Mesh(
      new BoxGeometry(1.95, 0.09, 1.05),
      material(side < 0 ? colorA : colorB),
    );
    panel.position.set(x + side * 0.5, ground + 2.48, z);
    // Подъём к коньку: у левого ската (side=-1) наклон положительный.
    panel.rotation.z = -side * 0.42;
    panel.castShadow = true;
    group.add(panel);
    // Подшивка у карниза и конёк: навес читается как крыша, а не как каркас.
    box(
      group,
      0.09,
      0.22,
      1.06,
      side < 0 ? colorA : colorB,
      x + side * 1.0,
      ground + 2.13,
      z,
    );
  }
  box(group, 0.58, 0.12, 1.1, PALETTE.woodDark, x, ground + 2.7, z);
  box(group, 2.2, 0.75, 1.1, PALETTE.wood, x, ground + 0.375, z);
  colliders.push(boxCollider(x, z, 2.3, 1.3));
}

function placeGarland(
  group: Group,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  height: number,
): void {
  const length = Math.hypot(x2 - x1, z2 - z1);
  const garland = createGarland(length, Math.max(6, Math.round(length * 1.3)));
  garland.position.set(
    (x1 + x2) / 2,
    (terrainHeightAt(x1, z1) + terrainHeightAt(x2, z2)) / 2 + height,
    (z1 + z2) / 2,
  );
  garland.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
  group.add(garland);
}

function gableRoof(
  group: Group,
  width: number,
  depth: number,
  baseY: number,
  height: number,
  color: number,
  map: Texture | null = null,
): void {
  const angle = Math.atan2(height, width / 2);
  const slopeLength = Math.hypot(width / 2, height) + 0.5;
  const roofMaterial = toonMaterial(color, {
    map,
    normalMap: map ? normalOf(map) : null,
  });
  const left = new Mesh(
    new BoxGeometry(slopeLength, 0.22, depth + 0.7),
    roofMaterial,
  );
  left.position.set(-width / 4, baseY + height / 2, 0);
  left.rotation.z = angle;
  left.castShadow = true;
  left.receiveShadow = true;
  group.add(left);
  const right = new Mesh(
    new BoxGeometry(slopeLength, 0.22, depth + 0.7),
    roofMaterial,
  );
  right.position.set(width / 4, baseY + height / 2, 0);
  right.rotation.z = -angle;
  right.castShadow = true;
  right.receiveShadow = true;
  group.add(right);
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
  const frame = toonMaterial(0xf0e3c7);
  const bar = new Mesh(new BoxGeometry(width + 0.14, 0.08, 0.12), frame);
  bar.position.set(x, y, z + 0.03 * side);
  group.add(bar);
  const bar2 = new Mesh(new BoxGeometry(0.07, height + 0.12, 0.12), frame);
  bar2.position.set(x, y, z + 0.03 * side);
  group.add(bar2);
  glass.castShadow = false;
  // Подоконник и ставни: фасад перестаёт быть плоской коробкой.
  box(
    group,
    width + 0.38,
    0.09,
    0.24,
    PALETTE.wallWhite,
    x,
    y - height / 2 - 0.09,
    z + 0.07 * side,
  );
  const shutterWidth = width * 0.4;
  const shutterOffset = width / 2 + 0.16 + shutterWidth / 2;
  for (const shutterSide of [-1, 1]) {
    box(
      group,
      shutterWidth,
      height + 0.06,
      0.08,
      PALETTE.woodDark,
      x + shutterSide * shutterOffset,
      y,
      z + 0.035 * side,
    );
  }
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
  box(group, width, height, 0.14, color, x, height / 2, z, doorTexture());
  // Наличник и порог.
  box(group, 0.15, height + 0.16, 0.2, PALETTE.woodDark, x - width / 2 - 0.075, (height + 0.1) / 2, z + 0.02 * side);
  box(group, 0.15, height + 0.16, 0.2, PALETTE.woodDark, x + width / 2 + 0.075, (height + 0.1) / 2, z + 0.02 * side);
  box(group, width + 0.46, 0.16, 0.22, PALETTE.woodDark, x, height + 0.08, z + 0.02 * side);
  box(group, width + 0.5, 0.12, 0.5, PALETTE.stone, x, 0.06, z + 0.26 * side);
  const handle = new Mesh(
    new SphereGeometry(0.055, 6, 5),
    material(0xd9b86c),
  );
  handle.position.set(x + width * 0.28, height * 0.48, z + 0.1 * side);
  group.add(handle);
}

/** Настенный фонарь: светится ночью через общий WindowGlow. */
function addWallLantern(
  group: Group,
  x: number,
  y: number,
  z: number,
  side: 1 | -1 = 1,
): void {
  const metal = PALETTE.woodDark;
  box(group, 0.07, 0.38, 0.07, metal, x, y + 0.26, z + 0.05 * side);
  box(group, 0.32, 0.08, 0.32, metal, x, y + 0.21, z + 0.17 * side);
  box(group, 0.32, 0.08, 0.32, metal, x, y - 0.2, z + 0.17 * side);
  const pane = box(
    group,
    0.25,
    0.32,
    0.25,
    PALETTE.lampGlow,
    x,
    y,
    z + 0.17 * side,
  );
  pane.userData.windowLit = true;
}

/** Водосточная труба по углу дома: пара хомутов и вертикальная труба. */
function addDownspout(
  group: Group,
  x: number,
  z: number,
  topY: number,
  bottomY = 0.1,
): void {
  box(group, 0.11, topY - bottomY, 0.11, PALETTE.stoneDark, x, (topY + bottomY) / 2, z);
  box(group, 0.2, 0.12, 0.2, PALETTE.stoneDark, x, topY, z);
  box(group, 0.18, 0.12, 0.18, PALETTE.stoneDark, x, bottomY + 0.06, z);
}

type WallFace = 'back' | 'left' | 'right';

/**
 * Локальная группа стены: +Z группы смотрит наружу от корпуса, +X — вдоль
 * стены. Внутри неё те же addWindow/addDoor/addWallLantern работают как на
 * фасаде, поэтому окна и декор одинаково строятся на всех четырёх стенах.
 */
function addWallPanel(
  parent: Group,
  face: WallFace,
  halfWidth: number,
  halfDepth: number,
): Group {
  const wall = new Group();
  wall.name = `wall-${face}`;
  const inset = 0.02;
  if (face === 'back') {
    wall.position.set(0, 0, -(halfDepth + inset));
    wall.rotation.y = Math.PI;
  } else if (face === 'left') {
    wall.position.set(-(halfWidth + inset), 0, 0);
    wall.rotation.y = -Math.PI / 2;
  } else {
    wall.position.set(halfWidth + inset, 0, 0);
    wall.rotation.y = Math.PI / 2;
  }
  parent.add(wall);
  return wall;
}

/** Фронтон треугольником в локальных координатах стены (наружу +Z). */
function addGableInfill(
  wall: Group,
  width: number,
  height: number,
  baseY: number,
  color: number,
  map: Texture | null = null,
): void {
  const shape = new Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const mesh = new Mesh(
    fitShapeUv(new ShapeGeometry(shape)),
    material(color, map),
  );
  mesh.position.set(0, baseY, 0.015);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  wall.add(mesh);
}

/** Фронтонный треугольник на лицевой стене (за крышей, наружу +Z). */
function addFrontGable(
  group: Group,
  halfDepth: number,
  width: number,
  height: number,
  baseY: number,
  color: number,
  map: Texture | null = null,
): void {
  const gable = new Group();
  gable.position.set(0, 0, halfDepth + 0.02);
  group.add(gable);
  addGableInfill(gable, width, height, baseY, color, map);
}

/** Кирпичная труба с колпаком; topY — верх колпака в локальных координатах. */
function addChimney(
  group: Group,
  x: number,
  topY: number,
  z: number,
  height = 1.7,
  width = 0.72,
): void {
  box(
    group,
    width,
    height,
    width,
    PALETTE.stone,
    x,
    topY - height / 2,
    z,
    brickTexture(1, 1),
  );
  box(
    group,
    width + 0.16,
    0.15,
    width + 0.16,
    PALETTE.stoneDark,
    x,
    topY + 0.015,
    z,
  );
}

/** Точный повёрнутый коллайдер корпуса здания (без крыльца и декора). */
function buildingCollider(def: BuildingDef): Collider {
  return orientedBoxCollider(
    def.x,
    def.z,
    def.width,
    def.depth,
    def.rotation,
  );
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
  const def = BUILDINGS['town-hall'];
  const group = new Group();
  group.name = 'town-hall';

  roundedBox(group, 20, 6.4, 8, PALETTE.wallWhite, 0, 3.2, 0, 0.35, plasterTexture(4, 2));
  box(group, 20.7, 0.9, 8.4, PALETTE.stone, 0, 0.45, 0, brickTexture(14, 1));
  box(group, 21, 0.4, 9, PALETTE.wall, 0, 6.5, 0, plasterTexture(4, 2));
  gableRoof(group, 20.4, 8.4, 6.7, 2.3, PALETTE.roof, roofTexture());
  addChimney(group, -6.2, 9.25, -1.4, 1.8, 0.74);

  const pedimentShape = new Shape();
  pedimentShape.moveTo(-10.2, 0);
  pedimentShape.lineTo(10.2, 0);
  pedimentShape.lineTo(0, 2.3);
  pedimentShape.closePath();
  const pediment = new Mesh(
    fitShapeUv(new ShapeGeometry(pedimentShape)),
    material(PALETTE.wallWhite, plasterTexture(4, 2)),
  );
  pediment.position.set(0, 6.7, 4.02);
  group.add(pediment);

  for (const x of [-7.4, -2.5, 2.5, 7.4]) {
    cylinder(group, 0.32, 0.34, 5.8, PALETTE.wall, x, 3, 4.25, plasterTexture());
    box(group, 0.9, 0.24, 0.55, PALETTE.mustard, x, 5.95, 4.25);
    box(group, 0.95, 0.3, 0.6, PALETTE.stone, x, 0.6, 4.25, brickTexture(1, 1));
  }
  box(group, 21.5, 0.45, 1.2, PALETTE.stone, 0, 0.2, 4.6, brickTexture(14, 1));
  box(group, 20.5, 0.35, 1, PALETTE.wall, 0, 0.55, 4.9, brickTexture(14, 1));
  addDoor(group, 0, 4.1, PALETTE.woodDark, 1.5, 2.6);
  addWindow(group, -4.9, 3.8, 4.05);
  addWindow(group, 4.9, 3.8, 4.05);
  addFacade(group, 'РАТУША', 5.6, 1.5, 0, 5.25, 4.08);
  addWallLantern(group, -1.75, 3.3, 4.08);
  addWallLantern(group, 1.75, 3.3, 4.08);
  addDownspout(group, 10.25, 4.15, 6.62);

  // Цветочные ящики под окнами.
  for (const x of [-4.9, 4.9]) {
    box(group, 1.3, 0.28, 0.45, PALETTE.coral, x, 2.95, 4.3);
    for (let i = 0; i < 4; i += 1) {
      const flower = new Mesh(
        new SphereGeometry(0.11, 6, 5),
        material(i % 2 ? PALETTE.mustard : PALETTE.coral),
      );
      flower.position.set(x - 0.45 + i * 0.3, 3.18, 4.3);
      group.add(flower);
    }
  }

  // Часы с золотой окантовкой.
  const clockFace = new Mesh(
    new CircleGeometry(0.62, 24),
    material(PALETTE.wallWhite),
  );
  clockFace.position.set(0, 7.55, 4.06);
  group.add(clockFace);
  const clockRim = new Mesh(
    new TorusGeometry(0.66, 0.07, 8, 24),
    material(PALETTE.mustard),
  );
  clockRim.position.set(0, 7.55, 4.06);
  group.add(clockRim);
  const clockHand = box(group, 0.055, 0.42, 0.04, 0x3a342d, 0, 7.7, 4.09);
  clockHand.rotation.z = Math.PI * 0.2;
  const clockHand2 = box(group, 0.32, 0.05, 0.04, 0x3a342d, 0.12, 7.55, 4.09);
  clockHand2.rotation.z = Math.PI * 0.1;

  // Флаг на крыше.
  cylinder(group, 0.05, 0.07, 3.4, PALETTE.woodDark, 8.6, 8.8, 0);
  const flag = box(group, 1.5, 0.85, 0.06, PALETTE.teal, 9.4, 10.05, 0);
  flag.rotation.z = -0.06;
  const flagStripe = box(
    group,
    1.5,
    0.18,
    0.07,
    PALETTE.mustard,
    9.4,
    9.78,
    0,
  );
  flagStripe.rotation.z = -0.06;

  // Задняя стена: фронтон, служебный вход, окна и фонари. Раньше здесь были
  // только два окна, а фронтон оставался открытым.
  const back = addWallPanel(group, 'back', 10, 4);
  addGableInfill(back, 20, 2.3, 6.4, PALETTE.wallWhite, plasterTexture(4, 2));
  box(back, 3.8, 0.2, 1.1, PALETTE.stone, 0, 0.1, 0.7, brickTexture(2, 1));
  addDoor(back, 0, 0, PALETTE.woodDark, 1.3, 2.3);
  for (const x of [-7.2, -3.8, 3.8, 7.2]) {
    addWindow(back, x, 3.8, 0, 0.95, 1.15);
  }
  addWallLantern(back, -1.7, 3.15, 0.02);
  addWallLantern(back, 1.7, 3.15, 0.02);

  // Боковые стены: по два окна со ставнями и водосточная труба у заднего угла.
  for (const face of ['left', 'right'] as const) {
    const side = addWallPanel(group, face, 10, 4);
    for (const x of [-2.0, 2.0]) {
      addWindow(side, x, 3.8, 0, 0.9, 1.15);
    }
    addDownspout(side, face === 'left' ? -3.78 : 3.78, 0.08, 6.62);
    // Небольшая ниша-медальон по центру боковой стены.
    const medallion = new Mesh(
      new CircleGeometry(0.36, 16),
      material(PALETTE.mustard),
    );
    medallion.position.set(0, 5.35, 0.04);
    side.add(medallion);
  }

  group.position.set(def.x, terrainHeightAt(def.x, def.z), def.z);
  group.rotation.y = def.rotation;
  return {
    group,
    collider: buildingCollider(def),
  };
}

function workshop(): { group: Group; collider: Collider } {
  const def = BUILDINGS.workshop;
  const group = new Group();
  group.name = 'workshop';
  roundedBox(
    group,
    11,
    4.4,
    6.6,
    PALETTE.wood,
    0,
    2.2,
    0,
    0.22,
    woodTexture(),
  );
  box(group, 11.3, 0.35, 6.9, PALETTE.woodDark, 0, 4.55, 0, woodTexture(6, 1));
  gableRoof(group, 11.8, 7.3, 4.7, 2.1, PALETTE.roofDark, roofTexture());
  addFrontGable(group, 3.3, 11, 2.25, 4.4, PALETTE.wood, woodTexture());
  roundedBox(group, 0.9, 2.4, 0.9, PALETTE.stoneDark, 3.5, 5.7, -1.4, 0.06, brickTexture(1, 1));
  box(group, 1.06, 0.16, 1.06, PALETTE.stone, 3.5, 6.98, -1.4, brickTexture(1, 1));
  addDoor(group, -1.5, 3.35, PALETTE.woodDark, 1.4, 2.4);
  addWindow(group, 2.1, 2.6, 3.35, 1.3, 1);
  // Забитые досками окна.
  const boardMat = material(PALETTE.woodDark);
  for (const y of [2.3, 2.85]) {
    const board = new Mesh(new BoxGeometry(1.65, 0.18, 0.1), boardMat);
    board.position.set(2.1, y, 3.43);
    board.rotation.z = y > 2.5 ? 0.22 : -0.3;
    group.add(board);
  }
  addFacade(group, 'МАСТЕРСКАЯ', 4.4, 1.1, 0, 3.85, 3.36);
  addWallLantern(group, -2.7, 3.05, 3.36);
  addDownspout(group, 5.62, 3.36, 4.62);

  // Верстак у входа.
  box(group, 2.8, 0.16, 1.05, PALETTE.wood, -3.8, 1.0, 4.35);
  for (const x of [-5, -2.6]) {
    for (const z of [3.95, 4.75]) {
      box(group, 0.12, 0.95, 0.12, PALETTE.woodDark, x, 0.48, z);
    }
  }
  box(group, 0.8, 0.1, 0.34, PALETTE.stone, -4.15, 1.12, 4.35);
  box(group, 0.08, 0.34, 0.08, PALETTE.woodDark, -3.4, 1.28, 4.35);
  box(group, 0.3, 0.1, 0.12, PALETTE.stoneDark, -3.4, 1.46, 4.35);
  box(group, 1.1, 0.9, 1.1, PALETTE.woodDark, 4.2, 0.45, 4.1);
  box(group, 1.1, 0.9, 1.1, PALETTE.wood, 3, 0.45, 4.5);
  cylinder(group, 0.5, 0.55, 1.2, PALETTE.wood, -4.5, 0.6, 3.9);

  // Задняя стена мастерской: фронтон, служебная дверь, окна и фонарь.
  const back = addWallPanel(group, 'back', 5.5, 3.3);
  addGableInfill(back, 11, 2.2, 4.4, PALETTE.wood, woodTexture());
  box(back, 2.6, 0.16, 0.9, PALETTE.stone, 0, 0.08, 0.55, brickTexture(1, 1));
  addDoor(back, 0, 0, PALETTE.woodDark, 1.05, 2.1);
  for (const x of [-3.15, 3.15]) {
    addWindow(back, x, 2.6, 0, 0.95, 1.0);
  }
  addWallLantern(back, -1.15, 2.75, 0.02);
  // Сложенные у задней стены дрова.
  for (let row = 0; row < 3; row += 1) {
    for (let depth = 0; depth < 2; depth += 1) {
      const log = new Mesh(
        new CylinderGeometry(0.11, 0.11, 1.1, 7),
        material(PALETTE.wood),
      );
      log.rotation.z = Math.PI / 2;
      log.position.set(-3.75, 0.13 + row * 0.2, 0.24 + depth * 0.21);
      log.castShadow = true;
      back.add(log);
    }
  }

  // Боковые стены: окна со ставнями и труба у заднего угла.
  for (const face of ['left', 'right'] as const) {
    const side = addWallPanel(group, face, 5.5, 3.3);
    for (const x of [-1.45, 1.45]) {
      addWindow(side, x, 2.6, 0, 0.95, 1.0);
    }
    addDownspout(side, face === 'left' ? -3.08 : 3.08, 0.08, 4.62);
  }

  group.position.set(def.x, terrainHeightAt(def.x, def.z), def.z);
  group.rotation.y = def.rotation;
  return {
    group,
    collider: buildingCollider(def),
  };
}

function npcCafe(): { group: Group; collider: Collider } {
  const def = BUILDINGS['npc-cafe'];
  const group = new Group();
  group.name = 'npc-cafe';
  roundedBox(group, 10, 3.9, 6, PALETTE.wall, 0, 1.95, 0, 0.26, plasterTexture());
  box(group, 10.4, 0.34, 6.4, PALETTE.wallWhite, 0, 0.17, 0, brickTexture(7, 1));
  gableRoof(group, 10.8, 6.8, 3.95, 1.6, PALETTE.roof, roofTexture());
  addFrontGable(group, 3.0, 10, 1.67, 3.9, PALETTE.wall, plasterTexture());
  roundedBox(group, 0.8, 2.2, 0.8, PALETTE.stoneDark, 3.5, 5.6, -1.4, 0.06, brickTexture(1, 1));
  box(group, 0.96, 0.15, 0.96, PALETTE.stone, 3.5, 6.75, -1.4, brickTexture(1, 1));
  addDoor(group, 0, 3.05, PALETTE.woodDark, 1.25, 2.25);
  addWindow(group, -3.1, 2.25, 3.05);
  addWindow(group, 3.1, 2.25, 3.05);
  addFacade(group, 'КАФЕ «КЛЮЧ»', 5.2, 1.2, 0, 3.15, 3.06);
  addWallLantern(group, -1.25, 2.75, 3.04);
  addWallLantern(group, 1.25, 2.75, 3.04);
  addDownspout(group, 5.12, 3.12, 3.92);

  for (let i = 0; i < 7; i += 1) {
    const stripe = box(
      group,
      1.42,
      0.1,
      1.5,
      i % 2 === 0 ? PALETTE.coral : PALETTE.wallWhite,
      -4.25 + i * 1.42,
      2.9,
      3.9,
    );
    stripe.rotation.x = -0.22;
  }
  // Столики у входа раздвинуты к краям фасада, чтобы оставить проход к двери.
  for (const x of [-3.35, 3.35]) {
    cylinder(group, 0.55, 0.55, 0.12, PALETTE.wood, x, 1.1, 4.6);
    cylinder(group, 0.12, 0.14, 1.05, PALETTE.woodDark, x, 0.55, 4.6);
    for (const offset of [-0.95, 0.95]) {
      cylinder(group, 0.2, 0.22, 0.5, PALETTE.woodDark, x + offset, 0.25, 4.6);
    }
  }

  // Меню на стене.
  box(group, 1.25, 0.95, 0.08, PALETTE.woodDark, -3.9, 1.9, 3.08);
  box(group, 1.05, 0.75, 0.05, 0x2f3a35, -3.9, 1.9, 3.13);
  for (let i = 0; i < 3; i += 1) {
    box(group, 0.7, 0.04, 0.02, PALETTE.wallWhite, -3.9, 2.08 - i * 0.18, 3.16);
  }

  // Задняя стена кафе: фронтон, служебная дверь, окна и фонарь.
  const back = addWallPanel(group, 'back', 5, 3);
  addGableInfill(back, 10, 1.65, 3.9, PALETTE.wall, plasterTexture());
  box(back, 2.6, 0.16, 0.9, PALETTE.stone, 0, 0.08, 0.55, brickTexture(1, 1));
  addDoor(back, 0, 0, PALETTE.woodDark, 1.0, 2.05);
  for (const x of [-3.05, 3.05]) {
    addWindow(back, x, 2.25, 0, 0.9, 1.05);
  }
  addWallLantern(back, -1.1, 2.75, 0.02);
  addDownspout(back, -4.9, 0.08, 3.94);

  // Боковые стены: по два окна и труба у заднего угла.
  for (const face of ['left', 'right'] as const) {
    const side = addWallPanel(group, face, 5, 3);
    for (const x of [-1.55, 1.55]) {
      addWindow(side, x, 2.25, 0, 0.85, 1.0);
    }
    addDownspout(side, face === 'left' ? -2.78 : 2.78, 0.08, 3.94);
  }

  group.position.set(def.x, terrainHeightAt(def.x, def.z), def.z);
  group.rotation.y = def.rotation;
  return {
    group,
    collider: buildingCollider(def),
  };
}

function npcHotel(): { group: Group; collider: Collider } {
  const def = BUILDINGS['npc-hotel'];
  const group = new Group();
  group.name = 'npc-hotel';
  roundedBox(group, 13, 7.4, 8, PALETTE.wall, 0, 3.7, 0, 0.3, plasterTexture());
  box(group, 13.4, 0.5, 8.2, PALETTE.stone, 0, 0.25, 0, brickTexture(9, 1));
  gableRoof(group, 13.8, 8.8, 7.55, 2.1, PALETTE.waterDeep, roofTexture());
  addFrontGable(group, 4.0, 13, 2.13, 7.4, PALETTE.wall, plasterTexture());
  addChimney(group, 3.6, 10.2, -1.2, 1.9, 0.78);
  for (const y of [2.2, 4.8]) {
    for (const x of [-4.6, -1.55, 1.55, 4.6]) {
      addWindow(group, x, y, 4.05);
    }
  }
  addDoor(group, 0, 4.15, PALETTE.woodDark, 1.6, 2.5);
  box(group, 3.4, 0.2, 2, PALETTE.stone, 0, 3.05, 4.8);
  for (const x of [-1.5, 1.5]) {
    cylinder(group, 0.08, 0.1, 3, PALETTE.woodDark, x, 1.5, 5.55);
  }
  addFacade(group, 'ОТЕЛЬ «ТИХИЙ»', 6.5, 1.4, 0, 5.95, 4.08);
  addDownspout(group, 6.62, 4.16, 7.55);

  // Балкон второго этажа.
  box(group, 12.4, 0.18, 1.3, PALETTE.wallWhite, 0, 4.2, 4.5);
  for (let x = -5.8; x <= 5.8; x += 1.0) {
    box(group, 0.07, 0.6, 0.07, PALETTE.woodDark, x, 4.55, 5.08);
  }
  box(group, 12.4, 0.09, 0.09, PALETTE.woodDark, 0, 4.86, 5.08);
  for (const x of [-4.6, 4.6]) {
    box(group, 0.28, 0.55, 0.95, PALETTE.woodDark, x, 6.35, 4.45);
  }

  // Коврик и чемоданы у входа.
  box(group, 2.4, 0.04, 1.0, PALETTE.coral, 0, 0.02, 4.9);
  for (const [x, z, color, rotation] of [
    [2.5, 4.55, PALETTE.coral, 0.12],
    [3.2, 4.75, PALETTE.teal, -0.2],
  ] as Array<[number, number, number, number]>) {
    const suitcase = roundedBox(
      group,
      0.55,
      0.68,
      0.32,
      color,
      x,
      0.34,
      z,
      0.07,
    );
    suitcase.rotation.y = rotation;
    box(group, 0.58, 0.07, 0.34, PALETTE.woodDark, x, 0.44, z);
    const handle = new Mesh(
      new TorusGeometry(0.11, 0.025, 6, 10, Math.PI),
      material(PALETTE.woodDark),
    );
    handle.position.set(x, 0.7, z);
    group.add(handle);
  }

  // Декоративный фонарь у двери (без нового источника света).
  box(group, 0.5, 0.62, 0.22, PALETTE.woodDark, 0, 3.95, 4.16);
  const lantern = box(group, 0.38, 0.5, 0.12, 0x6b563c, 0, 3.95, 4.24);
  lantern.userData.windowLit = true;
  (lantern.material as MeshToonMaterial).emissive.setHex(PALETTE.windowGlow);
  (lantern.material as MeshToonMaterial).emissiveIntensity = 0;

  box(group, 2.2, 0.7, 0.8, PALETTE.wood, -5.4, 0.35, 4.7);
  cylinder(group, 0.5, 0.6, 0.8, PALETTE.grassDark, -5.4, 1.2, 4.7);

  // Задняя стена отеля: фронтон, служебный вход, окна двух этажей, фонари.
  const back = addWallPanel(group, 'back', 6.5, 4);
  addGableInfill(back, 13, 2.15, 7.4, PALETTE.wall, plasterTexture());
  box(back, 3.8, 0.2, 1.1, PALETTE.stone, 0, 0.1, 0.7, brickTexture(2, 1));
  addDoor(back, 0, 0, PALETTE.woodDark, 1.35, 2.3);
  for (const y of [2.2, 4.8]) {
    for (const x of [-4.3, -2.15, 2.15, 4.3]) {
      addWindow(back, x, y, 0, 0.9, 1.1);
    }
  }
  addWindow(back, 0, 7.05, 0, 0.8, 0.85);
  addWallLantern(back, -1.25, 3.25, 0.02);
  addWallLantern(back, 1.25, 3.25, 0.02);
  addDownspout(back, -6.28, 0.08, 7.57);

  // Боковые стены: окна на двух этажах, фонарь у фасада и труба у заднего угла.
  for (const face of ['left', 'right'] as const) {
    const side = addWallPanel(group, face, 6.5, 4);
    for (const y of [2.2, 4.8]) {
      for (const x of [-1.85, 1.85]) {
        addWindow(side, x, y, 0, 0.85, 1.05);
      }
    }
    addWindow(side, 0, 6.55, 0, 0.7, 0.75);
    addWallLantern(side, face === 'left' ? 3.1 : -3.1, 3.2, 0.02);
    addDownspout(side, face === 'left' ? -3.72 : 3.72, 0.08, 7.57);
  }

  group.position.set(def.x, terrainHeightAt(def.x, def.z), def.z);
  group.rotation.y = def.rotation;
  return {
    group,
    collider: buildingCollider(def),
  };
}

function clinic(): { group: Group; collider: Collider } {
  const def = BUILDINGS.clinic;
  const group = new Group();
  group.name = 'clinic';
  roundedBox(group, 9, 5, 6, PALETTE.wallWhite, 0, 2.5, 0, 0.28, plasterTexture());
  box(group, 9.4, 0.4, 6.2, PALETTE.stone, 0, 0.2, 0, brickTexture(7, 1));
  gableRoof(group, 9.8, 6.8, 5.05, 1.6, PALETTE.teal, roofTexture());
  addFrontGable(group, 3.0, 9, 1.63, 5.0, PALETTE.wallWhite, plasterTexture());
  addChimney(group, 2.0, 6.98, -1.0, 1.5, 0.64);
  addDoor(group, 0, 3.05, PALETTE.woodDark, 1.35, 2.35);
  addWindow(group, -2.9, 2.5, 3.05, 1.1, 1.2);
  addWindow(group, 2.9, 2.5, 3.05, 1.1, 1.2);
  addFacade(group, 'КЛИНИКА', 4.1, 1.0, 0, 3.55, 3.06);
  addWallLantern(group, -1.1, 2.85, 3.04);
  addWallLantern(group, 1.1, 2.85, 3.04);
  addDownspout(group, 4.62, 3.12, 5.02);
  const crossMat = material(PALETTE.teal);
  const crossV = new Mesh(new BoxGeometry(0.34, 1.0, 0.12), crossMat);
  crossV.position.set(0, 4.45, 3.06);
  group.add(crossV);
  const crossH = new Mesh(new BoxGeometry(1.0, 0.34, 0.12), crossMat);
  crossH.position.set(0, 4.45, 3.06);
  group.add(crossH);

  // Задняя стена клиники: фронтон, служебный вход, окна и фонарь.
  const back = addWallPanel(group, 'back', 4.5, 3);
  addGableInfill(back, 9, 1.63, 5.0, PALETTE.wallWhite, plasterTexture());
  box(back, 2.6, 0.16, 0.9, PALETTE.stone, 0, 0.08, 0.55, brickTexture(1, 1));
  addDoor(back, 0, 0, PALETTE.woodDark, 1.0, 2.05);
  for (const x of [-2.75, 2.75]) {
    addWindow(back, x, 2.5, 0, 0.85, 1.05);
  }
  addWallLantern(back, -1.05, 2.8, 0.02);
  addDownspout(back, -4.4, 0.08, 5.04);

  // Боковые стены: по два окна и труба у заднего угла.
  for (const face of ['left', 'right'] as const) {
    const side = addWallPanel(group, face, 4.5, 3);
    for (const x of [-1.5, 1.5]) {
      addWindow(side, x, 2.5, 0, 0.85, 1.05);
    }
    addDownspout(side, face === 'left' ? -2.78 : 2.78, 0.08, 5.04);
  }

  group.position.set(def.x, terrainHeightAt(def.x, def.z), def.z);
  group.rotation.y = def.rotation;
  return {
    group,
    collider: buildingCollider(def),
  };
}

function well(): { group: Group; collider: Collider } {
  const group = new Group();
  const { x, z } = WELL_POSITION;
  group.position.set(x, terrainHeightAt(x, z), z);
  cylinder(group, 1.55, 1.75, 0.9, PALETTE.stone, 0, 0.45, 0);
  cylinder(group, 1.72, 1.8, 0.16, PALETTE.stoneDark, 0, 0.94, 0);
  const water = new Mesh(
    new CircleGeometry(1.3, 20),
    toonMaterial(PALETTE.waterDeep),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.86;
  group.add(water);
  for (const side of [-1.25, 1.25]) {
    cylinder(group, 0.12, 0.14, 2.8, PALETTE.woodDark, side, 1.85, 0);
  }
  gableRoof(group, 3.3, 2.6, 3.15, 0.9, PALETTE.roof);
  const windlass = new Mesh(
    new CylinderGeometry(0.1, 0.1, 2.35, 8),
    material(PALETTE.wood),
  );
  windlass.rotation.z = Math.PI / 2;
  windlass.position.set(0, 2.85, 0);
  group.add(windlass);
  const rope = new Mesh(
    new CylinderGeometry(0.022, 0.022, 0.62, 5),
    material(0x5d4934),
  );
  rope.position.set(0, 2.55, 0);
  group.add(rope);
  const bucket = new Mesh(
    new CylinderGeometry(0.24, 0.2, 0.38, 8),
    material(PALETTE.wood),
  );
  bucket.position.set(0, 2.05, 0);
  group.add(bucket);
  const handle = new Mesh(
    new TorusGeometry(0.2, 0.018, 5, 10, Math.PI),
    material(PALETTE.woodDark),
  );
  handle.position.set(0, 2.26, 0);
  group.add(handle);
  return { group, collider: boxCollider(x, z, WELL_COLLIDER, WELL_COLLIDER) };
}

export function createNoticeBoardModel(): { group: Group; collider: Collider } {
  const group = new Group();
  const { x, z, rotation } = NOTICE_BOARD;
  group.position.set(x, terrainHeightAt(x, z), z);
  group.rotation.y = rotation;
  for (const side of [-1.1, 1.1]) {
    cylinder(group, 0.09, 0.11, 2.3, PALETTE.woodDark, side, 1.15, 0);
  }
  box(group, 2.8, 1.5, 0.14, PALETTE.wood, 0, 1.75, 0);
  box(group, 2.5, 1.2, 0.06, 0xefe3c8, 0, 1.75, 0.09);
  for (const [px, py, rotation] of [
    [-0.72, 1.9, -0.03],
    [0.15, 2.0, 0.04],
    [0.72, 1.55, -0.02],
  ] as Array<[number, number, number]>) {
    const sheet = new Mesh(
      new PlaneGeometry(0.6, 0.8),
      toonMaterial(0xfff8e8),
    );
    sheet.position.set(px, py, 0.13);
    sheet.rotation.z = rotation;
    group.add(sheet);
  }
  addFacade(group, 'ОБЪЯВЛЕНИЯ', 1.9, 0.5, 0, 2.7, 0.09);
  return { group, collider: boxCollider(x, z, 3.2, 1.4) };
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

export function createVillage(assets?: WorldAssetLibrary): WorldPart {
  const group = new Group();
  group.name = 'village';
  const colliders: Collider[] = [];

  const workshopPart = workshop();
  const buildings = [
    townHall(),
    workshopPart,
    npcCafe(),
    npcHotel(),
    clinic(),
  ];
  for (const building of buildings) {
    group.add(building.group);
    colliders.push(building.collider);
  }

  const wellPart = well();
  group.add(wellPart.group);
  colliders.push(wellPart.collider);

  const boardPart = createNoticeBoardModel();
  group.add(boardPart.group);
  colliders.push(boardPart.collider);

  for (const spot of BENCHES) {
    group.add(bench(spot.x, spot.z, spot.rotation));
    const longAlongX = Math.abs(Math.sin(spot.rotation)) < 0.5;
    const benchDepth = longAlongX ? 0.8 : 2.5;
    colliders.push(
      boxCollider(
        spot.x,
        spot.z,
        longAlongX ? 2.5 : 0.8,
        benchDepth,
      ),
    );
  }

  for (const bed of FLOWER_BEDS) {
    group.add(flowerBed(bed.x, bed.z));
  }

  const cart = createCart();
  cart.position.set(CART.x, terrainHeightAt(CART.x, CART.z), CART.z);
  cart.rotation.y = CART.rotation;
  group.add(cart);
  colliders.push(
    boxCollider(
      CART.x,
      CART.z,
      2.1,
      1.4,
      0,
      terrainHeightAt(CART.x, CART.z) + 1.2,
    ),
  );

  for (const stall of STALLS) {
    const table = createMarketStall();
    table.scale.setScalar(0.55);
    table.position.set(stall.x, terrainHeightAt(stall.x, stall.z), stall.z);
    table.rotation.y = stall.rotation;
    group.add(table);
    colliders.push(
      boxCollider(
        stall.x,
        stall.z,
        1.6,
        1.6,
        0,
        terrainHeightAt(stall.x, stall.z) + 1.5,
      ),
    );
  }

  for (const spot of POTTED_PLANTS) {
    const pot = createPottedPlant();
    pot.position.set(spot.x, terrainHeightAt(spot.x, spot.z), spot.z);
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

  // Ярмарочные навесы на площади.
  for (const canopy of CANOPIES) {
    marketCanopy(
      group,
      colliders,
      canopy.x,
      canopy.z,
      canopy.colorA,
      canopy.colorB,
    );
  }

  // Гирлянды и флажки над площадью и у входа в отель.
  for (const garland of GARLANDS) {
    placeGarland(
      group,
      garland.x1,
      garland.z1,
      garland.x2,
      garland.z2,
      garland.height,
    );
  }

  // Бельё во дворах (в стороне от дорог и заборов).
  for (const lineDef of CLOTHESLINES) {
    const line = createLaundryLine(lineDef.length);
    line.position.set(
      lineDef.x,
      terrainHeightAt(lineDef.x, lineDef.z),
      lineDef.z,
    );
    line.rotation.y = lineDef.rotation;
    group.add(line);
  }

  // Мешки у мельницы и корзины у причала.
  for (const [x, z, rotation] of [
    [-108.4, 20.4, 0.4],
    [-108.1, 18.3, 1.3],
  ] as Array<[number, number, number]>) {
    const sacks = createSackPile();
    sacks.position.set(x, terrainHeightAt(x, z), z);
    sacks.rotation.y = rotation;
    group.add(sacks);
  }
  const windmillBarrel = createBarrel();
  windmillBarrel.position.set(-108.9, terrainHeightAt(-108.9, 22.1), 22.1);
  group.add(windmillBarrel);
  for (const [x, z] of [[-38.4, 95.1], [-36.9, 95.6]] as Array<[number, number]>) {
    const basket = createBasket();
    basket.position.set(x, groundHeightAt(x, z), z);
    group.add(basket);
  }

  // Овощи и корзины на прилавках.
  if (assets) {
    const produce: TemplatePlacement[] = [];
    const crops = ['crop_pumpkin', 'crop_carrot', 'crop_melon', 'crop_turnip'];
    STALLS.forEach(({ x: sx, z: sz, rotation: rot }, stallIndex) => {
      for (let i = 0; i < 4; i += 1) {
        const along = -0.55 + i * 0.36;
        const px = sx + Math.cos(rot) * along + Math.sin(rot) * 0.12;
        const pz = sz - Math.sin(rot) * along + Math.cos(rot) * 0.12;
        produce.push({
          templateId: crops[(stallIndex + i) % crops.length],
          x: px,
          z: pz,
          y: terrainHeightAt(sx, sz) + 1.02,
          rotation: i * 1.3,
          scale: 0.34,
        });
      }
    });
    group.add(buildTemplateBatch(assets, produce));
  }

  // Декоративные заборчики (без коллайдеров): только явные линии из
  // villageLayout, без «автоограждений» по AABB повёрнутых участков.
  if (assets) {
    for (const fence of GARDEN_FENCES) {
      group.add(buildFenceRun(assets, fence.corners));
    }
  }

  const windows = new WindowGlow();
  windows.collect(group);
  batchStaticGroup(group, { name: 'village', shadowMinCount: 20 });
  // Окна после склейки живут в общих бакетах — пересобираем ссылки на материалы.
  windows.collect(group);

  return {
    group,
    colliders,
    setNight: (night: number) => windows.update(night),
  };
}
