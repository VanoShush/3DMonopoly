import { describe, expect, it } from 'vitest';
import { colorGradeFor } from '../src/game/scene/colorGrade';
import { daylight, nightAmount, sunsetAmount } from '../src/game/scene/sky';

describe('цветокоррекция', () => {
  it('днём нейтральный баланс и повышенная насыщенность', () => {
    const grade = colorGradeFor(1, 0, 0);
    expect(grade.tint[0]).toBeGreaterThan(0.99);
    expect(grade.tint[0] / grade.tint[2]).toBeLessThan(1.03);
    expect(grade.saturation).toBeGreaterThan(1);
    expect(grade.vignette).toBeGreaterThan(0.1);
    expect(grade.vignette).toBeLessThan(0.2);
  });

  it('на закате тёплый баланс, ночью холодный', () => {
    const sunset = colorGradeFor(0.5, 1, 0.2);
    expect(sunset.tint[0]).toBeGreaterThan(sunset.tint[2]);
    expect(sunset.highlightTint[0]).toBeGreaterThan(sunset.highlightTint[2]);
    const night = colorGradeFor(0, 0, 1);
    expect(night.tint[2]).toBeGreaterThan(night.tint[0]);
    expect(night.shadowTint[2]).toBeGreaterThan(night.shadowTint[0]);
    expect(night.saturation).toBeLessThan(1);
    expect(night.vignette).toBeGreaterThan(0.2);
  });

  it('параметры остаются в разумных пределах и не зависят от мусора на входе', () => {
    for (const [d, s, n] of [
      [1, 0, 0],
      [0.5, 1, 0.1],
      [0, 0, 1],
      [-3, 5, -1],
    ]) {
      const grade = colorGradeFor(d, s, n);
      for (const value of [
        ...grade.tint,
        ...grade.lift,
        ...grade.shadowTint,
        ...grade.highlightTint,
        grade.saturation,
        grade.contrast,
        grade.vignette,
      ]) {
        expect(Number.isFinite(value)).toBe(true);
      }
      expect(grade.saturation).toBeGreaterThan(0.85);
      expect(grade.saturation).toBeLessThan(1.2);
      expect(grade.contrast).toBeGreaterThan(1);
      expect(grade.contrast).toBeLessThan(1.15);
      expect(grade.vignette).toBeGreaterThanOrEqual(0.13);
      expect(grade.vignette).toBeLessThan(0.38);
    }
  });

  it('sunsetAmount максимален в сумерках и равен нулю ночью', () => {
    expect(sunsetAmount(0.12)).toBe(0);
    expect(sunsetAmount(0.65)).toBe(0);
    expect(sunsetAmount(0.42)).toBeGreaterThan(0.5);
    expect(daylight(0.12)).toBe(1);
    expect(nightAmount(0.65)).toBe(1);
  });
});
