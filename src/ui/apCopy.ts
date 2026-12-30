import { AP_PER_CYCLE } from '../data/balance';

export const AP_SHORT = 'ОД';
export const AP_FULL = 'очки действия';
export const AP_TOOLTIP =
  'Очки действий — 2 в месяц на покупку участка, стройку, улучшение, ремонт и смену. Восстанавливаются каждый месяц; +1 ОД за рекламу в паузе.';

export function apCostLabel(cost = 1): string {
  return `${cost} ${AP_SHORT}`;
}

export function apHaveLabel(ap: number, max = AP_PER_CYCLE): string {
  return `${Math.max(0, ap)} из ${max}`;
}

export function apReason(player: { ap: number }, cost = 1): string | null {
  if (player.ap >= cost) return null;
  return `Не хватает ОД: осталось ${Math.max(0, player.ap)} из ${AP_PER_CYCLE} — восстановятся в следующем месяце.`;
}
