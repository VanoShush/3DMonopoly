import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import {
  FLYOVER_LOOP_SECONDS,
  FLYOVER_WAYPOINTS,
  flyoverAt,
} from '../src/game/menu/flyover';
import { terrainHeightAt } from '../src/game/world/heightfield';

describe('flyover: маршрут главного меню', () => {
  it('10 точек, положительные длительности, сумма 75 секунд', () => {
    expect(FLYOVER_WAYPOINTS).toHaveLength(10);
    expect(new Set(FLYOVER_WAYPOINTS.map((p) => p.id)).size).toBe(10);
    const total = FLYOVER_WAYPOINTS.reduce((sum, p) => sum + p.duration, 0);
    expect(total).toBe(FLYOVER_LOOP_SECONDS);
    expect(FLYOVER_LOOP_SECONDS).toBe(75);
    for (const point of FLYOVER_WAYPOINTS) {
      expect(point.duration).toBeGreaterThan(0);
      expect(point.title.length).toBeGreaterThan(3);
    }
  });

  it('в ключевые моменты камера, цель и фаза суток совпадают с точками', () => {
    let t = 0;
    FLYOVER_WAYPOINTS.forEach((waypoint, index) => {
      if (index > 0) t += waypoint.duration;
      const sample = flyoverAt(t);
      expect(sample.position.distanceTo(new Vector3(...waypoint.cam))).toBeLessThan(1e-3);
      expect(sample.target.distanceTo(new Vector3(...waypoint.look))).toBeLessThan(1e-3);
      expect(sample.dayPhase).toBeCloseTo(((waypoint.time % 1) + 1) % 1, 3);
      expect(sample.waypointId).toBe(waypoint.id);
      expect(sample.waypointTitle).toBe(waypoint.title);
    });
  });

  it('цикл замкнут: начало, конец и отрицательное время согласованы', () => {
    const start = flyoverAt(0);
    const loop = flyoverAt(FLYOVER_LOOP_SECONDS);
    const end = flyoverAt(FLYOVER_LOOP_SECONDS - 0.001);
    expect(loop.position.distanceTo(start.position)).toBeLessThan(1e-6);
    expect(loop.dayPhase).toBeCloseTo(start.dayPhase, 6);
    expect(end.position.distanceTo(start.position)).toBeLessThan(0.5);
    const negative = flyoverAt(-1);
    const wrapped = flyoverAt(FLYOVER_LOOP_SECONDS - 1);
    expect(negative.position.distanceTo(wrapped.position)).toBeLessThan(1e-6);
    expect(negative.dayPhase).toBeCloseTo(wrapped.dayPhase, 6);
  });

  it('параметр u растёт монотонно, а фаза суток за цикл прибавляет ровно 1', () => {
    let previousU = -1;
    let phase = flyoverAt(0).dayPhase;
    let phaseSum = 0;
    let previousPhase = phase;
    for (let t = 0; t < FLYOVER_LOOP_SECONDS - 0.05; t += 0.1) {
      const sample = flyoverAt(t);
      expect(sample.u).toBeGreaterThanOrEqual(previousU);
      previousU = sample.u;
      phase = sample.dayPhase;
      const delta = ((phase - previousPhase) % 1 + 1) % 1;
      phaseSum += delta;
      previousPhase = phase;
    }
    const last = flyoverAt(FLYOVER_LOOP_SECONDS - 0.05);
    phaseSum += ((last.dayPhase - previousPhase) % 1 + 1) % 1;
    expect(phaseSum).toBeCloseTo(1, 2);
  });

  it('скорость параметра u непрерывна на стыке цикла', () => {
    const step = 0.05;
    const uBefore = flyoverAt(FLYOVER_LOOP_SECONDS - step).u;
    const left = (1 - uBefore) / step;
    const right = flyoverAt(step).u / step;
    expect(Math.abs(left - right) / right).toBeLessThan(0.05);
  });

  it('камера всегда выше рельефа, FOV в разумных пределах, цель не совпадает с камерой', () => {
    for (let t = 0; t < FLYOVER_LOOP_SECONDS; t += 0.5) {
      const sample = flyoverAt(t);
      expect(sample.position.y).toBeGreaterThan(
        terrainHeightAt(sample.position.x, sample.position.z) + 2,
      );
      expect(sample.fov).toBeGreaterThanOrEqual(45);
      expect(sample.fov).toBeLessThanOrEqual(62);
      expect(sample.position.distanceTo(sample.target)).toBeGreaterThan(5);
    }
  });
});
