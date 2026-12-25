import { describe, expect, it } from 'vitest';
import {
  QUALITY_PRESETS,
  qualityPreset,
  resolveQuality,
} from '../src/game/scene/quality';

describe('пресеты качества', () => {
  it('неизвестное значение даёт medium', () => {
    expect(resolveQuality('ultra')).toBe('medium');
    expect(resolveQuality(undefined)).toBe('medium');
    expect(resolveQuality(null)).toBe('medium');
    expect(resolveQuality('low')).toBe('low');
    expect(resolveQuality('high')).toBe('high');
  });

  it('Low без теней и bloom', () => {
    const low = qualityPreset('low');
    expect(low.shadows).toBe(false);
    expect(low.bloom).toBe(false);
    expect(low.pixelRatio).toBe(1);
  });

  it('содержит точные дистанции стриминга и плотность динамики', () => {
    expect(QUALITY_PRESETS.low).toMatchObject({
      streamNear: 30,
      streamFar: 90,
      ambientRatio: 0.5,
    });
    expect(QUALITY_PRESETS.medium).toMatchObject({
      streamNear: 48,
      streamFar: 135,
      ambientRatio: 1,
    });
    expect(QUALITY_PRESETS.high).toMatchObject({
      streamNear: 60,
      streamFar: 180,
      ambientRatio: 1.3,
    });
  });

  it('поля монотонны Low ≤ Medium ≤ High', () => {
    const order = ['low', 'medium', 'high'] as const;
    const presets = order.map((level) => QUALITY_PRESETS[level]);
    for (const field of [
      'streamNear',
      'streamFar',
      'ambientRatio',
      'vegetation',
    ] as const) {
      expect(presets[0][field]).toBeLessThanOrEqual(presets[1][field]);
      expect(presets[1][field]).toBeLessThanOrEqual(presets[2][field]);
    }
    expect(presets[0].streamFar).toBeGreaterThan(presets[0].streamNear);
    expect(presets[1].streamFar).toBeGreaterThan(presets[1].streamNear);
    expect(presets[2].streamFar).toBeGreaterThan(presets[2].streamNear);
    for (const preset of presets) {
      expect(preset.ambientRatio).toBeGreaterThan(0);
    }
  });

  it('High использует размер карты теней 2048', () => {
    expect(qualityPreset('high').shadowMapSize).toBe(2048);
  });
});
