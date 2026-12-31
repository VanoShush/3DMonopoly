import { CYCLE_SECONDS, MAX_VISIBLE_PROMOTERS } from '../data/balance';
import { PLOT_DEFS } from '../data/plots';
import type { BoardsState, BusinessState, PlotState } from '../data/types';
import { promoterTargets, seededUnit } from './demand';
import { isOpenBusiness } from './lifeSchedule';

/** Бизнес с промоутером, который должен быть виден в мире. */
export function hasVisiblePromoter(
  plot: PlotState | null | undefined,
  playerId: string,
): boolean {
  if (!plot || plot.ownerId !== playerId) return false;
  const business = plot.business;
  return Boolean(
    business &&
      business.promoter !== null &&
      business.open &&
      business.constructionEndsCycle === null,
  );
}

export interface VisiblePromoterPlots {
  /** Первые max участков в порядке PLOT_DEFS, для которых создаются модели. */
  visible: string[];
  /** Всего бизнесов игрока с промоутером (включая невидимые сверх лимита). */
  total: number;
}

/**
 * Отбирает видимых промоутеров детерминированно: только свои открытые
 * бизнесы вне стройки с нанятым промоутером, не больше max моделей,
 * строго в порядке PLOT_DEFS.
 */
export function selectVisiblePromoterPlots(
  plots: Record<string, PlotState> | null | undefined,
  playerId: string,
  max: number = MAX_VISIBLE_PROMOTERS,
): VisiblePromoterPlots {
  const visible: string[] = [];
  let total = 0;
  if (!plots) return { visible, total };
  const limit = Math.max(0, Math.trunc(max));
  for (const def of PLOT_DEFS) {
    const plot = plots[def.id];
    if (!hasVisiblePromoter(plot, playerId)) continue;
    total += 1;
    if (visible.length < limit) visible.push(def.id);
  }
  return { visible, total };
}

/**
 * Хвостовой запас месяца для последней цели промоутера: дорога по графу
 * до жителя (маршруты бывают 30–90 с), агитация 2 с и раздумье жителя ~2 с.
 * Последняя цель назначается не позже CYCLE_SECONDS - PROMOTER_TAIL_MARGIN,
 * чтобы успеть завершиться до сброса цикла.
 */
export const PROMOTER_TAIL_MARGIN = 75;

/** Поздний старт не назначает цели позже, чем за 5 с до конца месяца. */
const LATEST_DUE_BEFORE_END = 5;

export interface PromoterPlanInput {
  cycle: number;
  cycleTime: number;
  plotId: string;
  business: BusinessState;
  boards?: BoardsState;
  villageScore: number;
  /** Индекс первой неотработанной цели (уже разрешённые цели не пересчитываются). */
  fromIndex?: number;
}

export interface PlannedPromoterTarget {
  /** Позиция цели в полном списке promoterTargets (0..5). */
  index: number;
  npcId: string;
  willGo: boolean;
  /** Секунда месяца, когда цель пора начинать. */
  due: number;
}

export interface PromoterScheduleWindow {
  start: number;
  /** Полезная часть остатка месяца без хвостового запаса (>= 0). */
  usable: number;
}

export function promoterScheduleWindow(cycleTime: number): PromoterScheduleWindow {
  const finite = Number.isFinite(cycleTime) ? cycleTime : 0;
  const start = Math.min(Math.max(0, finite), CYCLE_SECONDS);
  return {
    start,
    usable: Math.max(0, CYCLE_SECONDS - start - PROMOTER_TAIL_MARGIN),
  };
}

/**
 * План промоутера: цели promoterTargets и время due, равномерно
 * распределённое по полезной части остатка месяца (без хвостового запаса
 * PROMOTER_TAIL_MARGIN на дорогу, агитацию и раздумье жителя).
 *
 * При найме в середине месяца (или пересборке плана) распределяются только
 * оставшиеся цели fromIndex… по usable-окну с детерминированным джиттером
 * seededUnit(cycle, plotId, 'promoterTime', i), не выходящим за границы окна.
 * Если usable <= 0 (до конца месяца меньше хвостового запаса), все
 * оставшиеся цели назначаются на start (не позже CYCLE_SECONDS - 5): FSM
 * промоутера обрабатывает их последовательно, по одной, а не пачкой на 479.5 с.
 */
export function planPromoterTargets(input: PromoterPlanInput): PlannedPromoterTarget[] {
  if (!isOpenBusiness(input.business) || input.business.promoter === null) return [];
  const targets = promoterTargets({
    cycle: input.cycle,
    plotId: input.plotId,
    business: input.business,
    boards: input.boards,
    villageScore: input.villageScore,
  });
  const total = targets.length;
  const from = Math.min(Math.max(0, Math.trunc(input.fromIndex ?? 0)), total);
  const outstanding = total - from;
  if (outstanding <= 0) return [];

  const window = promoterScheduleWindow(input.cycleTime);
  const planned: PlannedPromoterTarget[] = [];
  for (let index = from; index < total; index += 1) {
    const slot = index - from;
    let due = Math.min(window.start, CYCLE_SECONDS - LATEST_DUE_BEFORE_END);
    if (window.usable > 0) {
      const jitter = seededUnit(input.cycle, input.plotId, 'promoterTime', index);
      const fraction = (slot + 0.5 + (jitter - 0.5) * 0.25) / outstanding;
      due = window.start + fraction * window.usable;
    }
    const target = targets[index];
    planned.push({ index, npcId: target.npcId, willGo: target.willGo, due });
  }
  return planned;
}
