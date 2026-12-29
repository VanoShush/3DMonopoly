import type { Object3D } from 'three';

/** Повёрнутый в плане корпус; локальные оси совпадают с осями модели (+Z — фасад). */
export interface OrientedBox {
  x: number;
  z: number;
  halfWidth: number;
  halfDepth: number;
  rotation: number;
}

export interface Collider {
  /** Описанный AABB: быстрый отсев и запасной путь для осевых препятствий. */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Верх препятствия по абсолютной высоте. Без значения — стена до неба. */
  top?: number;
  /** Если задан, столкновение считается с повёрнутым прямоугольником, а не с AABB. */
  obb?: OrientedBox;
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

/** Повёрнутый коллайдер: AABB для отсева + точный OBB для проверки касания. */
export function orientedBoxCollider(
  x: number,
  z: number,
  width: number,
  depth: number,
  rotation: number,
  top?: number,
): Collider {
  const cos = Math.abs(Math.cos(rotation));
  const sin = Math.abs(Math.sin(rotation));
  const halfX = (width / 2) * cos + (depth / 2) * sin;
  const halfZ = (width / 2) * sin + (depth / 2) * cos;
  return {
    minX: x - halfX,
    maxX: x + halfX,
    minZ: z - halfZ,
    maxZ: z + halfZ,
    top,
    obb: {
      x,
      z,
      halfWidth: width / 2,
      halfDepth: depth / 2,
      rotation,
    },
  };
}
