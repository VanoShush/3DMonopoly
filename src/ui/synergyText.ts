import { BUSINESS_DEFS } from '../data/balance';
import type { BusinessType } from '../data/types';

export interface SynergyCopy {
  title: string;
  detail: string;
  active: boolean;
}

/** Тексты для кофейни и отеля — тех, кто получает бонус от партнёра. */
const BOOSTED: Partial<
  Record<BusinessType, { active: string; inactive: string }>
> = {
  cafe: {
    active: 'Бонус уже учтён в прогнозе прибыли этой кофейни.',
    inactive: 'Бонус включится, когда пекарня будет построена и открыта.',
  },
  hotel: {
    active: 'Бонус уже учтён в прогнозе прибыли этого отеля.',
    inactive: 'Бонус включится, когда бар будет построен и открыт.',
  },
};

const NEED_TITLE: Partial<Record<BusinessType, string>> = {
  cafe: 'Постройте и откройте пекарню — она добавит +10% к выручке',
  hotel: 'Постройте и откройте бар — он добавит +10% к выручке',
};

const ACTIVE_TITLE: Partial<Record<BusinessType, string>> = {
  cafe: 'Пекарня работает: +10% к выручке',
  hotel: 'Бар работает: +10% к выручке',
};

const SUPPORT_TITLE: Partial<Record<BusinessType, string>> = {
  bakery: 'Помогает кофейням: +10% к выручке',
  bar: 'Помогает отелям: +10% к выручке',
};

const SUPPORT_TARGET: Partial<Record<BusinessType, BusinessType>> = {
  bakery: 'cafe',
  bar: 'hotel',
};

const PARTNER_OPEN: Partial<Record<BusinessType, string>> = {
  cafe: 'открытая кофейня',
  hotel: 'открытый отель',
};

const PARTNER_BUILD: Partial<Record<BusinessType, string>> = {
  cafe: 'кофейню',
  hotel: 'отель',
};

export function synergyCopy(
  type: BusinessType,
  activeTypes: ReadonlySet<BusinessType>,
): SynergyCopy | null {
  const def = BUSINESS_DEFS[type];
  if (def.synergy) {
    // Пекарня и бар поддерживают партнёров: показываем, работает ли бонус.
    const target = def.synergy.target;
    const active = activeTypes.has(target);
    return {
      title: `Бонус: ${def.synergy.label}`,
      detail: active
        ? `У вас есть ${PARTNER_OPEN[target] ?? 'партнёр'} — бонус уже работает.`
        : `Постройте и откройте ${PARTNER_BUILD[target] ?? 'партнёра'}, чтобы бонус заработал.`,
      active,
    };
  }

  const support: BusinessType | null =
    type === 'cafe' ? 'bakery' : type === 'hotel' ? 'bar' : null;
  if (!support) return null;

  const active = activeTypes.has(support);
  return {
    title: active
      ? ACTIVE_TITLE[type] ?? '+10%'
      : NEED_TITLE[type] ?? 'Нужен партнёр для +10%',
    detail: active
      ? BOOSTED[type]?.active ?? 'Бонус учтён в выручке этого бизнеса.'
      : BOOSTED[type]?.inactive ?? 'Постройте и откройте партнёра.',
    active,
  };
}

export function supportBonusState(
  type: BusinessType,
  activeTypes: ReadonlySet<BusinessType>,
): SynergyCopy | null {
  const title = SUPPORT_TITLE[type];
  const target = SUPPORT_TARGET[type];
  if (!title || !target) return null;
  const active = activeTypes.has(target);
  return {
    title,
    detail: active
      ? `У вас есть ${PARTNER_OPEN[target] ?? 'партнёр'} — бонус уже работает.`
      : `Постройте и откройте ${PARTNER_BUILD[target] ?? 'партнёра'}, чтобы бонус заработал.`,
    active,
  };
}
