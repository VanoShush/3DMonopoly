import { describe, expect, it } from 'vitest';
import { NormalBlending } from 'three';
import {
  ParticleEffects,
  ParticlePool,
  stepSurfaceAt,
} from '../src/game/scene/particles';

describe('частицы', () => {
  it('пул спавнит, обновляет и удаляет частицы по времени жизни', () => {
    const pool = new ParticlePool(2, 'disc', NormalBlending);
    pool.spawn({ x: 1, y: 2, z: 3, life: 0.5, size0: 0.1, size1: 0.3, color: 0xffffff, alpha: 0.8 });
    pool.spawn({ x: 4, y: 5, z: 6, vy: 2, life: 1, size0: 0.2, size1: 0.4, color: 0xff8800 });
    pool.update(0.16);
    expect(pool.active).toBe(2);
    expect(pool.points.geometry.drawRange.count).toBe(2);
    const positions = pool.points.geometry.getAttribute('position');
    expect(positions.getY(1)).toBeCloseTo(5.32, 5);
    // Третий спавн переиспользует слот (capacity = 2), пул не растёт.
    pool.spawn({ x: 7, y: 8, z: 9, life: 0.2, size0: 0.1, size1: 0.1, color: 0xffffff });
    pool.update(0.5);
    expect(pool.active).toBe(1);
    pool.update(1.0);
    expect(pool.active).toBe(0);
    expect(pool.points.geometry.drawRange.count).toBe(0);
    pool.dispose();
  });

  it('шаг определяет поверхность: лужа, дорога, грунт', () => {
    const spots = [{ x: 2, z: -128, y: 0, rx: 1, rz: 1, rotation: 0 }];
    expect(stepSurfaceAt(2, -128, spots)).toBe('puddle');
    expect(stepSurfaceAt(2, -128, [])).toBe('road');
    expect(stepSurfaceAt(0, 30, [])).toBe('ground');
  });

  it('эффекты спавнят брызги в луже, пыль на дороге и живут после update', () => {
    const effects = new ParticleEffects([
      { x: 2, z: -128, y: 0, rx: 1.2, rz: 1.2, rotation: 0 },
    ]);
    effects.group.removeFromParent();
    effects.setViewport(1080, 55);
    effects.footstep(2, -128, true);
    expect(effects.getStats().dust).toBe(0);
    effects.update(0.016, 0);
    expect(effects.getStats().dust).toBeGreaterThan(0);
    expect(effects.getStats().ripples + effects.getStats().sparks).toBeGreaterThan(0);
    effects.footstep(0, 30, false);
    effects.update(0.016, 0.02);
    expect(effects.getStats().dust).toBeGreaterThan(0);
    effects.dispose();
  });
});
