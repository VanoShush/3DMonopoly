import { describe, expect, it } from 'vitest';
import { hash2d } from '../src/game/scene/textures';

describe('texture noise', () => {
  it('is deterministic and stays in [0, 1]', () => {
    expect(hash2d(10, 20, 7)).toBe(hash2d(10, 20, 7));
    expect(hash2d(10, 20, 7)).not.toBe(hash2d(11, 20, 7));
    for (let i = 0; i < 100; i += 1) {
      const value = hash2d(i, i * 3, 11);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});
