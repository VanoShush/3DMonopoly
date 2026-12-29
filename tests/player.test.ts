import { describe, expect, it } from 'vitest';
import { PlayerController } from '../src/game/player/PlayerController';
import { boxCollider, orientedBoxCollider } from '../src/game/worldTypes';

const BOUNDS = { minX: -122, maxX: 122, minZ: -142, maxZ: 108 };
const IDLE = { forward: 0, strafe: 0, run: false };
const STATS = { hunger: 100, energy: 100 };
const RADIUS = 0.38;

function update(
  controller: PlayerController,
  colliders: ReturnType<typeof boxCollider>[],
  frames = 30,
): void {
  for (let i = 0; i < frames; i += 1) {
    controller.update(1 / 60, IDLE, 0, colliders, STATS);
  }
}

describe('PlayerController: выход из геометрии', () => {
  it('выталкивает игрока из коллайдера, появившегося на месте стройки', () => {
    const x = 0;
    const z = -46;
    const controller = new PlayerController(x, z, Math.PI, BOUNDS);
    const construction = boxCollider(x, z, 11, 11);

    update(controller, [construction]);

    const position = controller.position;
    const outside =
      position.x + RADIUS <= construction.minX ||
      position.x - RADIUS >= construction.maxX ||
      position.z + RADIUS <= construction.minZ ||
      position.z - RADIUS >= construction.maxZ;
    expect(outside).toBe(true);
    expect(Math.hypot(position.x - x, position.z - z)).toBeLessThan(10);
  });

  it('после выталкивания игрок может идти дальше', () => {
    const controller = new PlayerController(0, -46, Math.PI, BOUNDS);
    update(controller, [boxCollider(0, -46, 11, 11)]);

    const start = controller.position.clone();
    const away = start.x < 0 ? -1 : 1;
    for (let i = 0; i < 60; i += 1) {
      controller.update(
        1 / 60,
        { forward: 0, strafe: away, run: false },
        0,
        [],
        STATS,
      );
    }

    expect(
      Math.hypot(
        controller.position.x - start.x,
        controller.position.z - start.z,
      ),
    ).toBeGreaterThan(0.2);
  });

  it('повёрнутый коллайдер кафе не блокирует дорожку к двери', () => {
    const rotation = -Math.PI / 4;
    const cafe = orientedBoxCollider(47, -5.5, 10, 6, rotation);
    // Точка в 1.5 м перед фасадом по центру входа: старый AABB её накрывал.
    const localZ = 4.5;
    const x = 47 + Math.sin(rotation) * localZ;
    const z = -5.5 + Math.cos(rotation) * localZ;
    const controller = new PlayerController(x, z, 0, BOUNDS);
    update(controller, [cafe], 5);
    expect(Math.hypot(controller.position.x - x, controller.position.z - z)).toBeLessThan(0.05);
  });

  it('выталкивает из повёрнутого корпуса вдоль ближайшей грани', () => {
    const rotation = -Math.PI / 4;
    const cafe = orientedBoxCollider(47, -5.5, 10, 6, rotation);
    const insideLocalZ = 2.9;
    const x = 47 + Math.sin(rotation) * insideLocalZ;
    const z = -5.5 + Math.cos(rotation) * insideLocalZ;
    const controller = new PlayerController(x, z, 0, BOUNDS);
    update(controller, [cafe], 5);
    const dx = controller.position.x - 47;
    const dz = controller.position.z + 5.5;
    const localX = dx * Math.cos(rotation) - dz * Math.sin(rotation);
    const localZ = dx * Math.sin(rotation) + dz * Math.cos(rotation);
    expect(localZ).toBeGreaterThanOrEqual(3 + RADIUS - 0.01);
    expect(Math.abs(localX)).toBeLessThan(0.5);
  });
});
