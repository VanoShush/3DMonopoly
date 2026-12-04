import type { Object3D } from 'three';

export interface Collider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WorldPart {
  group: Object3D;
  colliders: Collider[];
}

export function boxCollider(
  x: number,
  z: number,
  width: number,
  depth: number,
  padding = 0,
): Collider {
  return {
    minX: x - width / 2 - padding,
    maxX: x + width / 2 + padding,
    minZ: z - depth / 2 - padding,
    maxZ: z + depth / 2 + padding,
  };
}
