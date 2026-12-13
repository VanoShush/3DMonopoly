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
import { cobbleTexture, detailTexture } from './textures';

const GRASS = new Color(0x78965c);
const GRASS_LIGHT = new Color(0x8fa96c);
const GRASS_DARK = new Color(0x5f7c4d);
const SAND = new Color(0xa89874);
const ROCK = new Color(0x837f73);
const HIGH = new Color(0x61705a);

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
  target.copy(GRASS).lerp(GRASS_LIGHT, variation * 0.55);
  target.lerp(GRASS_DARK, Math.max(0, -noise(x * 1.7, z * 1.5)) * 0.35);

  if (height < WATER_LEVEL + 1.1) {
    const amount = Math.min(1, (WATER_LEVEL + 1.1 - height) / 1.6);
    target.lerp(SAND, amount * 0.9);
  }

  if (slope > 0.5) {
    target.lerp(ROCK, Math.min(0.85, (slope - 0.5) * 1.5));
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

  const border = new Mesh(
    new ShapeGeometry(roundedRectShape(SQUARE.width + 2.4, SQUARE.depth + 2.4, 7)),
    new MeshStandardMaterial({ color: PALETTE.stoneDark, roughness: 1 }),
  );
  border.rotation.x = -Math.PI / 2;
  border.position.set(SQUARE.x, y + 0.045, SQUARE.z);
  border.receiveShadow = true;

  const stone = new Mesh(
    new ShapeGeometry(roundedRectShape(SQUARE.width, SQUARE.depth, 6)),
    new MeshStandardMaterial({
      color: PALETTE.stone,
      map: cobble,
      roughness: 0.95,
    }),
  );
  stone.rotation.x = -Math.PI / 2;
  stone.position.set(SQUARE.x, y + 0.065, SQUARE.z);
  stone.receiveShadow = true;

  const inner = new Mesh(
    new ShapeGeometry(roundedRectShape(SQUARE.width - 12, SQUARE.depth - 11, 14)),
    new MeshStandardMaterial({
      color: PALETTE.stone,
      map: innerCobble,
      roughness: 0.92,
    }),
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
  detail.repeat.set(90, 90);

  const ground = new Mesh(
    geometry,
    new MeshStandardMaterial({
      vertexColors: true,
      map: detail,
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
