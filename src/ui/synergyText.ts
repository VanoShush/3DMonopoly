import { BUSINESS_DEFS } from '../data/balance';
import type { BusinessType } from '../data/types';

export interface SynergyCopy {
  title: string;
  detail: string;
  active: boolean;
}

const BOOSTED_DETAILS: Partial<
  Record<BusinessType, { active: string; inactive: string }>
> = {
  cafe: {
    active: 'Бонус активен: есть открытая кофейня.',
    inactive: 'Постройте и откройте кофейню, чтобы включить бонус.',
  },
  hotel: {
    active: 'Бонус активен: есть открытый отель.',
    inactive: 'Постройте и откройте отель, чтобы включить бонус.',
  },
};

const NEED_TITLE: Partial<Record<BusinessType, string>> = {
  cafe: 'Нужна пекарня для +10%',
  hotel: 'Нужен бар для +10%',
};

const ACTIVE_TITLE: Partial<Record<BusinessType, string>> = {
  cafe: 'Пекарня работает: +10%',
  hotel: 'Бар работает: +10%',
};

export function synergyCopy(
  type: BusinessType,
  activeTypes: ReadonlySet<BusinessType>,
): SynergyCopy | null {
  const def = BUSINESS_DEFS[type];
  if (def.synergy) {
    const active = activeTypes.has(def.synergy.target);
    const details = BOOSTED_DETAILS[def.synergy.target];
    return {
      title: `Бонус: ${def.synergy.label}`,
      detail: active
        ? details?.active ?? 'Бонус активен.'
        : details?.inactive ?? 'Нужен партнёр, чтобы включить бонус.',
      active,
    };
  }

  const support: BusinessType | null =
    type === 'cafe' ? 'bakery' : type === 'hotel' ? 'bar' : null;
  if (!support) return null;

  const supportDef = BUSINESS_DEFS[support];
  const active = activeTypes.has(support);
  return {
    title: active
      ? ACTIVE_TITLE[type] ?? '+10%'
      : NEED_TITLE[type] ?? 'Нужен партнёр для +10%',
    detail: active
      ? 'Бонус учтён в выручке этого бизнеса.'
      : `Постройте и откройте ${supportDef.name.toLowerCase()}.`,
    active,
  };
}
