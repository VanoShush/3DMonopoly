import { describe, expect, it } from 'vitest';
import { fbm2d, hash2d, smoothstep, valueNoise2d } from '../src/game/scene/noise';

describe('процедурный шум', () => {
  it('value-noise детерминирован и бесшовен по периоду', () => {
    for (const [x, y] of [
      [0.3, 0.7],
      [1.25, 3.4],
      [-0.6, 2.1],
    ]) {
      const base = valueNoise2d(x, y, 4, 7);
      expect(base).toBeCloseTo(valueNoise2d(x + 4, y, 4, 7), 12);
      expect(base).toBeCloseTo(valueNoise2d(x, y + 4, 4, 7), 12);
      expect(base).toBeGreaterThanOrEqual(0);
      expect(base).toBeLessThanOrEqual(1);
    }
  });

  it('fbm складывает октавы и остаётся в [0, 1]', () => {
    for (let i = 0; i < 64; i += 1) {
      const x = i * 0.37;
      const y = i * 0.19;
      const low = fbm2d(x, y, 4, 1, 3);
      const high = fbm2d(x, y, 4, 5, 3);
      expect(low).toBeGreaterThanOrEqual(0);
      expect(low).toBeLessThanOrEqual(1);
      expect(high).toBeGreaterThanOrEqual(0);
      expect(high).toBeLessThanOrEqual(1);
      expect(high).toBeCloseTo(fbm2d(x + 4, y, 4, 5, 3), 10);
    }
    expect(fbm2d(0.4, 0.6, 4, 4, 11)).toBe(fbm2d(0.4, 0.6, 4, 4, 11));
    expect(fbm2d(0.4, 0.6, 4, 4, 11)).not.toBe(fbm2d(0.4, 0.6, 4, 4, 12));
  });

  it('smoothstep и hash2d работают на границах', () => {
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(hash2d(3, 4, 5)).toBe(hash2d(3, 4, 5));
    expect(hash2d(3, 4, 5)).not.toBe(hash2d(3, 4, 6));
  });
});
