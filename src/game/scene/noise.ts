/** Детерминированный хеш 2D-координат в диапазоне [0, 1). */
export function hash2d(x: number, y: number, seed: number): number {
  let h =
    Math.imul(x | 0, 374761393) ^
    Math.imul(y | 0, 668265263) ^
    Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep01(t: number): number {
  return t * t * (3 - 2 * t);
}

function wrapCell(value: number, period: number): number {
  return ((value % period) + period) % period;
}

/**
 * Бесшовный value-noise: координаты задаются в клетках, period — число клеток
 * на тайл по обеим осям (целое). На границе тайла шум совпадает.
 */
export function valueNoise2d(
  x: number,
  y: number,
  period: number,
  seed: number,
): number {
  const p = Math.max(1, Math.round(period));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smoothstep01(x - x0);
  const fy = smoothstep01(y - y0);
  const c00 = hash2d(wrapCell(x0, p), wrapCell(y0, p), seed);
  const c10 = hash2d(wrapCell(x0 + 1, p), wrapCell(y0, p), seed);
  const c01 = hash2d(wrapCell(x0, p), wrapCell(y0 + 1, p), seed);
  const c11 = hash2d(wrapCell(x0 + 1, p), wrapCell(y0 + 1, p), seed);
  const top = c00 + (c10 - c00) * fx;
  const bottom = c01 + (c11 - c01) * fx;
  return top + (bottom - top) * fy;
}

/**
 * Бесшовный фрактальный шум (сумма октав value-noise), значения в [0, 1].
 * x, y — в клетках базовой октавы; period — период базовой октавы.
 */
export function fbm2d(
  x: number,
  y: number,
  period = 8,
  octaves = 4,
  seed = 1,
  gain = 0.5,
): number {
  let sum = 0;
  let norm = 0;
  let amplitude = 1;
  let frequency = 1;
  let p = Math.max(1, Math.round(period));
  for (let octave = 0; octave < octaves; octave += 1) {
    sum += amplitude * valueNoise2d(x * frequency, y * frequency, p, seed + octave * 101);
    norm += amplitude;
    amplitude *= gain;
    frequency *= 2;
    p *= 2;
  }
  return norm > 0 ? sum / norm : 0;
}

/** Плавная ступень между порогами. */
export function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge0 === edge1) return value < edge0 ? 0 : 1;
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
