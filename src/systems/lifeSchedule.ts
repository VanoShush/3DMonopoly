import { CYCLE_SECONDS } from '../data/balance';
import { BOARD_LIST } from '../data/boards';
import { DISTRICTS, DISTRICT_DEFS, RESIDENTS, residentsOfDistrict } from '../data/residents';
import type { BoardId, BoardsState, BusinessState, DistrictId } from '../data/types';
import { clientsBreakdown, passByPlan, seededUnit } from './demand';

export type LifeEventKind = 'pass' | 'extra' | 'board';

/** Событие визуального плана месяца для фоновых жителей. */
export interface LifeEvent {
  npcId: string;
  /** Секунда внутри месяца [0, CYCLE_SECONDS), когда событие пора запускать. */
  due: number;
  kind: LifeEventKind;
  /** Участок-бизнес для pass/extra; null у косметического чтения доски. */
  plotId: string | null;
  /** Заходит ли житель внутрь (у pass — только первые servedBase успешных). */
  enter: boolean;
  /** Доска, к которой идёт житель (extra с плакатом или косметическое чтение). */
  boardId: BoardId | null;
  /** Читает доску перед походом в бизнес (extra при активном плакате). */
  readBoard: boolean;
  /** Сколько раз событие уже откладывалось из-за занятости жителя. */
  attempts: number;
}

export interface ScheduleWindow {
  start: number;
  length: number;
  fullMonth: boolean;
}

/**
 * Окно планирования: в начале месяца события равномерно распределяются по
 * всему месяцу, а при появлении бизнеса/загрузке в середине месяца — по остатку.
 */
export function scheduleWindow(cycleTime: number): ScheduleWindow {
  const clamped = Math.min(Math.max(0, cycleTime), CYCLE_SECONDS);
  if (clamped < 1) {
    return { start: 0, length: CYCLE_SECONDS, fullMonth: true };
  }
  return {
    start: clamped,
    length: Math.max(30, CYCLE_SECONDS - clamped),
    fullMonth: false,
  };
}

export function isOpenBusiness(
  business: BusinessState | null | undefined,
): business is BusinessState {
  return Boolean(business && business.open && business.constructionEndsCycle === null);
}

export function compareLifeEvents(a: LifeEvent, b: LifeEvent): number {
  if (a.due !== b.due) return a.due - b.due;
  if (a.npcId !== b.npcId) return a.npcId < b.npcId ? -1 : 1;
  if (a.kind !== b.kind) return a.kind < b.kind ? -1 : 1;
  const aPlot = a.plotId ?? '';
  const bPlot = b.plotId ?? '';
  if (aPlot !== bPlot) return aPlot < bPlot ? -1 : 1;
  const aBoard = a.boardId ?? '';
  const bBoard = b.boardId ?? '';
  return aBoard < bBoard ? -1 : aBoard > bBoard ? 1 : 0;
}

export function boardDistrict(boardId: BoardId): DistrictId {
  for (const district of DISTRICTS) {
    if (DISTRICT_DEFS[district].boardId === boardId) return district;
  }
  return 'square';
}

/** Доски, на которых сейчас висит активный плакат этого участка. */
export function activePosterBoards(boards: BoardsState | undefined, plotId: string): BoardId[] {
  if (!boards) return [];
  return BOARD_LIST.filter((board) => boards[board.id]?.current?.plotId === plotId).map(
    (board) => board.id,
  );
}

function districtPool(district: DistrictId): string[] {
  const ids = residentsOfDistrict(district).map((resident) => resident.id);
  return ids.length > 0 ? ids : RESIDENTS.map((resident) => resident.id);
}

function pickFrom(pool: string[], ...seed: Array<string | number>): string {
  const index = Math.floor(seededUnit(...seed) * pool.length) % pool.length;
  return pool[index];
}

export interface BusinessPlanInput {
  cycle: number;
  plotId: string;
  business: BusinessState;
  boards?: BoardsState;
  villageScore: number;
  cycleTime: number;
}

/**
 * Проходы мимо бизнеса: все passByPlan, но внутрь заходят только первые
 * servedBase успешных (в порядке плана). Остальные просто проходят мимо.
 */
export function buildPassEvents(
  input: BusinessPlanInput & { alreadyDispatched?: number; alreadyEntered?: number },
): LifeEvent[] {
  if (!isOpenBusiness(input.business)) return [];
  const clients = clientsBreakdown({
    cycle: input.cycle,
    plotId: input.plotId,
    business: input.business,
    boards: input.boards,
    villageScore: input.villageScore,
  });
  const plan = passByPlan(input.cycle, input.plotId);
  const total = plan.length;
  if (total === 0) return [];

  const dispatched = Math.min(Math.max(0, input.alreadyDispatched ?? 0), total);
  const outstanding = total - dispatched;
  if (outstanding === 0) return [];

  const window = scheduleWindow(input.cycleTime);
  let servedRemaining = Math.max(0, clients.servedBase - (input.alreadyEntered ?? 0));
  const events: LifeEvent[] = [];
  for (let i = dispatched; i < total; i += 1) {
    const entry = plan[i];
    const order = i - dispatched;
    const due = window.fullMonth
      ? ((i + seededUnit(input.cycle, input.plotId, 'time', 'pass', i)) / total) *
        CYCLE_SECONDS
      : window.start + ((order + 0.5) / outstanding) * window.length;
    const enter = entry.success && servedRemaining > 0;
    if (enter) servedRemaining -= 1;
    events.push({
      npcId: entry.npcId,
      due,
      kind: 'pass',
      plotId: input.plotId,
      enter,
      boardId: null,
      readBoard: false,
      attempts: 0,
    });
  }
  return events;
}

/**
 * Дополнительные визиты (реклама/цена/репутация): при активном плакате житель
 * сначала читает доску своего района и идёт в бизнес, иначе — сразу в бизнес.
 */
export function buildExtraEvents(
  input: BusinessPlanInput & { alreadyDispatched?: number },
): LifeEvent[] {
  if (!isOpenBusiness(input.business)) return [];
  const clients = clientsBreakdown({
    cycle: input.cycle,
    plotId: input.plotId,
    business: input.business,
    boards: input.boards,
    villageScore: input.villageScore,
  });
  const total = clients.servedExtra;
  const dispatched = Math.min(Math.max(0, input.alreadyDispatched ?? 0), total);
  const outstanding = total - dispatched;
  if (outstanding === 0) return [];

  const window = scheduleWindow(input.cycleTime);
  const posters = activePosterBoards(input.boards, input.plotId);
  const allResidents = RESIDENTS.map((resident) => resident.id);
  const events: LifeEvent[] = [];
  for (let j = 0; j < outstanding; j += 1) {
    const index = dispatched + j;
    let boardId: BoardId | null = null;
    let pool = allResidents;
    if (posters.length > 0) {
      boardId = posters[index % posters.length];
      pool = districtPool(boardDistrict(boardId));
    }
    const npcId = pickFrom(pool, input.cycle, input.plotId, 'extra-npc', index);
    const due = window.fullMonth
      ? ((index + seededUnit(input.cycle, input.plotId, 'time', 'extra', index)) / total) *
        CYCLE_SECONDS
      : window.start +
        ((j + seededUnit(input.cycle, input.plotId, 'time', 'extra', index)) / outstanding) *
          window.length;
    events.push({
      npcId,
      due,
      kind: 'extra',
      plotId: input.plotId,
      enter: true,
      boardId,
      readBoard: boardId !== null,
      attempts: 0,
    });
  }
  return events;
}

/**
 * Косметические чтения досок: 1–2 события на доску за месяц, жители района
 * доски подходят к ней, читают 2.5 с и возвращаются к прогулке.
 */
export function buildBoardEvents(input: {
  cycle: number;
  cycleTime: number;
  alreadyDispatchedByBoard?: Partial<Record<BoardId, number>>;
}): LifeEvent[] {
  const window = scheduleWindow(input.cycleTime);
  const events: LifeEvent[] = [];
  for (const board of BOARD_LIST) {
    const pool = districtPool(boardDistrict(board.id));
    const total =
      1 + (seededUnit(input.cycle, board.id, 'board-count') < 0.5 ? 1 : 0);
    const dispatched = Math.min(
      Math.max(0, input.alreadyDispatchedByBoard?.[board.id] ?? 0),
      total,
    );
    const outstanding = total - dispatched;
    for (let j = 0; j < outstanding; j += 1) {
      const index = dispatched + j;
      const npcId = pickFrom(pool, input.cycle, board.id, 'board-npc', index);
      const jitter = seededUnit(input.cycle, board.id, 'time', 'board', index);
      const due = window.fullMonth
        ? ((index + jitter) / total) * CYCLE_SECONDS
        : window.start + ((j + jitter) / outstanding) * window.length;
      events.push({
        npcId,
        due,
        kind: 'board',
        plotId: null,
        enter: false,
        boardId: board.id,
        readBoard: false,
        attempts: 0,
      });
    }
  }
  return events;
}

/**
 * Сигнатура плана бизнеса: при изменении любого поля, влияющего на состав
 * событий, расписание участка пересобирается на остаток месяца.
 */
export function scheduleSignature(input: {
  cycle: number;
  plotId: string;
  business: BusinessState;
  boards?: BoardsState;
  villageScore: number;
}): string {
  const b = input.business;
  const posters = activePosterBoards(input.boards, input.plotId)
    .map((id) => `${id}:${input.boards?.[id]?.current?.bonus ?? 0}`)
    .join(',');
  return [
    input.cycle,
    input.plotId,
    b.type,
    b.level,
    b.employee ? 1 : 0,
    b.priceLevel,
    b.open ? 1 : 0,
    b.constructionEndsCycle ?? 'none',
    b.promoter ?? 'none',
    b.invitedVisits,
    input.villageScore,
    posters,
  ].join('|');
}
