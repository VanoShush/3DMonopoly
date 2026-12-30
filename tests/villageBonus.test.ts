import { describe, expect, it } from 'vitest';
import { clamp, villageTrafficBonus } from '../src/systems/villageBonus';

describe('villageTrafficBonus', () => {
  it('даёт 1 при нуле и линейно растёт на 0.1 за 100 очков', () => {
    expect(villageTrafficBonus(0)).toBe(1);
    expect(villageTrafficBonus(100)).toBeCloseTo(1.1);
  });

  it('зажимает множитель в 0.9–1.2', () => {
    expect(villageTrafficBonus(-500)).toBe(0.9);
    expect(villageTrafficBonus(200)).toBe(1.2);
    expect(villageTrafficBonus(999)).toBe(1.2);
  });

  it('clamp ограничивает значение с обеих сторон', () => {
    expect(clamp(-1, 0, 1)).toBe(0);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
    expect(clamp(2, 0, 1)).toBe(1);
  });
});
