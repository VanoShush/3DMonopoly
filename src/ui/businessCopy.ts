import { NEED_RATES } from '../data/balance';
import type { BusinessState, BusinessType, PriceLevel } from '../data/types';
import { formatMoney } from '../utils/format';

export type BusinessStatus = 'construction' | 'open' | 'closed';
export type ConditionTone = 'great' | 'good' | 'worn' | 'critical';

export function businessStatus(business: BusinessState): BusinessStatus {
  if (business.constructionEndsCycle !== null) return 'construction';
  return business.open ? 'open' : 'closed';
}

export function businessStatusLabel(status: BusinessStatus): string {
  return status === 'construction'
    ? 'Стройка'
    : status === 'open'
      ? 'Открыто'
      : 'Закрыто';
}

export function businessStatusHeading(status: BusinessStatus): string {
  return status === 'construction'
    ? 'Стройка идёт'
    : status === 'open'
      ? 'Бизнес открыт'
      : 'Бизнес закрыт';
}

export function businessStatusPhrase(business: BusinessState): string {
  const status = businessStatus(business);
  if (status === 'construction') {
    return 'Объект откроется в следующем месяце — доход пойдёт с нового месяца.';
  }
  if (status === 'closed') {
    return 'Доходов нет, расходы — только налог на имущество.';
  }
  return business.employee
    ? 'Работает полный день — покупатели идут.'
    : 'Работает вполсилы: без сотрудника выручка вдвое меньше.';
}

const CONDITION_LEVELS: Array<{ min: number; label: string; tone: ConditionTone }> = [
  { min: 75, label: 'Отличное', tone: 'great' },
  { min: 50, label: 'Хорошее', tone: 'good' },
  { min: 25, label: 'Изношенное', tone: 'worn' },
  { min: 0, label: 'Аварийное', tone: 'critical' },
];

export function conditionInfo(condition: number): {
  label: string;
  tone: ConditionTone;
  lossPercent: number;
} {
  const clamped = Math.max(0, Math.min(100, condition));
  const level =
    CONDITION_LEVELS.find((item) => clamped >= item.min) ??
    CONDITION_LEVELS[CONDITION_LEVELS.length - 1];
  const multiplier = 0.5 + 0.5 * (clamped / 100);
  return {
    label: level.label,
    tone: level.tone,
    lossPercent: Math.round((1 - multiplier) * 100),
  };
}

export function conditionSummary(condition: number): string {
  const info = conditionInfo(condition);
  const percent = Math.round(condition);
  if (info.lossPercent <= 0) {
    return `Состояние ${percent}% — ${info.label.toLowerCase()}, выручка полная`;
  }
  return `Состояние ${percent}% — ${info.label.toLowerCase()}, выручка снижена на ${info.lossPercent}%`;
}

export interface PriceOptionCopy {
  level: PriceLevel;
  label: string;
  short: string;
  effect: string;
}

export const PRICE_OPTIONS: PriceOptionCopy[] = [
  {
    level: 'low',
    label: 'Низкая',
    short: 'Выручка −6% · деревня +1',
    effect:
      'Выручка −6%, зато деревня довольна на 1 балл больше: чаще выбирает ваши заведения.',
  },
  {
    level: 'normal',
    label: 'Обычная',
    short: 'Без бонусов и штрафов',
    effect: 'Обычная цена: без бонусов и штрафов.',
  },
  {
    level: 'high',
    label: 'Высокая',
    short: 'Выручка +8% · деревня −1',
    effect: 'Выручка +8%, но деревня довольна на 1 балл меньше.',
  },
];

export function priceOption(level: PriceLevel): PriceOptionCopy {
  return PRICE_OPTIONS.find((item) => item.level === level) ?? PRICE_OPTIONS[1];
}

export function lastMonthSummary(business: BusinessState): string {
  if (business.revenueLastCycle === 0 && business.expensesLastCycle === 0) {
    return 'Пока нет данных — первый отчёт придёт в конце месяца.';
  }
  return `${formatMoney(business.revenueLastCycle)} доход · ${formatMoney(
    business.expensesLastCycle,
  )} расход`;
}

export function lowNeedsWarning(hunger: number, energy: number): string | null {
  const lowHunger = hunger < NEED_RATES.lowNeedThreshold;
  const lowEnergy = energy < NEED_RATES.lowNeedThreshold;
  if (!lowHunger && !lowEnergy) return null;
  const what =
    lowHunger && lowEnergy ? 'Голод и усталость' : lowHunger ? 'Голод' : 'Усталость';
  const penalty = Math.round(NEED_RATES.lowNeedIncomePenalty * 100);
  return `${what} ниже ${NEED_RATES.lowNeedThreshold} — в конце месяца прибыль могут урезать на ${penalty}–${
    penalty * 2
  }%.`;
}

export const BUILD_LEAD: Record<BusinessType, string> = {
  cafe: 'Кофейня — свежий кофе и выпечка. Хорошо заходит рядом с пекарней.',
  hotel: 'Отель — ночлег для гостей деревни. Бар рядом повышает выручку.',
  shop: 'Магазин — повседневные товары; стабильный спрос без партнёров.',
  bakery:
    'Пекарня — свежий хлеб. Открытая пекарня добавляет +10% к выручке ваших кофейен.',
  bar: 'Бар — вечерние посиделки. Открытый бар добавляет +10% к выручке ваших отелей.',
};
