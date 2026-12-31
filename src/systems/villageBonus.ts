import {
  VILLAGE_BONUS_MAX,
  VILLAGE_BONUS_MIN,
  VILLAGE_SCORE_DIVISOR,
} from '../data/balance';

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function villageTrafficBonus(villageScore: number): number {
  return clamp(
    1 + villageScore / VILLAGE_SCORE_DIVISOR,
    VILLAGE_BONUS_MIN,
    VILLAGE_BONUS_MAX,
  );
}
