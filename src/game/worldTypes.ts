import type { Object3D } from 'three';

export interface Collider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Верх препятствия по абсолютной высоте. Без значения — стена до неба. */
  top?: number;
}

export interface WorldPart {
  group: Object3D;
  colliders: Collider[];
  update?: (dt: number) => void;
  /** 0 — день, 1 — ночь. Используется окнами и уличным светом. */
  setNight?: (night: number) => void;
  /** Плотность растительности для пресетов качества. */
  setDensity?: (ratio: number) => void;
}

export function boxCollider(
  x: number,
  z: number,
  width: number,
  depth: number,
  padding = 0,
  top?: number,
): Collider {
  return {
    minX: x - width / 2 - padding,
    maxX: x + width / 2 + padding,
    minZ: z - depth / 2 - padding,
    maxZ: z + depth / 2 + padding,
    top,
  };
}
