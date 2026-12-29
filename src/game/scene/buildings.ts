import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshToonMaterial,
  PlaneGeometry,
  Quaternion,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BUSINESS_DEFS } from '../../data/balance';
import { BUSINESS_FOOTPRINTS } from '../../data/businesses';
import { PLOT_BY_ID, PLOT_DEFS, plotLocalToWorld } from '../../data/plots';
import { PLOT_BACK_FENCE_OMIT } from '../../data/villageLayout';
import type { BusinessState, BusinessType, PlotDef, PlotState } from '../../data/types';
import { terrainHeightAt } from '../world/heightfield';
import { boxCollider, type Collider } from '../worldTypes';
import { batchStaticGroup } from './batch';
import { flatStandard, toonMaterial } from './materials';
import { PALETTE } from './palette';
import { createBarrel, createCrate, createPottedPlant } from './props';
import { makeFacadeSign } from './text';
import {
  brickTexture,
  detailTexture,
  dirtTexture,
  doorTexture,
  fitShapeUv,
  normalOf,
  plasterTexture,
  roofTexture,
} from './textures';
import { WindowGlow } from './windows';

function makeMaterial(color: number, map: Texture | null = null): MeshToonMaterial {
  return toonMaterial(color, {
    map,
    normalMap: map ? normalOf(map) : null,
  });
}

function box(
  group: Group,
  width: number,
  height: number,
  depth: number,
  material: Material,
  x: number,
  y: number,
  z: number,
): Mesh {
  const mesh = new Mesh(new BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function roundedBox(
  group: Group,
  width: number,
  height: number,
  depth: number,
  material: Material,
  x: number,
  y: number,
  z: number,
  radius = 0.18,
): Mesh {
  const mesh = new Mesh(
    new RoundedBoxGeometry(width, height, depth, 2, radius),
    material,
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
  material: Material,
  x: number,
  y: number,
  z: number,
): Mesh {
  const mesh = new Mesh(
    new CylinderGeometry(radiusTop, radiusBottom, height, 8),
    material,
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
  material: Material,
): void {
  const angle = Math.atan2(height, width / 2);
  const slopeLength = Math.hypot(width / 2, height) + 0.5;
  const left = box(
    group,
    slopeLength,
    0.22,
    depth + 0.5,
    material,
    -width / 4,
    baseY + height / 2,
    0,
  );
  left.rotation.z = angle;
  const right = box(
    group,
    slopeLength,
    0.22,
    depth + 0.5,
    material,
    width / 4,
    baseY + height / 2,
    0,
  );
  right.rotation.z = -angle;
  // Коньковый брус закрывает стык скатов и даёт тень на черепице.
  box(group, 0.36, 0.22, depth + 0.62, material, 0, baseY + height + 0.02, 0);
}

function gableWall(
  group: Group,
  width: number,
  baseY: number,
  height: number,
  z: number,
  material: Material,
  back = false,
): void {
  const shape = new Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const mesh = new Mesh(fitShapeUv(new ShapeGeometry(shape)), material);
  mesh.position.set(0, baseY, z);
  if (back) mesh.rotation.y = Math.PI;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
}

/** Локальная стена: +Z наружу, +X вдоль стены; внутри работают те же door/windowRow. */
function wallPanel(
  parent: Group,
  face: 'back' | 'left' | 'right',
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

function flowerBoxAt(
  group: Group,
  x: number,
  y: number,
  z: number,
): void {
  box(
    group,
    0.95,
    0.24,
    0.3,
    makeMaterial(PALETTE.woodDark),
    x,
    y,
    z,
  );
  for (let i = 0; i < 3; i += 1) {
    const bloom = new Mesh(
      new SphereGeometry(0.1, 6, 5),
      makeMaterial(i === 1 ? PALETTE.mustard : PALETTE.coral),
    );
    bloom.position.set(x - 0.26 + i * 0.26, y + 0.19, z + 0.04);
    group.add(bloom);
  }
}

function windowRow(
  group: Group,
  xs: number[],
  y: number,
  z: number,
  glow: boolean,
  width = 0.85,
  height = 1.05,
  withFlowers = false,
): void {
  const frame = makeMaterial(PALETTE.woodDark);
  for (const x of xs) {
    box(group, width + 0.26, height + 0.26, 0.16, frame, x, y, z);
    // Окна светятся ночью только у открытых бизнесов.
    const pane = box(
      group,
      width,
      height,
      0.1,
      flatStandard(0x4f7183, 0.28),
      x,
      y,
      z + 0.06,
    );
    pane.userData.windowLit = glow;
    box(group, 0.07, height, 0.05, frame, x, y, z + 0.12);
    box(group, width, 0.07, 0.05, frame, x, y + height * 0.06, z + 0.12);
    box(
      group,
      width + 0.36,
      0.12,
      0.32,
      frame,
      x,
      y - height / 2 - 0.11,
      z + 0.12,
    );
    // Ставни по бокам окна: добавляют фасаду масштаб и глубину.
    const shutterWidth = width * 0.42;
    const shutterOffset = (width + 0.26) / 2 + shutterWidth / 2 + 0.03;
    for (const side of [-1, 1]) {
      box(
        group,
        shutterWidth,
        height + 0.1,
        0.08,
        frame,
        x + side * shutterOffset,
        y,
        z + 0.03,
      );
    }
    if (withFlowers) {
      flowerBoxAt(group, x, y - height / 2 - 0.27, z + 0.2);
    }
  }
}

function downspout(
  group: Group,
  x: number,
  z: number,
  topY: number,
  bottomY: number,
  material: Material,
): void {
  box(group, 0.11, topY - bottomY, 0.11, material, x, (topY + bottomY) / 2, z);
  box(group, 0.2, 0.12, 0.2, material, x, topY, z);
  box(group, 0.18, 0.14, 0.18, material, x, bottomY + 0.07, z);
}

function door(
  group: Group,
  x: number,
  z: number,
  color: number,
  width = 1.15,
  height = 2.1,
): void {
  const frame = makeMaterial(PALETTE.woodDark);
  box(group, width + 0.24, height + 0.14, 0.16, frame, x, (height + 0.14) / 2, z);
  const panel = new Mesh(
    new RoundedBoxGeometry(width, height, 0.14, 2, 0.05),
    makeMaterial(color, doorTexture()),
  );
  panel.position.set(x, height / 2, z + 0.07);
  panel.castShadow = true;
  panel.receiveShadow = true;
  group.add(panel);
  const knob = new Mesh(new SphereGeometry(0.055, 6, 5), makeMaterial(PALETTE.mustard));
  knob.position.set(x + width * 0.32, height * 0.5, z + 0.16);
  group.add(knob);
  box(
    group,
    width + 0.6,
    0.12,
    0.5,
    makeMaterial(PALETTE.stone),
    x,
    0.06,
    z + 0.32,
  );
}

function facadeSign(
  group: Group,
  text: string,
  width: number,
  height: number,
  y: number,
  z: number,
): void {
  const sign = makeFacadeSign(text, width, height);
  sign.position.set(0, y, z);
  group.add(sign);
}

function signBacking(
  group: Group,
  width: number,
  height: number,
  y: number,
  z: number,
): void {
  box(
    group,
    width + 0.26,
    height + 0.26,
    0.06,
    makeMaterial(PALETTE.mustard),
    0,
    y,
    z - 0.05,
  );
}

function awning(
  group: Group,
  width: number,
  z: number,
  y: number,
  colorA: number,
  colorB: number,
): void {
  const stripes = 7;
  const stripeWidth = width / stripes;
  const materialA = makeMaterial(colorA);
  const materialB = makeMaterial(colorB);
  for (let i = 0; i < stripes; i += 1) {
    const stripe = box(
      group,
      stripeWidth + 0.02,
      0.09,
      1.4,
      i % 2 === 0 ? materialA : materialB,
      -width / 2 + stripeWidth / 2 + i * stripeWidth,
      y,
      z,
    );
    stripe.rotation.x = -0.22;
    box(
      group,
      stripeWidth + 0.02,
      0.18,
      0.06,
      i % 2 === 0 ? materialA : materialB,
      -width / 2 + stripeWidth / 2 + i * stripeWidth,
      y - 0.2,
      z + 0.68,
    );
  }
}

function chimney(group: Group, x: number, y: number, z: number): void {
  box(group, 0.55, 1.7, 0.55, makeMaterial(PALETTE.stoneDark, brickTexture(1, 1)), x, y, z);
  box(group, 0.7, 0.16, 0.7, makeMaterial(PALETTE.stone, brickTexture(1, 1)), x, y + 0.93, z);
}

function rooftopSign(
  group: Group,
  text: string,
  width: number,
  height: number,
  y: number,
  z: number,
): void {
  signBacking(group, width, height, y, z);
  facadeSign(group, text, width, height, y, z);
  const post = makeMaterial(PALETTE.woodDark);
  for (const x of [-width * 0.32, width * 0.32]) {
    box(group, 0.08, 0.7, 0.08, post, x, y - height / 2 - 0.3, z - 0.06);
  }
}

function wallLantern(group: Group, x: number, y: number, z: number): void {
  const metal = makeMaterial(PALETTE.woodDark);
  box(group, 0.07, 0.4, 0.07, metal, x, y + 0.26, z + 0.04);
  box(group, 0.34, 0.08, 0.34, metal, x, y + 0.2, z + 0.14);
  box(group, 0.34, 0.08, 0.34, metal, x, y - 0.2, z + 0.14);
  const pane = box(
    group,
    0.26,
    0.32,
    0.26,
    makeMaterial(PALETTE.lampGlow),
    x,
    y,
    z + 0.14,
  );
  pane.userData.windowLit = true;
}

function cafeTable(group: Group, x: number, z: number): void {
  cylinder(group, 0.44, 0.44, 0.08, makeMaterial(PALETTE.wood), x, 0.72, z);
  cylinder(group, 0.06, 0.09, 0.7, makeMaterial(PALETTE.woodDark), x, 0.35, z);
  cylinder(group, 0.28, 0.34, 0.07, makeMaterial(PALETTE.stoneDark), x, 0.035, z);
  cylinder(group, 0.03, 0.03, 1.6, makeMaterial(PALETTE.woodDark), x, 1.45, z);
  const canopy = new Mesh(
    new ConeGeometry(0.95, 0.45, 8),
    makeMaterial(PALETTE.coral),
  );
  canopy.position.set(x, 2.24, z);
  canopy.castShadow = true;
  group.add(canopy);
  const tip = new Mesh(new SphereGeometry(0.08, 6, 5), makeMaterial(PALETTE.mustard));
  tip.position.set(x, 2.5, z);
  group.add(tip);
}

function basket(group: Group, x: number, z: number): void {
  cylinder(group, 0.36, 0.28, 0.36, makeMaterial(PALETTE.wood), x, 0.18, z);
  for (let i = 0; i < 3; i += 1) {
    const fruit = new Mesh(
      new SphereGeometry(0.12, 6, 5),
      makeMaterial(i === 1 ? PALETTE.mustard : PALETTE.coral),
    );
    fruit.position.set(x - 0.14 + i * 0.14, 0.4, z);
    group.add(fruit);
  }
}

function suitcase(
  group: Group,
  x: number,
  z: number,
  color: number,
): void {
  const bag = new Mesh(
    new RoundedBoxGeometry(0.55, 0.4, 0.24, 2, 0.05),
    makeMaterial(color),
  );
  bag.position.set(x, 0.2, z);
  bag.castShadow = true;
  bag.receiveShadow = true;
  group.add(bag);
  const handle = new Mesh(
    new TorusGeometry(0.13, 0.022, 5, 10, Math.PI),
    makeMaterial(PALETTE.woodDark),
  );
  handle.position.set(x, 0.41, z);
  group.add(handle);
}

function balcony(group: Group, x: number): void {
  const rail = makeMaterial(PALETTE.woodDark);
  box(
    group,
    3.1,
    0.16,
    1.1,
    makeMaterial(PALETTE.wallWhite),
    x,
    3.95,
    4,
  );
  for (const dx of [-1.35, -0.7, 0, 0.7, 1.35]) {
    box(group, 0.08, 0.82, 0.08, rail, x + dx, 4.43, 4.45);
  }
  box(group, 3.1, 0.1, 0.1, rail, x, 4.86, 4.45);
}

function conditionTint(hex: number, condition: number): number {
  return new Color(hex)
    .lerp(new Color(0x7a7269), Math.max(0, (100 - condition) / 170))
    .getHex();
}

function cafeModel(business: BusinessState): Group {
  const group = new Group();
  const wall = makeMaterial(
    conditionTint(PALETTE.wall, business.condition),
    plasterTexture(),
  );
  const trim = makeMaterial(PALETTE.woodDark);
  const roof = makeMaterial(PALETTE.roof, roofTexture());

  roundedBox(group, 7.2, 3.8, 4.8, wall, 0, 1.9, 0, 0.22);
  box(group, 7.5, 0.32, 5.1, makeMaterial(PALETTE.stoneDark, brickTexture(5, 1)), 0, 0.16, 0);
  gableRoof(group, 7.8, 5.4, 3.85, 1.8, roof);
  gableWall(group, 7.8, 3.82, 1.78, 2.72, wall);
  gableWall(group, 7.8, 3.82, 1.78, -2.72, wall, true);
  box(group, 7.5, 0.22, 5, trim, 0, 3.82, 0);

  door(group, 0, 2.46, PALETTE.woodDark, 1.05, 2);
  windowRow(
    group,
    [-2.25, 2.25],
    2,
    2.46,
    business.open,
    0.95,
    1,
    business.level >= 2,
  );
  awning(group, 5.2, 3.02, 2.95, PALETTE.coral, PALETTE.wallWhite);
  facadeSign(group, 'КОФЕЙНЯ', 4, 0.8, 3.5, 2.5);
  chimney(group, 2.35, 5.15, -0.9);
  downspout(group, 3.74, 2.55, 3.82, 0.1, trim);
  wallLantern(group, -3.28, 2.75, 2.46);

  // Задняя и боковые стены: окна, служебная дверь, фонарь и водостоки.
  const back = wallPanel(group, 'back', 3.6, 2.4);
  door(back, 0, 0, PALETTE.woodDark, 0.95, 2);
  windowRow(back, [-1.95, 1.95], 2, 0, business.open, 0.8, 0.95, business.level >= 2);
  wallLantern(back, -1.12, 2.68, 0.02);
  downspout(back, -3.4, 0.08, 3.82, 0.1, trim);
  for (const face of ['left', 'right'] as const) {
    const side = wallPanel(group, face, 3.6, 2.4);
    windowRow(side, [-1.2, 1.2], 2, 0, business.open, 0.8, 0.95, business.level >= 2);
    downspout(side, face === 'left' ? -2.3 : 2.3, 0.08, 3.82, 0.1, trim);
  }

  cafeTable(group, -2.2, 3.55);
  cafeTable(group, 2.2, 3.55);
  for (const x of [-1.05, 1.05]) {
    const pot = createPottedPlant();
    pot.position.set(x, 0, 2.75);
    group.add(pot);
  }

  if (business.level >= 2) {
    rooftopSign(group, 'ЛУЧШЕЕ КОФЕ', 3.8, 0.62, 6.2, 0.8);
  }
  if (business.level >= 3) {
    signBacking(group, 4, 0.8, 3.5, 2.5);
    const pole = new Mesh(
      new CylinderGeometry(0.04, 0.04, 2, 5),
      makeMaterial(PALETTE.mustard),
    );
    pole.position.set(-3.1, 5.2, -1.2);
    group.add(pole);
    const flag = box(
      group,
      1.1,
      0.6,
      0.04,
      makeMaterial(PALETTE.coral),
      -2.55,
      5.9,
      -1.2,
    );
    flag.rotation.y = 0.2;
  }
  return group;
}

function shopModel(business: BusinessState): Group {
  const group = new Group();
  const wall = makeMaterial(
    conditionTint(PALETTE.wallWhite, business.condition),
    plasterTexture(),
  );
  const trim = makeMaterial(PALETTE.woodDark);
  const roof = makeMaterial(PALETTE.teal, roofTexture());

  roundedBox(group, 8.6, 4.3, 5.6, wall, 0, 2.15, 0, 0.2);
  box(group, 8.9, 0.32, 5.9, makeMaterial(PALETTE.stoneDark, brickTexture(6, 1)), 0, 0.16, 0);
  gableRoof(group, 9.2, 6.2, 4.32, 1.5, roof);
  gableWall(group, 9.2, 4.3, 1.48, 2.82, wall);
  gableWall(group, 9.2, 4.3, 1.48, -2.82, wall, true);
  box(group, 8.9, 0.22, 5.8, trim, 0, 4.3, 0);

  door(group, 0, 2.82, PALETTE.woodDark, 1.3, 2.3);
  windowRow(group, [-2.5, 2.5], 1.95, 2.82, business.open, 1.4, 1.5);
  windowRow(group, [-3.35, 3.35], 3.55, 2.83, business.open, 0.72, 0.78);
  awning(group, 6.6, 3.35, 2.9, PALETTE.mustard, PALETTE.wallWhite);
  facadeSign(
    group,
    business.level >= 3 ? 'УНИВЕРМАГ' : 'МАГАЗИН',
    4.2,
    0.8,
    3.9,
    2.86,
  );
  chimney(group, 2.7, 5.6, -1.1);
  downspout(group, 4.42, 2.94, 4.28, 0.1, trim);
  wallLantern(group, -4.0, 2.8, 2.82);

  // Задняя и боковые стены магазина.
  const back = wallPanel(group, 'back', 4.3, 2.8);
  door(back, 0, 0, PALETTE.woodDark, 1.2, 2.15);
  windowRow(back, [-2.25, 2.25], 1.95, 0, business.open, 1.0, 1.2, business.level >= 2);
  windowRow(back, [-2.25, 2.25], 3.5, 0, business.open, 0.72, 0.78);
  wallLantern(back, -1.05, 2.8, 0.02);
  downspout(back, -4.08, 0.08, 4.32, 0.1, trim);
  for (const face of ['left', 'right'] as const) {
    const side = wallPanel(group, face, 4.3, 2.8);
    windowRow(side, [-1.35, 1.35], 2.0, 0, business.open, 0.85, 1.1, business.level >= 2);
    windowRow(side, [-1.35, 1.35], 3.55, 0, business.open, 0.68, 0.75);
    downspout(side, face === 'left' ? -2.66 : 2.66, 0.08, 4.32, 0.1, trim);
  }

  const crate = createCrate();
  crate.position.set(-3.5, 0, 3.2);
  group.add(crate);
  const smallCrate = createCrate();
  smallCrate.scale.setScalar(0.72);
  smallCrate.position.set(-2.75, 0, 3.75);
  group.add(smallCrate);
  const barrel = createBarrel();
  barrel.position.set(3.55, 0, 3.2);
  group.add(barrel);
  basket(group, -3.05, 4.05);
  basket(group, 3.05, 4.05);

  if (business.level >= 2) {
    box(group, 2.4, 1.8, 2.2, makeMaterial(PALETTE.stone), -2.9, 5.2, -1.2);
    box(group, 2.5, 0.2, 2.3, trim, -2.9, 6.2, -1.2);
  }
  if (business.level >= 3) {
    signBacking(group, 4.2, 0.8, 3.9, 2.86);
  }
  return group;
}

function hotelModel(business: BusinessState): Group {
  const group = new Group();
  const wall = makeMaterial(
    conditionTint(PALETTE.wall, business.condition),
    plasterTexture(),
  );
  const trim = makeMaterial(PALETTE.woodDark);
  const roof = makeMaterial(PALETTE.waterDeep, roofTexture());

  roundedBox(group, 11, 6.6, 7, wall, 0, 3.3, 0, 0.24);
  box(group, 11.4, 0.4, 7.4, makeMaterial(PALETTE.stoneDark, brickTexture(8, 1)), 0, 0.2, 0);
  gableRoof(group, 11.8, 7.8, 6.55, 2, roof);
  gableWall(group, 11.8, 6.52, 1.98, 3.52, wall);
  gableWall(group, 11.8, 6.52, 1.98, -3.52, wall, true);
  box(group, 11.4, 0.22, 7.6, trim, 0, 6.55, 0);

  door(group, 0, 3.56, PALETTE.woodDark, 1.5, 2.5);
  windowRow(
    group,
    [-4, -1.35, 1.35, 4],
    2.1,
    3.56,
    business.open,
    0.9,
    1.1,
    business.level >= 2,
  );
  windowRow(
    group,
    [-4, -1.35, 1.35, 4],
    4.95,
    3.56,
    business.open,
    0.9,
    1.1,
    business.level >= 2,
  );
  windowRow(group, [0], 7.1, 3.54, business.open, 0.9, 0.8);
  facadeSign(
    group,
    business.level >= 3 ? 'ГРАНД-ОТЕЛЬ' : 'ОТЕЛЬ',
    5,
    1,
    5.8,
    3.56,
  );

  balcony(group, -2.7);
  balcony(group, 2.7);

  box(group, 2.2, 0.05, 0.9, makeMaterial(PALETTE.coral), 0, 0.025, 3.95);
  suitcase(group, 1.3, 3.85, PALETTE.coral);
  suitcase(group, 1.9, 3.75, PALETTE.teal);
  wallLantern(group, -1.4, 3.05, 3.52);
  downspout(group, 5.62, 3.64, 6.5, 0.14, trim);

  // Задняя стена отеля: служебный вход, окна двух этажей, аттик и фонари.
  const back = wallPanel(group, 'back', 5.5, 3.52);
  door(back, 0, 0, PALETTE.woodDark, 1.35, 2.3);
  windowRow(
    back,
    [-4.2, -2.15, 2.15, 4.2],
    2.1,
    0,
    business.open,
    0.85,
    1.05,
    business.level >= 2,
  );
  windowRow(back, [-4.2, -2.15, 2.15, 4.2], 4.95, 0, business.open, 0.85, 1.05);
  windowRow(back, [0], 7.1, 0, business.open, 0.8, 0.8);
  wallLantern(back, -1.2, 3.05, 0.02);
  wallLantern(back, 1.2, 3.05, 0.02);
  downspout(back, -5.28, 0.08, 6.55, 0.14, trim);

  // Боковые стены: два окна на этаж и труба у заднего угла.
  for (const face of ['left', 'right'] as const) {
    const side = wallPanel(group, face, 5.5, 3.52);
    windowRow(side, [-1.75, 1.75], 2.1, 0, business.open, 0.85, 1.05, business.level >= 2);
    windowRow(side, [-1.75, 1.75], 4.95, 0, business.open, 0.85, 1.05);
    downspout(side, face === 'left' ? -3.34 : 3.34, 0.08, 6.55, 0.14, trim);
  }

  if (business.level >= 2) {
    box(group, 3, 0.12, 1.4, makeMaterial(PALETTE.teal), 0, 3.3, 4.15);
    for (const x of [-1.3, 1.3]) {
      box(group, 0.08, 3.2, 0.08, trim, x, 1.6, 4.7);
    }
  }
  if (business.level >= 3) {
    signBacking(group, 5, 1, 5.8, 3.56);
    const star = new Mesh(
      new SphereGeometry(0.25, 7, 5),
      toonMaterial(PALETTE.mustard, {
        emissive: PALETTE.mustard,
        emissiveIntensity: 0.35,
      }),
    );
    star.position.set(0, 7.85, 3.56);
    group.add(star);
  }
  return group;
}

function bakeryModel(business: BusinessState): Group {
  const group = new Group();
  const wall = makeMaterial(
    conditionTint(PALETTE.bakeryWall, business.condition),
    plasterTexture(),
  );
  const trim = makeMaterial(PALETTE.woodDark);
  const roof = makeMaterial(PALETTE.bakeryRoof, roofTexture());

  roundedBox(group, 7.2, 3.6, 4.8, wall, 0, 1.8, 0, 0.22);
  box(group, 7.5, 0.32, 5.1, makeMaterial(PALETTE.stoneDark, brickTexture(5, 1)), 0, 0.16, 0);
  gableRoof(group, 7.8, 5.4, 3.65, 1.7, roof);
  gableWall(group, 7.8, 3.62, 1.68, 2.72, wall);
  gableWall(group, 7.8, 3.62, 1.68, -2.72, wall, true);
  box(group, 7.5, 0.22, 5, trim, 0, 3.62, 0);

  door(group, 0, 2.46, PALETTE.woodDark, 1.05, 2);
  windowRow(
    group,
    [-2.25, 2.25],
    1.95,
    2.46,
    business.open,
    0.95,
    1,
    business.level >= 2,
  );
  awning(group, 5.2, 3, 2.95, PALETTE.mustard, PALETTE.wallWhite);
  facadeSign(
    group,
    business.level >= 3 ? 'ХЛЕБОБУЛОЧНАЯ' : 'ПЕКАРНЯ',
    4,
    0.8,
    3.35,
    2.5,
  );
  chimney(group, 2.35, 4.85, -0.9);
  downspout(group, 3.74, 2.55, 3.62, 0.1, trim);
  wallLantern(group, -3.28, 2.7, 2.46);

  // Задняя и боковые стены пекарни.
  const back = wallPanel(group, 'back', 3.6, 2.4);
  door(back, 0, 0, PALETTE.woodDark, 0.95, 2);
  windowRow(back, [-1.95, 1.95], 1.95, 0, business.open, 0.8, 0.95, business.level >= 2);
  wallLantern(back, -1.12, 2.65, 0.02);
  downspout(back, -3.4, 0.08, 3.64, 0.1, trim);
  for (const face of ['left', 'right'] as const) {
    const side = wallPanel(group, face, 3.6, 2.4);
    windowRow(side, [-1.2, 1.2], 1.95, 0, business.open, 0.8, 0.95, business.level >= 2);
    downspout(side, face === 'left' ? -2.3 : 2.3, 0.08, 3.64, 0.1, trim);
  }

  basket(group, -2.45, 3.35);
  basket(group, 2.45, 3.35);

  if (business.level >= 2) {
    rooftopSign(group, 'СВЕЖАЯ ВЫПЕЧКА', 4.4, 0.62, 6.05, 0.8);
  }
  if (business.level >= 3) {
    signBacking(group, 4, 0.8, 3.35, 2.5);
    const pretzel = new Mesh(
      new TorusGeometry(0.42, 0.12, 5, 12),
      toonMaterial(PALETTE.mustard, {
        emissive: PALETTE.mustard,
        emissiveIntensity: 0.3,
      }),
    );
    pretzel.position.set(0, 4.6, 2.62);
    group.add(pretzel);
  }
  return group;
}

function barModel(business: BusinessState): Group {
  const group = new Group();
  const wall = makeMaterial(
    conditionTint(PALETTE.barWall, business.condition),
    plasterTexture(),
  );
  const trim = makeMaterial(PALETTE.woodDark);
  const roof = makeMaterial(PALETTE.barRoof, roofTexture());

  roundedBox(group, 8.4, 4.2, 5.2, wall, 0, 2.1, 0, 0.18);
  box(group, 8.7, 0.32, 5.5, makeMaterial(PALETTE.stoneDark, brickTexture(6, 1)), 0, 0.16, 0);
  box(group, 8.8, 0.3, 5.6, roof, 0, 4.35, 0);
  box(group, 8.8, 0.5, 0.22, trim, 0, 4.75, 2.7);
  box(group, 8.8, 0.5, 0.22, trim, 0, 4.75, -2.7);
  box(group, 0.22, 0.5, 5.4, trim, -4.35, 4.75, 0);
  box(group, 0.22, 0.5, 5.4, trim, 4.35, 4.75, 0);

  door(group, 0, 2.72, PALETTE.woodDark, 1.3, 2.25);
  windowRow(
    group,
    [-2.55, 2.55],
    1.9,
    2.72,
    business.open,
    1.35,
    1.35,
  );
  awning(group, 6.4, 3, 2.85, PALETTE.teal, PALETTE.woodDark);
  facadeSign(
    group,
    business.level >= 3 ? 'НОЧНОЙ БАР' : 'БАР',
    4.2,
    0.85,
    3.55,
    2.76,
  );
  wallLantern(group, -3.55, 2.55, 2.72);
  wallLantern(group, 3.55, 2.55, 2.72);
  downspout(group, 4.32, 2.68, 4.32, 0.1, trim);

  // Задняя и боковые стены бара: вход, окна и фонари.
  const back = wallPanel(group, 'back', 4.2, 2.6);
  door(back, 0, 0, PALETTE.woodDark, 1.25, 2.2);
  windowRow(back, [-2.05, 2.05], 1.9, 0, business.open, 0.95, 1.2);
  wallLantern(back, -1.15, 2.65, 0.02);
  wallLantern(back, 1.15, 2.65, 0.02);
  downspout(back, -3.96, 0.08, 4.32, 0.1, trim);
  for (const face of ['left', 'right'] as const) {
    const side = wallPanel(group, face, 4.2, 2.6);
    windowRow(side, [-1.25, 1.25], 1.9, 0, business.open, 0.85, 1.15);
    downspout(side, face === 'left' ? -2.44 : 2.44, 0.08, 4.3, 0.1, trim);
  }

  const barrelLeft = createBarrel();
  barrelLeft.position.set(-3.65, 0, 3.3);
  group.add(barrelLeft);
  const barrelRight = createBarrel();
  barrelRight.position.set(3.65, 0, 3.3);
  group.add(barrelRight);

  for (const x of [-2.1, 2.1]) {
    cylinder(group, 0.46, 0.46, 0.08, makeMaterial(PALETTE.wood), x, 0.78, 3.5);
    cylinder(group, 0.06, 0.09, 0.74, makeMaterial(PALETTE.woodDark), x, 0.39, 3.5);
    cylinder(
      group,
      0.3,
      0.36,
      0.07,
      makeMaterial(PALETTE.stoneDark),
      x,
      0.035,
      3.5,
    );
    cylinder(
      group,
      0.24,
      0.24,
      0.08,
      makeMaterial(PALETTE.teal),
      x + 0.85,
      0.48,
      3.2,
    );
    cylinder(
      group,
      0.05,
      0.06,
      0.46,
      makeMaterial(PALETTE.woodDark),
      x + 0.85,
      0.24,
      3.2,
    );
  }

  if (business.level >= 2) {
    box(group, 4.2, 0.12, 1.5, makeMaterial(PALETTE.teal), 0, 4.66, 1.9);
    for (const x of [-1.9, 1.9]) {
      box(group, 0.08, 0.9, 0.08, trim, x, 5.12, 2.55);
    }
    box(group, 4.2, 0.08, 0.08, trim, 0, 5.55, 2.55);
  }
  if (business.level >= 3) {
    signBacking(group, 4.2, 0.85, 3.55, 2.76);
    const neon = new Mesh(
      new TorusGeometry(0.55, 0.09, 5, 14),
      toonMaterial(PALETTE.barNeon, {
        emissive: PALETTE.barNeon,
        emissiveIntensity: 0.8,
      }),
    );
    neon.position.set(0, 4.95, 2.72);
    group.add(neon);
  }
  return group;
}

function businessModel(type: BusinessType, business: BusinessState): Group {
  let group: Group;
  if (type === 'cafe') group = cafeModel(business);
  else if (type === 'shop') group = shopModel(business);
  else if (type === 'hotel') group = hotelModel(business);
  else if (type === 'bakery') group = bakeryModel(business);
  else group = barModel(business);
  // Бизнес — статичная модель до перестройки: склейка по материалам держит
  // число draw calls в бюджете даже когда застроены все участки.
  batchStaticGroup(group, { name: `business-${type}` });
  return group;
}

function constructionModel(): Group {
  const group = new Group();
  const dirt = new Mesh(
    new PlaneGeometry(13, 13),
    makeMaterial(0xffffff, dirtTexture()),
  );
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.y = 0.05;
  dirt.receiveShadow = true;
  group.add(dirt);
  const wood = makeMaterial(PALETTE.wood);
  for (const x of [-4.5, 4.5]) {
    for (const z of [-4.5, 4.5]) {
      const post = new Mesh(new BoxGeometry(0.24, 4.4, 0.24), wood);
      post.position.set(x, 2.2, z);
      post.castShadow = true;
      group.add(post);
    }
  }
  for (const y of [1.6, 3.4]) {
    box(group, 9.4, 0.16, 0.16, wood, 0, y, -4.5);
    box(group, 9.4, 0.16, 0.16, wood, 0, y, 4.5);
    box(group, 0.16, 0.16, 9.4, wood, -4.5, y, 0);
    box(group, 0.16, 0.16, 9.4, wood, 4.5, y, 0);
  }
  box(group, 5, 0.22, 5, wood, 0, 0.35, 0);
  const cranePost = new Mesh(
    new CylinderGeometry(0.18, 0.22, 7, 6),
    makeMaterial(PALETTE.mustard),
  );
  cranePost.position.set(5.8, 3.5, 5.8);
  cranePost.castShadow = true;
  group.add(cranePost);
  const arm = box(
    group,
    7.5,
    0.2,
    0.2,
    makeMaterial(PALETTE.mustard),
    2.2,
    7,
    5.8,
  );
  arm.castShadow = true;
  const sign = makeFacadeSign('СТРОЙКА', 4.2, 1.2, '#4a3b2a', '#f2dfb1');
  sign.position.set(0, 2.7, 4.75);
  group.add(sign);
  batchStaticGroup(group, { name: 'construction' });
  return group;
}

function rotatedCollider(
  plot: PlotDef,
  width: number,
  depth: number,
): Collider {
  const cos = Math.abs(Math.cos(plot.rotation));
  const sin = Math.abs(Math.sin(plot.rotation));
  const halfX = (width / 2) * cos + (depth / 2) * sin;
  const halfZ = (width / 2) * sin + (depth / 2) * cos;
  return boxCollider(plot.x, plot.z, halfX * 2, halfZ * 2);
}

function addOwnedStakes(group: Group, plot: PlotDef): void {
  const material = makeMaterial(PALETTE.coral);
  const y = terrainHeightAt(plot.x, plot.z) + 0.02;
  const half = plot.width / 2 - 0.8;
  for (const [localX, localZ] of [
    [-half, -half],
    [half, -half],
    [-half, half],
    [half, half],
  ]) {
    const point = plotLocalToWorld(plot, localX, localZ);
    const stake = new Mesh(new BoxGeometry(0.16, 1.2, 0.16), material);
    stake.position.set(point.x, y + 0.6, point.z);
    stake.castShadow = true;
    group.add(stake);
    const cap = new Mesh(new SphereGeometry(0.14, 5, 4), material);
    cap.position.set(point.x, y + 1.24, point.z);
    group.add(cap);
  }
}

function disposeGroup(group: Group): void {
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      const map = (material as Material & { map?: Texture }).map;
      // Кешированные текстуры сцены переживают пересборку зданий.
      if (map && map.userData.shared !== true) map.dispose();
      material.dispose();
    }
  });
  group.clear();
}

function instanceMatrix(
  plot: PlotDef,
  y: number,
  localX: number,
  localZ: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
): Matrix4 {
  const cos = Math.cos(plot.rotation);
  const sin = Math.sin(plot.rotation);
  const position = new Vector3(
    plot.x + localX * cos + localZ * sin,
    y,
    plot.z - localX * sin + localZ * cos,
  );
  const quaternion = new Quaternion().setFromAxisAngle(
    new Vector3(0, 1, 0),
    plot.rotation,
  );
  return new Matrix4().compose(
    position,
    quaternion,
    new Vector3(scaleX, scaleY, scaleZ),
  );
}

function instancedMesh(
  geometry: BufferGeometry,
  material: Material,
  matrices: Matrix4[],
  colors: Color[] | null,
  castShadow: boolean,
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
  if (colors) {
    colors.forEach((color, index) => mesh.setColorAt(index, color));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

function addEmptyPlotDecor(
  plot: PlotDef,
  fences: Matrix4[],
  bushes: Matrix4[],
  bushColors: Color[],
): void {
  const ground = terrainHeightAt(plot.x, plot.z) + 0.04;
  const halfWidth = plot.width / 2;
  const halfDepth = plot.depth / 2;
  const backZ = -halfDepth + 0.7;
  const span = plot.width - 2.4;
  // Задние заборы, которые пересекали бы дорогу, не ставим (см. villageLayout).
  if (!PLOT_BACK_FENCE_OMIT.has(plot.id)) {
    const posts = Math.max(2, Math.round(span / 0.9) + 1);
    for (let i = 0; i < posts; i += 1) {
      const localX = -span / 2 + (span * i) / (posts - 1);
      fences.push(
        instanceMatrix(plot, ground + 0.35, localX, backZ, 0.08, 0.7, 0.08),
      );
    }
    fences.push(instanceMatrix(plot, ground + 0.3, 0, backZ, span, 0.08, 0.06));
    fences.push(instanceMatrix(plot, ground + 0.58, 0, backZ, span, 0.08, 0.06));
  }

  const frontZ = halfDepth - 1;
  for (const localX of [-halfWidth + 2.1, halfWidth - 2.1]) {
    for (const [dx, dy, dz, size, shade] of [
      [0, 0.4, 0, 0.42, 0],
      [0.24, 0.52, 0.08, 0.32, 1],
      [-0.2, 0.56, -0.12, 0.28, 0],
    ] as Array<[number, number, number, number, number]>) {
      bushes.push(
        instanceMatrix(
          plot,
          ground + dy,
          localX + dx,
          frontZ + dz,
          size,
          size * 0.9,
          size,
        ),
      );
      bushColors.push(new Color(shade ? PALETTE.grass : PALETTE.grassDark));
    }
  }
}

export class PlotBuildings {
  readonly root = new Group();
  private readonly dynamic = new Group();
  private readonly pads = new Group();
  private readonly windows = new WindowGlow();
  private colliders: Collider[] = [];
  private night = 0;

  constructor() {
    this.root.name = 'plot-buildings';
    this.dynamic.name = 'plot-dynamic';
    this.root.add(this.pads, this.dynamic);
    this.buildPads();
  }

  private buildPads(): void {
    const padTexture = detailTexture().clone();
    padTexture.userData.shared = false;
    padTexture.repeat.set(5, 5);
    padTexture.needsUpdate = true;

    const geometry = new PlaneGeometry(1, 1);
    geometry.rotateX(-Math.PI / 2);
    const material = toonMaterial(0xb7d199, { map: padTexture });
    const pads = new InstancedMesh(geometry, material, PLOT_DEFS.length);
    const quaternion = new Quaternion();
    const matrix = new Matrix4();
    const scale = new Vector3();
    const position = new Vector3();
    const colors = [new Color(0xffffff), new Color(0xe9f2dc)];
    PLOT_DEFS.forEach((plot, index) => {
      position.set(plot.x, terrainHeightAt(plot.x, plot.z) + 0.04, plot.z);
      quaternion.setFromAxisAngle(new Vector3(0, 1, 0), plot.rotation);
      scale.set(plot.width - 0.7, 1, plot.depth - 0.7);
      matrix.compose(position, quaternion, scale);
      pads.setMatrixAt(index, matrix);
      pads.setColorAt(index, colors[index % 2]);
    });
    pads.instanceMatrix.needsUpdate = true;
    if (pads.instanceColor) pads.instanceColor.needsUpdate = true;
    pads.receiveShadow = true;
    this.pads.add(pads);
  }

  getColliders(): Collider[] {
    return this.colliders;
  }

  update(plots: Record<string, PlotState>): void {
    disposeGroup(this.dynamic);
    this.colliders = [];
    const fences: Matrix4[] = [];
    const bushes: Matrix4[] = [];
    const bushColors: Color[] = [];

    for (const plot of PLOT_DEFS) {
      const state = plots[plot.id];
      if (state?.business) {
        const constructing = state.business.constructionEndsCycle !== null;
        const group = constructing
          ? constructionModel()
          : businessModel(state.business.type, state.business);
        group.position.set(
          plot.x,
          terrainHeightAt(plot.x, plot.z) + 0.02,
          plot.z,
        );
        group.rotation.y = plot.rotation;
        this.dynamic.add(group);

        const footprint = constructing
          ? { width: 11, depth: 11 }
          : BUSINESS_FOOTPRINTS[state.business.type];
        this.colliders.push(
          rotatedCollider(plot, footprint.width, footprint.depth),
        );
        continue;
      }

      if (state && state.ownerId !== null) {
        addOwnedStakes(this.dynamic, plot);
      }
      addEmptyPlotDecor(plot, fences, bushes, bushColors);
    }

    if (fences.length > 0) {
      this.dynamic.add(
        instancedMesh(
          new BoxGeometry(1, 1, 1),
          makeMaterial(PALETTE.woodDark),
          fences,
          null,
          true,
        ),
      );
    }
    if (bushes.length > 0) {
      this.dynamic.add(
        instancedMesh(
          new SphereGeometry(1, 7, 5),
          toonMaterial(0xffffff),
          bushes,
          bushColors,
          true,
        ),
      );
    }

    this.windows.collect(this.dynamic);
    this.windows.update(this.night);
  }

  setNight(night: number): void {
    this.night = night;
    this.windows.update(night);
  }

  dispose(): void {
    disposeGroup(this.dynamic);
    disposeGroup(this.pads);
  }
}

export function plotOwnerColor(ownerId: string | null): string {
  if (!ownerId) return '#70825f';
  return ownerId === 'player' ? '#b4714f' : '#577d8c';
}

export function businessLabel(plot: PlotState): string {
  if (!plot.business) return 'Свободный участок';
  return BUSINESS_DEFS[plot.business.type].name;
}

export function businessPlotDef(plotId: string): PlotDef | undefined {
  return PLOT_BY_ID[plotId];
}
