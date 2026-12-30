import {
  AP_PER_CYCLE,
  BUSINESS_DEFS,
  BUSINESS_LIST,
  CONDITION_DECAY,
  MONTHLY_ALLOWANCE,
  NEED_RATES,
  PRICE_MULTIPLIERS,
  PROMOTER_SALARY,
  PROMOTER_SHARE_RATE,
  PROPERTY_TAX_RATE,
} from '../data/balance';
import { emptyBoards } from '../data/boards';
import { PLOT_BY_ID } from '../data/plots';
import type {
  BoardsState,
  BusinessState,
  BusinessType,
  ClientsBreakdown,
  MonthLine,
  MonthSummary,
  PlayerState,
  PlotDef,
  PlotState,
} from '../data/types';
import { rolloverBoards } from './boards';
import { capacityFor, clientsBreakdown, clientsNote } from './demand';
import { clamp, villageTrafficBonus } from './villageBonus';

export { clamp, villageTrafficBonus };

export function levelMultiplier(level: 1 | 2 | 3): number {
  return level === 1 ? 1 : level === 2 ? 1.4 : 1.8;
}

export function conditionMultiplier(condition: number): number {
  return 0.5 + 0.5 * (clamp(condition, 0, 100) / 100);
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
  materials: number;
  salary: number;
  promoterPay: number;
  upkeep: number;
  propertyTax: number;
  averageCheck: number;
  clients: ClientsBreakdown;
  synergyApplied: boolean;
}

export interface MonthContext {
  cycle: number;
  plotId: string;
  boards?: BoardsState;
}

export interface ForecastContext {
  cycle: number;
  boards?: BoardsState;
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
  ctx: MonthContext,
): BusinessMonthlyResult {
  const def = BUSINESS_DEFS[business.type];
  const propertyTax = propertyTaxForPlot(plotDef, business);
  const upkeep = def.upkeep + propertyTax;
  const clients = clientsBreakdown({
    cycle: ctx.cycle,
    plotId: ctx.plotId,
    business,
    boards: ctx.boards,
    villageScore,
  });
  if (!business.open) {
    return {
      revenue: 0,
      expenses: upkeep,
      net: -upkeep,
      materials: 0,
      salary: 0,
      promoterPay: 0,
      upkeep,
      propertyTax,
      averageCheck: 0,
      clients,
      synergyApplied: false,
    };
  }
  const price = PRICE_MULTIPLIERS[business.priceLevel];
  const averageCheck =
    def.avgCheck *
    price.price *
    conditionMultiplier(business.condition) *
    synergyMultiplier *
    (business.shiftBonus ? 1.1 : 1);
  const revenue = Math.round(clients.served * averageCheck) + business.pendingRevenue;
  const materials = Math.round(revenue * def.supplyRate);
  const salary = business.employee ? def.salary : 0;
  const promoterPay =
    business.promoter === 'salary'
      ? PROMOTER_SALARY
      : business.promoter === 'share'
        ? Math.round(revenue * PROMOTER_SHARE_RATE)
        : 0;
  const expenses = materials + salary + promoterPay + upkeep;
  return {
    revenue,
    expenses,
    net: revenue - expenses,
    materials,
    salary,
    promoterPay,
    upkeep,
    propertyTax,
    averageCheck: Math.round(averageCheck),
    clients,
    synergyApplied: synergyMultiplier > 1,
  };
}

/**
 * Прогноз прибыли бизнеса на конец месяца по текущим настройкам.
 * Повторяет цепочку endMonth: activeBusinessTypes → synergyForBusiness →
 * businessMonthlyResult. override позволяет оценить эффект действия
 * (улучшение, ремонт, сотрудник, цена, открытие, подработка, промоутер).
 * Для строящегося объекта возвращает null: в этом месяце дохода нет.
 */
export function forecastBusiness(
  plotDef: PlotDef,
  business: BusinessState,
  plots: Record<string, PlotState>,
  villageScore: number,
  ownerId: string,
  ctx: ForecastContext,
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
    { cycle: ctx.cycle, plotId: plotDef.id, boards: ctx.boards },
  );
}

export interface BuildProjection {
  revenue: number;
  expenses: number;
  net: number;
  paybackMonths: number | null;
  clients: number;
  avgCheck: number;
  upkeep: number;
}

/**
 * Оценка «при полной загрузке» для карточки стройки: уровень 1, состояние
 * 100%, обычная цена, сотрудник, без промоутера (8 гостей).
 * setupCost — стройка + лицензия.
 */
export function projectBusinessAtFullLoad(
  plotDef: PlotDef,
  type: BusinessType,
  villageScore: number,
  activeTypes: ReadonlySet<BusinessType>,
  setupCost: number,
): BuildProjection {
  const def = BUSINESS_DEFS[type];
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
  const clients = capacityFor(1, true); // 8 гостей: уровень 1 + сотрудник
  const avgCheck = Math.round(def.avgCheck * synergy.multiplier); // цена обычная, состояние 100%
  const revenue = clients * avgCheck;
  const materials = Math.round(revenue * def.supplyRate);
  const upkeep = def.upkeep + propertyTaxForPlot(plotDef, template);
  const expenses = materials + def.salary + upkeep;
  return {
    revenue,
    expenses,
    net: revenue - expenses,
    paybackMonths:
      setupCost > 0 && revenue - expenses > 0
        ? Math.ceil(setupCost / (revenue - expenses))
        : null,
    clients,
    avgCheck,
    upkeep,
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
  boards?: BoardsState;
}

export interface MonthEndResult {
  summary: MonthSummary;
  player: PlayerState;
  plots: Record<string, PlotState>;
  villageScore: number;
  boards: BoardsState;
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
        const upkeep = businessDef.upkeep + tax;
        line = {
          name: completed
            ? `${businessDef.name} — содержание и налоги`
            : `${businessDef.name} — строится`,
          revenue: 0,
          expenses: completed ? upkeep : 0,
          net: completed ? -upkeep : 0,
        };
      } else if (!business.open) {
        const tax = propertyTaxForPlot(def, business);
        const upkeep = businessDef.upkeep + tax;
        const clients = clientsBreakdown({
          cycle: input.cycle,
          plotId,
          business,
          boards: input.boards,
          villageScore: input.villageScore,
        });
        business.shiftBonus = false;
        business.invitedVisits = 0;
        business.invitedNames = [];
        business.lastClients = clients;
        business.revenueLastCycle = 0;
        business.expensesLastCycle = upkeep;
        line = {
          name: `${businessDef.name} — закрыто`,
          revenue: 0,
          expenses: upkeep,
          net: -upkeep,
        };
      } else {
        const synergy = synergyForBusiness(business.type, activeTypes);
        const result = businessMonthlyResult(
          def,
          business,
          input.villageScore,
          synergy.multiplier,
          { cycle: input.cycle, plotId, boards: input.boards },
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
          note: clientsNote(result.clients),
        };
        business.revenueLastCycle = result.revenue;
        business.expensesLastCycle = result.expenses;
        business.pendingRevenue = 0;
        business.shiftBonus = false;
        business.invitedVisits = 0;
        business.invitedNames = [];
        business.lastClients = result.clients;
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
      if (!plot.ownerId || !plot.business) continue;
      if (!plot.business.employee && !plot.business.promoter) continue;
      plot.business.employee = false;
      plot.business.promoter = null;
      plot.business.condition = clamp(plot.business.condition - 10, 0, 100);
      plot.business.open = false;
      quitCount += 1;
    }
    message =
      quitCount > 0
        ? `Не хватило денег на зарплаты и содержание. Сотрудники и промоутеры уволились, бизнесы закрыты: ${quitCount}.`
        : 'Денег не хватило на расходы. Придётся подработать.';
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
  const boards = rolloverBoards(input.boards ?? emptyBoards(), plots);

  return {
    summary,
    player,
    plots,
    villageScore: calculateVillageScore(plots),
    boards,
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
