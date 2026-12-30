import {
  AP_PER_CYCLE,
  BUSINESS_DEFS,
  BUSINESS_LIST,
  CONDITION_DECAY,
  CORE_TRAFFIC,
  MONTHLY_ALLOWANCE,
  NEED_RATES,
  NO_EMPLOYEE_REVENUE_FACTOR,
  PRICE_MULTIPLIERS,
  PROPERTY_TAX_RATE,
  SALES_TAX_RATE,
} from '../data/balance';
import { PLOT_BY_ID } from '../data/plots';
import type {
  BusinessState,
  BusinessType,
  MonthLine,
  MonthSummary,
  PlayerState,
  PlotDef,
  PlotState,
} from '../data/types';

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function levelMultiplier(level: 1 | 2 | 3): number {
  return level === 1 ? 1 : level === 2 ? 1.4 : 1.8;
}

export function conditionMultiplier(condition: number): number {
  return 0.5 + 0.5 * (clamp(condition, 0, 100) / 100);
}

export function villageTrafficBonus(villageScore: number): number {
  return clamp(1 + villageScore / 1000, 0.9, 1.2);
}

export function propertyTaxForPlot(
  plotDef: PlotDef,
  business: BusinessState | null,
): number {
  const def = business ? BUSINESS_DEFS[business.type] : null;
  const upgrades =
    business && def
      ? (business.level >= 2 ? Math.round(def.buildCost * 0.6) : 0) +
        (business.level >= 3 ? Math.round(def.buildCost * 1.0) : 0)
      : 0;
  const value = plotDef.price + (def?.buildCost ?? 0) + upgrades;
  return Math.round(value * PROPERTY_TAX_RATE);
}

export interface BusinessMonthlyResult {
  revenue: number;
  expenses: number;
  net: number;
  propertyTax: number;
  synergyApplied: boolean;
}

export interface SynergyApplication {
  multiplier: number;
  support: BusinessType | null;
  rate: number;
}

export function activeBusinessTypes(
  plots: Record<string, PlotState>,
  ownerId: string,
): Set<BusinessType> {
  const types = new Set<BusinessType>();
  for (const plot of Object.values(plots)) {
    if (plot.ownerId !== ownerId || !plot.business) continue;
    if (
      plot.business.constructionEndsCycle !== null ||
      !plot.business.open
    ) {
      continue;
    }
    types.add(plot.business.type);
  }
  return types;
}

export function synergyForBusiness(
  type: BusinessType,
  activeTypes: ReadonlySet<BusinessType>,
): SynergyApplication {
  let best: SynergyApplication = {
    multiplier: 1,
    support: null,
    rate: 0,
  };
  for (const support of BUSINESS_LIST) {
    const synergy = support.synergy;
    if (!synergy || synergy.target !== type || support.type === type) {
      continue;
    }
    if (!activeTypes.has(support.type)) continue;
    if (synergy.rate > best.rate) {
      best = {
        multiplier: 1 + synergy.rate,
        support: support.type,
        rate: synergy.rate,
      };
    }
  }
  return best;
}

export function businessMonthlyResult(
  plotDef: PlotDef,
  business: BusinessState,
  villageScore: number,
  synergyMultiplier = 1,
): BusinessMonthlyResult {
  const def = BUSINESS_DEFS[business.type];
  const propertyTax = propertyTaxForPlot(plotDef, business);
  if (!business.open) {
    return {
      revenue: 0,
      expenses: propertyTax,
      net: -propertyTax,
      propertyTax,
      synergyApplied: false,
    };
  }
  const price = PRICE_MULTIPLIERS[business.priceLevel];
  const employeeFactor = business.employee ? 1 : NO_EMPLOYEE_REVENUE_FACTOR;
  const baseRevenue =
    def.baseRevenue *
    levelMultiplier(business.level) *
    conditionMultiplier(business.condition) *
    price.price *
    price.traffic *
    employeeFactor *
    CORE_TRAFFIC *
    villageTrafficBonus(villageScore) *
    (business.shiftBonus ? 1.1 : 1) *
    synergyMultiplier;
  const revenue = baseRevenue + business.pendingRevenue;
  const expenses =
    revenue * def.supplyRate +
    (business.employee ? def.salary : 0) +
    revenue * SALES_TAX_RATE +
    propertyTax;
  return {
    revenue: Math.round(revenue),
    expenses: Math.round(expenses),
    net: Math.round(revenue - expenses),
    propertyTax,
    synergyApplied: synergyMultiplier > 1,
  };
}

/**
 * Прогноз прибыли бизнеса на конец месяца по текущим настройкам.
 * Повторяет цепочку endMonth: activeBusinessTypes → synergyForBusiness →
 * businessMonthlyResult. override позволяет оценить эффект действия
 * (улучшение, ремонт, сотрудник, цена, открытие, подработка).
 * Для строящегося объекта возвращает null: в этом месяце дохода нет.
 */
export function forecastBusiness(
  plotDef: PlotDef,
  business: BusinessState,
  plots: Record<string, PlotState>,
  villageScore: number,
  ownerId: string,
  override?: Partial<BusinessState>,
): BusinessMonthlyResult | null {
  const current = override ? { ...business, ...override } : business;
  if (current.constructionEndsCycle !== null) return null;
  const activeTypes = activeBusinessTypes(plots, ownerId);
  const synergy = synergyForBusiness(current.type, activeTypes);
  return businessMonthlyResult(
    plotDef,
    current,
    villageScore,
    synergy.multiplier,
  );
}

export interface BuildProjection {
  revenue: number;
  expenses: number;
  net: number;
  paybackMonths: number | null;
}

/**
 * Оценка «при полной загрузке» для карточки стройки: уровень 1, состояние
 * 100%, обычная цена, сотрудник. setupCost — стройка + лицензия.
 */
export function projectBusinessAtFullLoad(
  plotDef: PlotDef,
  type: BusinessType,
  villageScore: number,
  activeTypes: ReadonlySet<BusinessType>,
  setupCost: number,
): BuildProjection {
  const template: BusinessState = {
    type,
    level: 1,
    condition: 100,
    employee: true,
    priceLevel: 'normal',
    open: true,
    constructionEndsCycle: null,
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
  const synergy = synergyForBusiness(type, activeTypes);
  const result = businessMonthlyResult(
    plotDef,
    template,
    villageScore,
    synergy.multiplier,
  );
  return {
    revenue: result.revenue,
    expenses: result.expenses,
    net: result.net,
    paybackMonths:
      setupCost > 0 && result.net > 0
        ? Math.ceil(setupCost / result.net)
        : null,
  };
}

export function calculateVillageScore(plots: Record<string, PlotState>): number {
  let score = 0;
  for (const [plotId, plot] of Object.entries(plots)) {
    const def = PLOT_BY_ID[plotId];
    if (!plot.ownerId || !plot.business || !def) continue;
    if (plot.business.constructionEndsCycle !== null) continue;
    const businessDef = BUSINESS_DEFS[plot.business.type];
    score += businessDef.points;
    score += (plot.business.level - 1) * 2;
    if (plot.business.priceLevel === 'low') score += 1;
    if (plot.business.priceLevel === 'high') score -= 1;
  }
  return score;
}

export function calculateCapital(
  cash: number,
  plots: Record<string, PlotState>,
): number {
  let total = cash;
  for (const [plotId, plot] of Object.entries(plots)) {
    if (!plot.ownerId) continue;
    const def = PLOT_BY_ID[plotId];
    if (!def) continue;
    total += def.price;
    if (plot.business) {
      const businessDef = BUSINESS_DEFS[plot.business.type];
      const upgrades =
        (plot.business.level >= 2 ? Math.round(businessDef.buildCost * 0.6) : 0) +
        (plot.business.level >= 3 ? Math.round(businessDef.buildCost * 1.0) : 0);
      total += Math.round(
        (businessDef.buildCost + upgrades) *
          (0.6 + 0.4 * (plot.business.condition / 100)),
      );
    }
  }
  return total;
}

export interface MonthEndInput {
  cycle: number;
  player: PlayerState;
  plots: Record<string, PlotState>;
  villageScore: number;
  slept: boolean;
  sleepEnergy?: number;
}

export interface MonthEndResult {
  summary: MonthSummary;
  player: PlayerState;
  plots: Record<string, PlotState>;
  villageScore: number;
}

function clonePlots(plots: Record<string, PlotState>): Record<string, PlotState> {
  return structuredClone(plots);
}

function clonePlayer(player: PlayerState): PlayerState {
  return structuredClone(player);
}

export function endMonth(input: MonthEndInput): MonthEndResult {
  const player = clonePlayer(input.player);
  const plots = clonePlots(input.plots);
  const activeTypes = activeBusinessTypes(plots, player.id);
  const lines: MonthLine[] = [];
  let totalRevenue = 0;
  let totalExpenses = 0;
  let businessNet = 0;
  const hungerPenalty = player.hunger < NEED_RATES.lowNeedThreshold;
  const energyPenalty = player.energy < NEED_RATES.lowNeedThreshold;
  const penaltyRate =
    (hungerPenalty ? NEED_RATES.lowNeedIncomePenalty : 0) +
    (energyPenalty ? NEED_RATES.lowNeedIncomePenalty : 0);

  for (const [plotId, plot] of Object.entries(plots)) {
    if (!plot.ownerId) continue;
    const def = PLOT_BY_ID[plotId];
    if (!def) continue;

    let line: MonthLine;

    if (plot.business) {
      const business = plot.business;
      const businessDef = BUSINESS_DEFS[business.type];
      if (business.constructionEndsCycle !== null) {
        const completed = business.constructionEndsCycle <= input.cycle;
        if (completed) {
          business.constructionEndsCycle = null;
          lines.push({
            name: `${businessDef.name} — стройка завершена`,
            revenue: 0,
            expenses: 0,
            net: 0,
          });
        }
        const tax = propertyTaxForPlot(def, business);
        line = {
          name: completed
            ? `${businessDef.name} — налог на имущество`
            : `${businessDef.name} — строится`,
          revenue: 0,
          expenses: completed ? tax : 0,
          net: completed ? -tax : 0,
        };
      } else if (!business.open) {
        const tax = propertyTaxForPlot(def, business);
        business.shiftBonus = false;
        line = {
          name: `${businessDef.name} — закрыто`,
          revenue: 0,
          expenses: tax,
          net: -tax,
        };
      } else {
        const synergy = synergyForBusiness(business.type, activeTypes);
        const result = businessMonthlyResult(
          def,
          business,
          input.villageScore,
          synergy.multiplier,
        );
        const suffix =
          result.synergyApplied && synergy.support
            ? ` · ${BUSINESS_DEFS[synergy.support].name.toLowerCase()} +${Math.round(
                synergy.rate * 100,
              )}%`
            : '';
        line = {
          name: `${businessDef.name} — ур. ${business.level}${suffix}`,
          revenue: result.revenue,
          expenses: result.expenses,
          net: result.net,
        };
        business.revenueLastCycle = result.revenue;
        business.expensesLastCycle = result.expenses;
        business.pendingRevenue = 0;
        business.shiftBonus = false;
        businessNet += result.net;
      }

      if (business.constructionEndsCycle === null) {
        business.condition = clamp(
          business.condition - CONDITION_DECAY,
          0,
          100,
        );
        if (business.condition <= 25) business.open = false;
      }
    } else {
      const tax = Math.round(def.price * PROPERTY_TAX_RATE);
      line = {
        name: `Участок ${def.index + 1} — налог`,
        revenue: 0,
        expenses: tax,
        net: -tax,
      };
    }

    totalRevenue += line.revenue;
    totalExpenses += line.expenses;
    lines.push(line);
  }

  const penalty = Math.round(
    Math.max(0, businessNet) * clamp(penaltyRate, 0, 0.2),
  );
  if (penalty > 0) {
    lines.push({
      name: 'Штраф за голод/усталость',
      revenue: 0,
      expenses: penalty,
      net: -penalty,
    });
    totalExpenses += penalty;
  }

  let cash = player.cash + totalRevenue - totalExpenses + MONTHLY_ALLOWANCE;
  let message = 'Месяц завершён.';
  if (cash < 0) {
    cash = 0;
    let quitCount = 0;
    for (const plot of Object.values(plots)) {
      if (plot.ownerId && plot.business?.employee) {
        plot.business.employee = false;
        plot.business.condition = clamp(plot.business.condition - 10, 0, 100);
        plot.business.open = false;
        quitCount += 1;
      }
    }
    if (quitCount > 0) {
      message = `Не хватило денег на зарплаты. Сотрудники уволились: ${quitCount}.`;
    } else {
      message = 'Денег не хватило на расходы. Придётся подработать.';
    }
  }

  player.cash = cash;
  player.ap = AP_PER_CYCLE;
  player.energy = input.slept
    ? clamp(input.sleepEnergy ?? 100, 0, 100)
    : Math.max(0, player.energy - NEED_RATES.fatiguePenaltyEnergy);
  player.health = clamp(player.health, 0, 100);

  const capital = calculateCapital(cash, plots);
  const net = totalRevenue - totalExpenses + MONTHLY_ALLOWANCE;
  const summary: MonthSummary = {
    cycle: input.cycle,
    lines,
    allowance: MONTHLY_ALLOWANCE,
    totalRevenue,
    totalExpenses,
    net,
    capital,
    penaltyApplied: penalty > 0,
    message,
  };

  return {
    summary,
    player,
    plots,
    villageScore: calculateVillageScore(plots),
  };
}

export function withQuestReward(
  summary: MonthSummary,
  reward: number,
  label: string,
  capital: number,
): MonthSummary {
  return {
    ...summary,
    lines: [
      ...summary.lines,
      {
        name: label,
        revenue: reward,
        expenses: 0,
        net: reward,
      },
    ],
    totalRevenue: summary.totalRevenue + reward,
    net: summary.net + reward,
    capital,
  };
}
