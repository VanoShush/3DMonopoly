import { describe, expect, it } from 'vitest';
import { PLOT_BY_ID } from '../src/data/plots';
import { BUILDINGS, worldToLocal } from '../src/data/villageLayout';
import {
  EAT_LIFT_WINDOWS,
  eatStageFor,
  stageToWorld,
} from '../src/game/cinematics/staging';
import { terrainHeightAt } from '../src/game/world/heightfield';

function outsideFootprint(
  origin: { x: number; z: number; rotation: number },
  point: { x: number; z: number },
  halfWidth: number,
  halfDepth: number,
  margin = 0.3,
): boolean {
  const local = worldToLocal(origin, point.x, point.z);
  return (
    Math.abs(local.x) > halfWidth + margin || Math.abs(local.z) > halfDepth + margin
  );
}

describe('staging: площадки сценки еды', () => {
  it('кафе «Ключ»: сиденье и все точки камеры вне корпуса, выше земли', () => {
    const stage = eatStageFor('npc-cafe')!;
    const def = BUILDINGS['npc-cafe'];
    expect(stage.spawnTable).toBe(false);
    expect(stage.spawnChair).toBe(false);
    expect(stage.highTable).toBe(true);
    expect(stage.keys.length).toBeGreaterThanOrEqual(4);
    const seat = { x: stage.seat.x, z: stage.seat.z };
    expect(outsideFootprint(def, seat, def.width / 2, def.depth / 2)).toBe(true);
    expect(stage.seat.y).toBeGreaterThanOrEqual(terrainHeightAt(seat.x, seat.z) - 0.1);
    for (const key of stage.keys) {
      const cam = stageToWorld(stage.seat, key.cam);
      expect(outsideFootprint(def, cam, def.width / 2, def.depth / 2)).toBe(true);
      expect(cam.y).toBeGreaterThan(terrainHeightAt(cam.x, cam.z) + 0.5);
      expect(key.fov).toBeGreaterThanOrEqual(45);
      expect(key.fov).toBeLessThanOrEqual(62);
    }
  });

  it('своя кофейня: сиденье у встроенного столика, камера перед фасадом', () => {
    const plot = PLOT_BY_ID.p0;
    const stage = eatStageFor('own-cafe', 'p0')!;
    expect(stage.spawnTable).toBe(false);
    expect(stage.spawnChair).toBe(true);
    expect(stage.highTable).toBe(false);
    const seat = { x: stage.seat.x, z: stage.seat.z };
    expect(outsideFootprint(plot, seat, 3.6, 2.4, 0.01)).toBe(true);
    for (const key of stage.keys) {
      const cam = stageToWorld(stage.seat, key.cam);
      expect(outsideFootprint(plot, cam, 3.6, 2.4)).toBe(true);
      expect(cam.y).toBeGreaterThan(terrainHeightAt(cam.x, cam.z) + 0.5);
    }
    expect(eatStageFor('own-cafe')).toBeNull();
    expect(eatStageFor('own-cafe', 'нет-такого')).toBeNull();
  });

  it('мастерская: свой столик во дворе, вне корпуса', () => {
    const stage = eatStageFor('workshop')!;
    const def = BUILDINGS.workshop;
    expect(stage.spawnTable).toBe(true);
    expect(stage.spawnChair).toBe(true);
    const seat = { x: stage.seat.x, z: stage.seat.z };
    expect(outsideFootprint(def, seat, def.width / 2, def.depth / 2)).toBe(true);
    for (const key of stage.keys) {
      const cam = stageToWorld(stage.seat, key.cam);
      expect(outsideFootprint(def, cam, def.width / 2, def.depth / 2)).toBe(true);
    }
  });

  it('окна подъёма чашки идут по возрастанию и внутри таймлайна еды', () => {
    expect(EAT_LIFT_WINDOWS.length).toBe(2);
    expect(EAT_LIFT_WINDOWS[0][0]).toBeLessThan(EAT_LIFT_WINDOWS[0][1]);
    expect(EAT_LIFT_WINDOWS[0][1]).toBeLessThan(EAT_LIFT_WINDOWS[1][0]);
    expect(EAT_LIFT_WINDOWS[1][1]).toBeLessThan(6.4 - 0.4);
  });
});
