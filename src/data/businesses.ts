import {
  BUSINESS_DEFS,
  BUSINESS_SIZE_RANK,
  LICENSE_BASE,
  PLOT_SIZE_RANK,
  REPAIR_RATE,
  UPGRADE_2_RATE,
  UPGRADE_3_RATE,
} from './balance';
import type { BusinessState, BusinessType, PlotDef, PlotState, PriceLevel } from './types';

export function createBusiness(type: BusinessType, currentCycle: number): BusinessState {
  return {
    type,
    level: 1,
    condition: 100,
    employee: false,
    priceLevel: 'normal',
    open: true,
    constructionEndsCycle: currentCycle,
    revenueLastCycle: 0,
    expensesLastCycle: 0,
    pendingRevenue: 0,
    priceChangedCycle: null,
    shiftBonus: false,
    promoter: null,
    invitedVisits: 0,
    invitedNames: [],
    lastClients: null,
  };
}

export function canBuildOnPlot(type: BusinessType, plot: PlotDef): boolean {
  const def = BUSINESS_DEFS[type];
  return BUSINESS_SIZE_RANK[def.size] <= PLOT_SIZE_RANK[plot.size];
}

export function buildCost(type: BusinessType): number {
  return BUSINESS_DEFS[type].buildCost;
}

export function licenseCost(businessCount: number, freeLicense: boolean): number {
  if (freeLicense) return 0;
  return LICENSE_BASE * (businessCount + 1);
}

export function upgradeCost(type: BusinessType, level: 1 | 2 | 3): number {
  const def = BUSINESS_DEFS[type];
  if (level >= 3) return 0;
  return Math.round(def.buildCost * (level === 1 ? UPGRADE_2_RATE : UPGRADE_3_RATE));
}

export function repairCost(type: BusinessType, condition: number, discount = false): number {
  const def = BUSINESS_DEFS[type];
  const base = Math.round(def.buildCost * REPAIR_RATE * (1 - condition / 100));
  return discount ? Math.round(base * 0.9) : base;
}

export function propertyValue(plot: PlotDef, business: BusinessState | null): number {
  if (!business) return plot.price;
  const def = BUSINESS_DEFS[business.type];
  const upgrades =
    business.level >= 2 ? Math.round(def.buildCost * UPGRADE_2_RATE) : 0;
  const upgrades3 =
    business.level >= 3 ? Math.round(def.buildCost * UPGRADE_3_RATE) : 0;
  return plot.price + def.buildCost + upgrades + upgrades3;
}

export function businessCapitalValue(business: BusinessState): number {
  const def = BUSINESS_DEFS[business.type];
  const upgrades =
    business.level >= 2 ? Math.round(def.buildCost * UPGRADE_2_RATE) : 0;
  const upgrades3 =
    business.level >= 3 ? Math.round(def.buildCost * UPGRADE_3_RATE) : 0;
  return Math.round(
    (def.buildCost + upgrades + upgrades3) *
      (0.6 + 0.4 * (business.condition / 100)),
  );
}

export function priceLabel(level: PriceLevel): string {
  return level === 'low' ? 'Низкая' : level === 'high' ? 'Высокая' : 'Обычная';
}

export function playerMealPrice(level: PriceLevel): number {
  return level === 'low' ? 20 : level === 'high' ? 40 : 30;
}

export function playerSleepPrice(level: PriceLevel): number {
  return level === 'low' ? 40 : level === 'high' ? 80 : 60;
}

export function businessDisplayName(plotState: PlotState): string {
  if (!plotState.business) return 'Пустой участок';
  return BUSINESS_DEFS[plotState.business.type].name;
}

export const BUSINESS_TYPE_ORDER: BusinessType[] = [
  'cafe',
  'shop',
  'hotel',
  'bakery',
  'bar',
];

export interface BusinessFootprint {
  width: number;
  depth: number;
}

export const BUSINESS_FOOTPRINTS: Record<BusinessType, BusinessFootprint> = {
  cafe: { width: 7.2, depth: 4.8 },
  shop: { width: 8.6, depth: 5.6 },
  hotel: { width: 11, depth: 7 },
  bakery: { width: 7.2, depth: 4.8 },
  bar: { width: 8.4, depth: 5.2 },
};

export function businessFootprint(type: BusinessType): BusinessFootprint {
  return BUSINESS_FOOTPRINTS[type];
}
