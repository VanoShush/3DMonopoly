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

function promoterWindow(cycleTime: number): { start: number; length: number } {
  const finite = Number.isFinite(cycleTime) ? cycleTime : 0;
  const start = Math.min(Math.max(0, finite), CYCLE_SECONDS);
  return { start, length: Math.max(30, CYCLE_SECONDS - start) };
}

/**
 * План промоутера: цели promoterTargets и время due, равномерно
 * распределённое по остатку месяца. При найме в середине месяца (или
 * пересборке плана) распределяются только оставшиеся цели fromIndex…
 * с детерминированным джиттером seededUnit(cycle, plotId, 'promoterTime', i).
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

  const window = promoterWindow(input.cycleTime);
  const planned: PlannedPromoterTarget[] = [];
  for (let index = from; index < total; index += 1) {
    const slot = index - from;
    const jitter = seededUnit(input.cycle, input.plotId, 'promoterTime', index);
    const fraction = (slot + 0.5 + (jitter - 0.5) * 0.25) / outstanding;
    const due = Math.min(CYCLE_SECONDS - 0.5, window.start + fraction * window.length);
    const target = targets[index];
    planned.push({ index, npcId: target.npcId, willGo: target.willGo, due });
  }
  return planned;
}
