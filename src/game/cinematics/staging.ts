import { Vector3 } from 'three';
import { PLOT_BY_ID, plotLocalToWorld } from '../../data/plots';
import { BUILDINGS, localToWorld } from '../../data/villageLayout';
import { terrainHeightAt } from '../world/heightfield';

export type EatPlace = 'npc-cafe' | 'own-cafe' | 'workshop';

export interface CameraKey {
  /** Секунды от запуска сценки. */
  t: number;
  /** Локальные координаты относительно якоря сцены (сиденья или диорамы). */
  cam: [number, number, number];
  look: [number, number, number];
  fov: number;
}

export interface EatStage {
  /** Мировая точка сиденья и направление взгляда героя (рад, вокруг Y). */
  seat: { x: number; y: number; z: number; yaw: number };
  /** Столик в локальных координатах сиденья: +Z — перед героем, y — высота столешницы. */
  table: { x: number; z: number; topY: number; radius: number };
  spawnTable: boolean;
  spawnChair: boolean;
  spawnParasol: boolean;
  highTable: boolean;
  keys: CameraKey[];
}

/** Окна, когда герой поднимает чашку/ложку (первый и второй глоток). */
export const EAT_LIFT_WINDOWS: Array<[number, number]> = [
  [1.55, 2.65],
  [4.15, 5.05],
];

/** Камера сбоку-спереди слева от героя (локальный +X). */
const EAT_KEYS_LEFT: CameraKey[] = [
  { t: 0.4, cam: [2.6, 2.0, 2.6], look: [0.05, 1.05, 0.35], fov: 52 },
  { t: 2.6, cam: [1.5, 1.55, 2.0], look: [0.02, 1.14, 0.3], fov: 49 },
  { t: 4.5, cam: [2.3, 1.6, 1.2], look: [0.0, 1.14, 0.25], fov: 49 },
  { t: 6.0, cam: [2.8, 2.05, 2.8], look: [0.05, 1.05, 0.35], fov: 52 },
];

/** Зеркальный вариант — камера справа от героя (локальный −X), для кофейни у фасада. */
const EAT_KEYS_RIGHT: CameraKey[] = EAT_KEYS_LEFT.map((key) => ({
  ...key,
  cam: [-key.cam[0], key.cam[1], key.cam[2]],
  look: [-key.look[0], key.look[1], key.look[2]],
}));

/**
 * Терраса кафе «Ключ»: столик у входа зажат между фасадом и рыночными
 * прилавками, поэтому камера держится со стороны дорожки и не заходит в зонт.
 */
const EAT_KEYS_CAFE: CameraKey[] = [
  { t: 0.4, cam: [2.4, 2.0, 2.8], look: [0.05, 1.05, 0.35], fov: 52 },
  { t: 2.6, cam: [1.2, 1.55, 2.4], look: [0.02, 1.14, 0.3], fov: 49 },
  { t: 4.5, cam: [0.65, 1.6, 2.35], look: [0.0, 1.14, 0.25], fov: 49 },
  { t: 6.0, cam: [2.4, 2.0, 2.8], look: [0.05, 1.05, 0.35], fov: 52 },
];

/** Перевод локальной точки сцены в мировые координаты с поворотом вокруг Y. */
export function stageToWorld(
  seat: { x: number; y: number; z: number; yaw: number },
  local: [number, number, number],
): Vector3 {
  const cos = Math.cos(seat.yaw);
  const sin = Math.sin(seat.yaw);
  return new Vector3(
    seat.x + local[0] * cos + local[2] * sin,
    seat.y + local[1],
    seat.z - local[0] * sin + local[2] * cos,
  );
}

/** yaw, при котором локальный +Z персонажа смотрит вдоль (dx, dz). */
export function headingYaw(dx: number, dz: number): number {
  return Math.atan2(dx, dz);
}

export function eatStageFor(place: EatPlace, plotId?: string): EatStage | null {
  if (place === 'npc-cafe') {
    const def = BUILDINGS['npc-cafe'];
    // Встроенный высокий столик у входа: локально (3.35, 4.6), столешница 1.16 м.
    const seatLocal = { x: 4.3, z: 4.6 };
    const world = localToWorld(def, seatLocal.x, seatLocal.z);
    return {
      seat: {
        x: world.x,
        y: terrainHeightAt(def.x, def.z),
        z: world.z,
        yaw: def.rotation + headingYaw(-1, 0),
      },
      table: { x: 0, z: 0.95, topY: 1.16, radius: 0.55 },
      spawnTable: false,
      spawnChair: false,
      spawnParasol: false,
      highTable: true,
      keys: EAT_KEYS_CAFE,
    };
  }

  if (place === 'own-cafe') {
    const plot = plotId ? PLOT_BY_ID[plotId] : undefined;
    if (!plot) return null;
    // Встроенный столик модели кофейни: локально (-2.2, 3.55), столешница 0.76 м.
    const world = plotLocalToWorld(plot, -3.2, 3.55);
    return {
      seat: {
        x: world.x,
        y: terrainHeightAt(plot.x, plot.z) + 0.02,
        z: world.z,
        yaw: plot.rotation + headingYaw(1, 0),
      },
      table: { x: 0, z: 1.0, topY: 0.76, radius: 0.46 },
      spawnTable: false,
      spawnChair: true,
      spawnParasol: false,
      highTable: false,
      keys: EAT_KEYS_RIGHT,
    };
  }

  // Мастерская: собственный столик во дворе, герой спиной к мастерской.
  const def = BUILDINGS.workshop;
  const world = localToWorld(def, 1.8, 6.4);
  return {
    seat: {
      x: world.x,
      y: terrainHeightAt(world.x, world.z),
      z: world.z,
      yaw: def.rotation + headingYaw(0, 1),
    },
    table: { x: 0, z: 0.62, topY: 0.76, radius: 0.5 },
    spawnTable: true,
    spawnChair: true,
    spawnParasol: false,
    highTable: false,
    keys: EAT_KEYS_LEFT,
  };
}
