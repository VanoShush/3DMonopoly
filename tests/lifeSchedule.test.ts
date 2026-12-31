import { describe, expect, it } from 'vitest';
import { CYCLE_SECONDS } from '../src/data/balance';
import { BOARD_LIST, emptyBoards } from '../src/data/boards';
import { RESIDENTS, residentsOfDistrict } from '../src/data/residents';
import type { BoardsState, BusinessState } from '../src/data/types';
import { clientsBreakdown, passByPlan } from '../src/systems/demand';
import {
  boardDistrict,
  buildBoardEvents,
  buildExtraEvents,
  buildPassEvents,
  compareLifeEvents,
  isOpenBusiness,
  scheduleSignature,
  scheduleWindow,
  type LifeEvent,
} from '../src/systems/lifeSchedule';
import { makeBusiness } from './fixtures';

function business(overrides: Partial<BusinessState> = {}): BusinessState {
  return makeBusiness('cafe', overrides);
}

function squarePoster(plotId: string): BoardsState {
  const boards = emptyBoards();
  boards.square.current = { plotId, type: 'cafe', name: 'Кофейня', bonus: 0.35 };
  return boards;
}

describe('окно планирования месяца', () => {
  it('в начале месяца — весь месяц, в середине — остаток (не меньше 30 с)', () => {
    expect(scheduleWindow(0)).toEqual({ start: 0, length: CYCLE_SECONDS, fullMonth: true });
    expect(scheduleWindow(0.5)).toEqual({ start: 0, length: CYCLE_SECONDS, fullMonth: true });
    expect(scheduleWindow(120)).toEqual({ start: 120, length: 360, fullMonth: false });
    expect(scheduleWindow(470)).toEqual({ start: 470, length: 30, fullMonth: false });
    expect(scheduleWindow(700).start).toBe(CYCLE_SECONDS);
  });

  it('isOpenBusiness: только открытый и не стройка', () => {
    expect(isOpenBusiness(business())).toBe(true);
    expect(isOpenBusiness(business({ open: false }))).toBe(false);
    expect(isOpenBusiness(business({ constructionEndsCycle: 3 }))).toBe(false);
    expect(isOpenBusiness(null)).toBe(false);
  });
});

describe('план проходов мимо бизнеса', () => {
  const input = {
    cycle: 7,
    plotId: 'p30',
    business: business(),
    villageScore: 0,
    cycleTime: 0,
  };

  it('полный месяц: все проходы, внутрь — только первые servedBase успешных', () => {
    const clients = clientsBreakdown(input);
    const plan = passByPlan(7, 'p30');
    const events = buildPassEvents(input);
    expect(events).toHaveLength(plan.length);
    expect(events.every((e) => e.kind === 'pass' && e.plotId === 'p30')).toBe(true);
    expect(events.map((e) => e.npcId)).toEqual(plan.map((p) => p.npcId));
    expect(events.every((e) => e.due >= 0 && e.due < CYCLE_SECONDS)).toBe(true);
    const entering = events.filter((e) => e.enter);
    expect(entering).toHaveLength(clients.servedBase);
    for (const event of entering) {
      expect(plan.find((p) => p.npcId === event.npcId)?.success).toBe(true);
    }
    expect(buildPassEvents(input)).toEqual(events);
  });

  it('бизнес появился в середине месяца — события равномерно на остаток', () => {
    const mid = { ...input, cycleTime: 240 };
    const events = buildPassEvents(mid);
    expect(events).toHaveLength(passByPlan(7, 'p30').length);
    expect(events.every((e) => e.due >= 240 && e.due < CYCLE_SECONDS)).toBe(true);
    const sorted = [...events].sort((a, b) => a.due - b.due);
    // Равномерная сетка: соседние due отличаются на ~(480-240)/N.
    const step = (CYCLE_SECONDS - 240) / events.length;
    for (let i = 1; i < sorted.length; i += 1) {
      expect(sorted[i].due - sorted[i - 1].due).toBeGreaterThan(step * 0.8);
      expect(sorted[i].due - sorted[i - 1].due).toBeLessThan(step * 1.2);
    }
  });

  it('досрочно отправленные события не дублируются при пересборке', () => {
    const clients = clientsBreakdown(input);
    const plan = passByPlan(7, 'p30');
    const alreadyDispatched = 4;
    const alreadyEntered = 1;
    const rest = buildPassEvents({
      ...input,
      cycleTime: 200,
      alreadyDispatched,
      alreadyEntered,
    });
    expect(rest).toHaveLength(plan.length - alreadyDispatched);
    expect(rest.map((e) => e.npcId)).toEqual(plan.slice(alreadyDispatched).map((p) => p.npcId));
    expect(rest.every((e) => e.due >= 200 && e.due < CYCLE_SECONDS)).toBe(true);
    expect(rest.filter((e) => e.enter)).toHaveLength(
      Math.max(0, clients.servedBase - alreadyEntered),
    );
  });

  it('закрытый бизнес и стройка не планируют проходы', () => {
    expect(buildPassEvents({ ...input, business: business({ open: false }) })).toEqual([]);
    expect(
      buildPassEvents({ ...input, business: business({ constructionEndsCycle: 2 }) }),
    ).toEqual([]);
  });
});

describe('план дополнительных визитов (реклама/цена/репутация)', () => {
  it('с активным плакатом житель сначала читает доску своего района', () => {
    const boards = squarePoster('p30');
    const input = {
      cycle: 7,
      plotId: 'p30',
      business: business({ level: 2 as const, invitedVisits: 8 }),
      boards,
      villageScore: 0,
      cycleTime: 0,
    };
    const clients = clientsBreakdown(input);
    expect(clients.servedExtra).toBeGreaterThan(0);
    const events = buildExtraEvents(input);
    expect(events).toHaveLength(clients.servedExtra);
    const squareIds = new Set(residentsOfDistrict('square').map((r) => r.id));
    for (const event of events) {
      expect(event).toMatchObject({
        kind: 'extra',
        plotId: 'p30',
        enter: true,
        readBoard: true,
        boardId: 'square',
      });
      expect(squareIds.has(event.npcId)).toBe(true);
      expect(event.due).toBeGreaterThanOrEqual(0);
      expect(event.due).toBeLessThan(CYCLE_SECONDS);
    }
  });

  it('без плакатов — обычный визит без чтения доски', () => {
    const input = {
      cycle: 7,
      plotId: 'p30',
      business: business({ invitedVisits: 5 }),
      boards: emptyBoards(),
      villageScore: 200,
      cycleTime: 0,
    };
    const clients = clientsBreakdown(input);
    expect(clients.servedExtra).toBeGreaterThan(0);
    const events = buildExtraEvents(input);
    expect(events).toHaveLength(clients.servedExtra);
    const allIds = new Set(RESIDENTS.map((r) => r.id));
    for (const event of events) {
      expect(event).toMatchObject({
        kind: 'extra',
        plotId: 'p30',
        enter: true,
        readBoard: false,
        boardId: null,
      });
      expect(allIds.has(event.npcId)).toBe(true);
    }
  });

  it('середина месяца распределяет дополнительные визиты на остаток', () => {
    const input = {
      cycle: 7,
      plotId: 'p30',
      business: business({ level: 2 as const, invitedVisits: 8 }),
      boards: squarePoster('p30'),
      villageScore: 0,
      cycleTime: 240,
    };
    const events = buildExtraEvents(input);
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => e.due >= 240 && e.due < CYCLE_SECONDS)).toBe(true);
  });

  it('закрытый бизнес не планирует дополнительные визиты', () => {
    const input = {
      cycle: 7,
      plotId: 'p30',
      business: business({ open: false, invitedVisits: 8 }),
      boards: squarePoster('p30'),
      villageScore: 200,
      cycleTime: 0,
    };
    expect(buildExtraEvents(input)).toEqual([]);
  });
});

describe('косметические чтения досок', () => {
  it('на каждую доску 1–2 события, читатели из района доски, детерминированно', () => {
    const events = buildBoardEvents({ cycle: 7, cycleTime: 0 });
    expect(buildBoardEvents({ cycle: 7, cycleTime: 0 })).toEqual(events);
    expect(BOARD_LIST.map((b) => boardDistrict(b.id))).toEqual(['square', 'west', 'river']);
    for (const board of BOARD_LIST) {
      const own = events.filter((e) => e.boardId === board.id);
      expect(own.length).toBeGreaterThanOrEqual(1);
      expect(own.length).toBeLessThanOrEqual(2);
      const ids = new Set(residentsOfDistrict(boardDistrict(board.id)).map((r) => r.id));
      for (const event of own) {
        expect(event).toMatchObject({
          kind: 'board',
          plotId: null,
          enter: false,
          readBoard: false,
          boardId: board.id,
        });
        expect(ids.has(event.npcId)).toBe(true);
        expect(event.due).toBeGreaterThanOrEqual(0);
        expect(event.due).toBeLessThan(CYCLE_SECONDS);
      }
    }
  });

  it('в середине месяца — только остаток, уже отправленные не повторяются', () => {
    const mid = buildBoardEvents({ cycle: 7, cycleTime: 300 });
    expect(mid.length).toBeGreaterThan(0);
    expect(mid.every((e) => e.due >= 300 && e.due < CYCLE_SECONDS)).toBe(true);
    const full = buildBoardEvents({ cycle: 7, cycleTime: 0 });
    const squareCount = full.filter((e) => e.boardId === 'square').length;
    const skipped = buildBoardEvents({
      cycle: 7,
      cycleTime: 0,
      alreadyDispatchedByBoard: { square: squareCount },
    });
    expect(skipped.filter((e) => e.boardId === 'square')).toEqual([]);
    expect(skipped.filter((e) => e.boardId !== 'square')).toHaveLength(
      full.filter((e) => e.boardId !== 'square').length,
    );
  });
});

describe('сигнатура и сортировка событий', () => {
  it('сигнатура меняется при смене влияющих полей и плакатов', () => {
    const base = {
      cycle: 7,
      plotId: 'p30',
      business: business(),
      boards: emptyBoards(),
      villageScore: 0,
    };
    const sig = scheduleSignature(base);
    expect(scheduleSignature({ ...base, business: business() })).toBe(sig);
    expect(scheduleSignature({ ...base, business: business({ promoter: 'salary' }) })).not.toBe(sig);
    expect(scheduleSignature({ ...base, business: business({ level: 2 }) })).not.toBe(sig);
    expect(scheduleSignature({ ...base, business: business({ invitedVisits: 3 }) })).not.toBe(sig);
    expect(scheduleSignature({ ...base, business: business({ open: false }) })).not.toBe(sig);
    expect(scheduleSignature({ ...base, villageScore: 100 })).not.toBe(sig);
    expect(scheduleSignature({ ...base, boards: squarePoster('p30') })).not.toBe(sig);
    // Плакат другого участка на план этого участка не влияет.
    expect(scheduleSignature({ ...base, boards: squarePoster('p3') })).toBe(sig);
  });

  it('compareLifeEvents сортирует по времени, затем детерминированно по id', () => {
    const make = (npcId: string, due: number, kind: LifeEvent['kind'] = 'pass'): LifeEvent => ({
      npcId,
      due,
      kind,
      plotId: 'p30',
      enter: false,
      boardId: null,
      readBoard: false,
      attempts: 0,
    });
    const events = [make('res-2', 50), make('res-1', 10, 'board'), make('res-0', 50), make('res-1', 50)];
    const sorted = [...events].sort(compareLifeEvents);
    expect(sorted.map((e) => `${e.npcId}@${e.due}`)).toEqual([
      'res-1@10',
      'res-0@50',
      'res-1@50',
      'res-2@50',
    ]);
  });
});
