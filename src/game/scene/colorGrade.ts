export type RgbTuple = [number, number, number];

export interface ColorGrade {
  /** Множитель баланса белого (тёплый закат / холодная ночь). */
  tint: RgbTuple;
  /** Подъём чёрного (лёгкая дымка в тенях). */
  lift: RgbTuple;
  /** Оттенок теней и светов (split toning). */
  shadowTint: RgbTuple;
  highlightTint: RgbTuple;
  saturation: number;
  contrast: number;
  vignette: number;
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixRgb(a: RgbTuple, b: RgbTuple, t: number): RgbTuple {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}

const DAY_TINT: RgbTuple = [1.0, 1.0, 1.0];
const SUNSET_TINT: RgbTuple = [1.05, 1.0, 0.935];
const NIGHT_TINT: RgbTuple = [0.93, 0.965, 1.075];

const DAY_LIFT: RgbTuple = [0.004, 0.004, 0.006];
const SUNSET_LIFT: RgbTuple = [0.012, 0.006, 0.002];
const NIGHT_LIFT: RgbTuple = [0.0, 0.004, 0.014];

const DAY_SHADOW: RgbTuple = [0.985, 0.995, 1.02];
const NIGHT_SHADOW: RgbTuple = [0.94, 0.975, 1.085];
const DAY_HIGHLIGHT: RgbTuple = [1.015, 1.0, 0.985];
const SUNSET_HIGHLIGHT: RgbTuple = [1.05, 1.005, 0.95];
const NIGHT_HIGHLIGHT: RgbTuple = [0.965, 0.985, 1.045];

/**
 * Параметры цветокоррекции по времени суток. Днём — чистая палитра с чуть
 * повышенной насыщенностью, на закате — тёплый свет и холодные тени, ночью —
 * холодный баланс и мягкая виньетка. Значения намеренно небольшие, чтобы не
 * ломать toon-палитру.
 */
export function colorGradeFor(day: number, sunset: number, night: number): ColorGrade {
  const d = clamp01(day);
  const s = clamp01(sunset);
  const n = clamp01(night);

  let tint = mixRgb(DAY_TINT, SUNSET_TINT, s * 0.8);
  tint = mixRgb(tint, NIGHT_TINT, n * 0.85);
  // Днём лёгкий тёплый уклон, чтобы картинка не была стерильной.
  tint = mixRgb(tint, [tint[0] * 1.01, tint[1], tint[2] * 0.99], d * 0.5);

  let lift = mixRgb(DAY_LIFT, SUNSET_LIFT, s * 0.7);
  lift = mixRgb(lift, NIGHT_LIFT, n * 0.85);

  const shadowTint = mixRgb(DAY_SHADOW, NIGHT_SHADOW, n * 0.85);
  let highlightTint = mixRgb(DAY_HIGHLIGHT, SUNSET_HIGHLIGHT, s * 0.8);
  highlightTint = mixRgb(highlightTint, NIGHT_HIGHLIGHT, n * 0.8);

  const daySaturation = mix(1.06, 1.11, s);
  const saturation = mix(daySaturation, 0.93, n * 0.85);
  const dayContrast = mix(1.05, 1.085, s);
  const contrast = mix(dayContrast, 1.03, n * 0.5);
  const vignette = 0.14 + s * 0.08 + n * 0.13;

  return { tint, lift, shadowTint, highlightTint, saturation, contrast, vignette };
}
