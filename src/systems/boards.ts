import { BUSINESS_DEFS } from '../data/balance';
import { BOARD_BY_ID, emptyBoards } from '../data/boards';
import type { BoardAd, BoardId, BoardsState, PlotState } from '../data/types';
import { formatMoney } from '../utils/format';

export type BoardBuyError =
  | 'unknown-board'
  | 'no-business'
  | 'not-open'
  | 'already-ordered'
  | 'no-cash';

export interface BoardBuyCheck {
  ok: boolean;
  reason: BoardBuyError | null;
  ad: BoardAd | null;
  price: number;
  bonus: number;
}

export function boardBuyCheck(
  boards: BoardsState,
  boardId: BoardId,
  plotId: string,
  plots: Record<string, PlotState>,
  ownerId: string,
  cash: number,
): BoardBuyCheck {
  const def = BOARD_BY_ID[boardId];
  if (!def) return { ok: false, reason: 'unknown-board', ad: null, price: 0, bonus: 0 };
  const base = { price: def.price, bonus: def.bonus };
  const plot = plots[plotId];
  const business = plot && plot.ownerId === ownerId ? plot.business : null;
  if (!business) return { ok: false, reason: 'no-business', ad: null, ...base };
  if (business.constructionEndsCycle !== null || !business.open) {
    return { ok: false, reason: 'not-open', ad: null, ...base };
  }
  if (boards[boardId]?.next) return { ok: false, reason: 'already-ordered', ad: null, ...base };
  if (cash < def.price) return { ok: false, reason: 'no-cash', ad: null, ...base };
  return {
    ok: true,
    reason: null,
    ad: { plotId, type: business.type, name: BUSINESS_DEFS[business.type].name, bonus: def.bonus },
    ...base,
  };
}

export function applyBoardOrder(
  boards: BoardsState,
  boardId: BoardId,
  ad: BoardAd,
): BoardsState {
  return {
    ...boards,
    [boardId]: { ...(boards[boardId] ?? { current: null, next: null }), next: ad },
  };
}

function isAdAlive(ad: BoardAd, plots: Record<string, PlotState>): boolean {
  const plot = plots[ad.plotId];
  const business = plot?.business;
  return Boolean(
    plot?.ownerId &&
      business &&
      business.type === ad.type &&
      business.constructionEndsCycle === null &&
      business.open,
  );
}

export function rolloverBoards(
  boards: BoardsState,
  plots: Record<string, PlotState>,
): BoardsState {
  const next = emptyBoards();
  for (const id of ['square', 'west', 'river'] as const) {
    const slot = boards?.[id] ?? { current: null, next: null };
    next[id] = {
      current: slot.next && isAdAlive(slot.next, plots) ? slot.next : null,
      next: null,
    };
  }
  return next;
}

export function boardBuyErrorText(reason: BoardBuyError, missing = 0): string {
  switch (reason) {
    case 'unknown-board':
      return 'Доска недоступна.';
    case 'no-business':
      return 'Нет открытого бизнеса — сначала постройте и откройте бизнес.';
    case 'not-open':
      return 'Бизнес закрыт или ещё строится — рекламировать нечего.';
    case 'already-ordered':
      return 'На следующий месяц плакат уже заказан.';
    case 'no-cash':
      return `Не хватает ${formatMoney(missing)}`;
  }
}
