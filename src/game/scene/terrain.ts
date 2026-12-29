import {
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
} from 'three';
import { SQUARE } from '../../data/plots';
import { TERRAIN_SIZE, WATER_LEVEL, WORLD_BOUNDS } from '../../data/world';
import { boxCollider, type WorldPart } from '../worldTypes';
import { terrainHeightAt, terrainSlopeAt } from '../world/heightfield';
import { PALETTE } from './palette';
import {
  cobbleRoughnessTexture,
  cobbleTexture,
  detailTexture,
  normalOf,
} from './textures';

const GRASS = new Color(0x78965c);
const GRASS_LIGHT = new Color(0x8fa96c);
const GRASS_DARK = new Color(0x5f7c4d);
const SAND = new Color(0xa89874);
const ROCK = new Color(0x837f73);
const HIGH = new Color(0x61705a);
const FOREST_FLOOR = new Color(0x4c6b43);
const MEADOW = new Color(0x9cbb68);
const FLOWER_TINT = new Color(0xe4c96a);
const WET_SAND = new Color(0x8f8467);

function noise(x: number, z: number): number {
  return (
    Math.sin(x * 0.21 + z * 0.17) * 0.5 +
    Math.sin(x * 0.07 - z * 0.11 + 1.7) * 0.3 +
    Math.sin((x + z) * 0.045) * 0.2
  );
}

function terrainColor(
  x: number,
  z: number,
  height: number,
  slope: number,
  target: Color,
): void {
  const variation = noise(x, z) * 0.5 + 0.5;
  target.copy(GRASS).lerp(GRASS_LIGHT, variation * 0.6);
  target.lerp(GRASS_DARK, Math.max(0, -noise(x * 1.7, z * 1.5)) * 0.35);

  const forest = Math.max(0, noise(x * 0.42 + 31, z * 0.38 - 17));
  target.lerp(FOREST_FLOOR, Math.min(0.55, forest * 0.75));

  const meadow = Math.max(0, noise(x * 0.31 - 47, z * 0.33 + 23) - 0.1);
  target.lerp(MEADOW, Math.min(0.5, meadow * 0.8));

  const flowerPatch =
    Math.max(0, noise(x * 1.9 + 5, z * 1.8 - 9)) *
    Math.max(0, 1 - slope);
  if (flowerPatch > 0.52) {
    target.lerp(FLOWER_TINT, Math.min(0.28, (flowerPatch - 0.52) * 0.9));
  }

  if (height < WATER_LEVEL + 1.1) {
    const amount = Math.min(1, (WATER_LEVEL + 1.1 - height) / 1.6);
    target.lerp(SAND, amount * 0.9);
    target.lerp(WET_SAND, Math.max(0, 0.4 - height - WATER_LEVEL) * 0.5);
  }

  if (slope > 0.42) {
    target.lerp(ROCK, Math.min(0.88, (slope - 0.42) * 1.55));
  }

  if (height > 11) {
    target.lerp(HIGH, Math.min(0.6, (height - 11) / 18));
  }
}

function roundedRectShape(
  width: number,
  depth: number,
  radius: number,
): Shape {
  const shape = new Shape();
  const x = -width / 2;
  const y = -depth / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + depth - radius);
  shape.quadraticCurveTo(x + width, y + depth, x + width - radius, y + depth);
  shape.lineTo(x + radius, y + depth);
  shape.quadraticCurveTo(x, y + depth, x, y + depth - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

function plaza(): Mesh[] {
  const y = terrainHeightAt(SQUARE.x, SQUARE.z);
  // ShapeGeometry использует локальные координаты как UV, поэтому repeat
  // задаётся в «плитках на метр», а не в количестве повторов на плоскость.
  const cobble = cobbleTexture();
  cobble.repeat.set(0.115, 0.115);
  const innerCobble = cobble.clone();
  innerCobble.repeat.set(0.13, 0.13);
  innerCobble.needsUpdate = true;
  const stoneRough = cobbleRoughnessTexture().clone();
  stoneRough.userData.shared = false;
  stoneRough.repeat.copy(cobble.repeat);
  stoneRough.needsUpdate = true;
  const innerRough = cobbleRoughnessTexture().clone();
  innerRough.userData.shared = false;
  innerRough.repeat.copy(innerCobble.repeat);
  innerRough.needsUpdate = true;

  const border = new Mesh(
    new ShapeGeometry(roundedRectShape(SQUARE.width + 2.4, SQUARE.depth + 2.4, 7)),
    new MeshStandardMaterial({ color: PALETTE.stoneDark, roughness: 1 }),
  );
  border.rotation.x = -Math.PI / 2;
  border.position.set(SQUARE.x, y + 0.045, SQUARE.z);
  border.receiveShadow = true;

  const stoneMaterial = new MeshStandardMaterial({
    color: 0xffffff,
    map: cobble,
    normalMap: normalOf(cobble, 2.4),
    roughnessMap: stoneRough,
    roughness: 1,
    metalness: 0,
  });
  const stone = new Mesh(
    new ShapeGeometry(roundedRectShape(SQUARE.width, SQUARE.depth, 6)),
    stoneMaterial,
  );
  stone.rotation.x = -Math.PI / 2;
  stone.position.set(SQUARE.x, y + 0.065, SQUARE.z);
  stone.receiveShadow = true;

  const innerMaterial = new MeshStandardMaterial({
    color: 0xffffff,
    map: innerCobble,
    normalMap: normalOf(innerCobble, 2.4),
    roughnessMap: innerRough,
    roughness: 1,
    metalness: 0,
  });
  const inner = new Mesh(
    new ShapeGeometry(roundedRectShape(SQUARE.width - 12, SQUARE.depth - 11, 14)),
    innerMaterial,
  );
  inner.rotation.x = -Math.PI / 2;
  inner.position.set(SQUARE.x, y + 0.08, SQUARE.z);
  inner.receiveShadow = true;

  return [border, stone, inner];
}

export function createTerrain(): WorldPart {
  const group = new Group();
  group.name = 'terrain';

  const segmentsX = Math.round(TERRAIN_SIZE.x / 2);
  const segmentsZ = Math.round(TERRAIN_SIZE.z / 2);
  const geometry = new PlaneGeometry(
    TERRAIN_SIZE.x,
    TERRAIN_SIZE.z,
    segmentsX,
    segmentsZ,
  );
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, -20);

  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  const color = new Color();
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const height = terrainHeightAt(x, z);
    positions.setY(i, height);
    const slope = terrainSlopeAt(x, z);
    terrainColor(x, z, height, slope, color);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  positions.needsUpdate = true;
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const detail = detailTexture();
  detail.repeat.set(120, 120);
  detail.anisotropy = 8;
  detail.needsUpdate = true;
  const detailNormal = normalOf(detail, 1.2);

  const ground = new Mesh(
    geometry,
    new MeshStandardMaterial({
      vertexColors: true,
      map: detail,
      normalMap: detailNormal,
      roughness: 1,
      metalness: 0,
    }),
  );
  ground.name = 'valley-ground';
  ground.receiveShadow = true;
  group.add(ground);

  for (const mesh of plaza()) group.add(mesh);

  return {
    group,
    colliders: [
      boxCollider(
        (WORLD_BOUNDS.minX + WORLD_BOUNDS.maxX) / 2,
        WORLD_BOUNDS.minZ,
        WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX,
        2,
        0,
      ),
      boxCollider(
        (WORLD_BOUNDS.minX + WORLD_BOUNDS.maxX) / 2,
        WORLD_BOUNDS.maxZ,
        WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX,
        2,
        0,
      ),
      boxCollider(
        WORLD_BOUNDS.minX,
        (WORLD_BOUNDS.minZ + WORLD_BOUNDS.maxZ) / 2,
        2,
        WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ,
        0,
      ),
      boxCollider(
        WORLD_BOUNDS.maxX,
        (WORLD_BOUNDS.minZ + WORLD_BOUNDS.maxZ) / 2,
        2,
        WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ,
        0,
      ),
    ],
  };
}

export const BOUNDS = WORLD_BOUNDS;
