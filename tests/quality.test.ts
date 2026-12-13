import { describe, expect, it } from 'vitest';
import { QUALITY_PRESETS, resolveQuality } from '../src/game/scene/quality';

describe('quality presets', () => {
  it('falls back to medium for unknown values', () => {
    expect(resolveQuality('ultra')).toBe('medium');
    expect(resolveQuality(undefined)).toBe('medium');
    expect(resolveQuality(null)).toBe('medium');
  });

  it('makes low cheaper than high', () => {
    expect(QUALITY_PRESETS.low.shadows).toBe(false);
    expect(QUALITY_PRESETS.low.pixelRatio).toBeLessThan(
      QUALITY_PRESETS.high.pixelRatio,
    );
    expect(QUALITY_PRESETS.low.vegetation).toBeLessThan(
      QUALITY_PRESETS.high.vegetation,
    );
    expect(QUALITY_PRESETS.high.shadowMapSize).toBe(2048);
  });
});
