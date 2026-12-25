import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { BRIDGE } from '../../data/world';
import { groundHeightAt, isOnBridge } from '../world/heightfield';
import { boxCollider, type Collider, type WorldPart } from '../worldTypes';
import { batchStaticGroup } from './batch';

function material(color: number, roughness = 0.95): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, flatShading: true });
}

function box(
  group: Group,
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  color: number,
): Mesh {
  const mesh = new Mesh(new BoxGeometry(width, height, depth), material(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function createBridge(): WorldPart {
  const group = new Group();
  group.name = 'bridge';
  const colliders: Collider[] = [];

  const segments = 24;
  const plankWidth = BRIDGE.width / segments;
  for (let i = 0; i < segments; i += 1) {
    const x =
      BRIDGE.x - BRIDGE.width / 2 + plankWidth * (i + 0.5);
    const deck = groundHeightAt(x, BRIDGE.z);
    const plank = box(
      group,
      plankWidth + 0.04,
      0.22,
      BRIDGE.depth,
      x,
      deck - 0.11,
      BRIDGE.z,
      i % 2 === 0 ? 0x9a744a : 0x8d6a43,
    );
    plank.rotation.z = 0;
    for (const offset of [-0.18, 0.18]) {
      box(
        group,
        plankWidth * 0.9,
        0.06,
        0.12,
        x + offset,
        deck + 0.015,
        BRIDGE.z - BRIDGE.depth / 2 + 0.7,
        0x6c5136,
      );
    }
  }

  const railZ = BRIDGE.depth / 2 - 0.25;
  for (const side of [-1, 1]) {
    let previous: number | null = null;
    for (let i = 0; i <= 10; i += 1) {
      const x = BRIDGE.x - BRIDGE.width / 2 + (BRIDGE.width * i) / 10;
      const deck = isOnBridge(x, BRIDGE.z + side * railZ)
        ? groundHeightAt(x, BRIDGE.z + side * railZ)
        : groundHeightAt(x, BRIDGE.z);
      box(group, 0.2, 1.1, 0.2, x, deck + 0.45, BRIDGE.z + side * railZ, 0x6e5238);
      if (previous !== null) {
        const midpoint = (previous + x) / 2;
        const midDeck = isOnBridge(midpoint, BRIDGE.z)
          ? groundHeightAt(midpoint, BRIDGE.z)
          : deck;
        box(
          group,
          x - previous,
          0.12,
          0.14,
          midpoint,
          midDeck + 1.0,
          BRIDGE.z + side * railZ,
          0x7d5c3d,
        );
      }
      previous = x;
    }
    colliders.push(
      boxCollider(
        BRIDGE.x,
        BRIDGE.z + side * railZ,
        BRIDGE.width,
        0.32,
      ),
    );
  }

  for (const x of [
    BRIDGE.x - BRIDGE.width / 2 + 2,
    BRIDGE.x - BRIDGE.width * 0.25,
    BRIDGE.x + BRIDGE.width * 0.25,
    BRIDGE.x + BRIDGE.width / 2 - 2,
  ]) {
    for (const side of [-1, 1]) {
      const z = BRIDGE.z + side * (BRIDGE.depth / 2 - 0.8);
      const deck = groundHeightAt(x, BRIDGE.z);
      const bottom = Math.min(-2.4, groundHeightAt(x, z));
      const height = deck - bottom;
      box(
        group,
        0.32,
        height,
        0.32,
        x,
        bottom + height / 2,
        z,
        0x5e452f,
      );
    }
  }

  batchStaticGroup(group, { name: 'bridge' });
  return { group, colliders };
}
