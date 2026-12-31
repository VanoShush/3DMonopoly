import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CYCLE_SECONDS, MAX_VISIBLE_PROMOTERS } from '../src/data/balance';
import { emptyBoards } from '../src/data/boards';
import { RESIDENTS } from '../src/data/residents';
import type { BusinessState, PlotState } from '../src/data/types';
import { promoterTargets } from '../src/systems/demand';
import {
  planPromoterTargets,
  selectVisiblePromoterPlots,
} from '../src/systems/promotionWorld';
import { Promoters } from '../src/game/scene/promoters';
import { VillageLife } from '../src/game/scene/villageLife';
import type { GameStore } from '../src/store/gameStore';
import { makeBusiness, makeFreePlot, makeOwnedPlot, makeTestPlayer } from './fixtures';

interface FakeContext {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  clearRect: () => void;
  beginPath: () => void;
  moveTo: () => void;
  arcTo: () => void;
  arc: () => void;
  closePath: () => void;
  fill: () => void;
  stroke: () => void;
  fillText: () => void;
  measureText: () => { width: number };
}

function makeFakeContext(): FakeContext {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    clearRect: () => {},
    beginPath: () => {},
    moveTo: () => {},
    arcTo: () => {},
    arc: () => {},
    closePath: () => {},
    fill: () => {},
    stroke: () => {},
    fillText: () => {},
    measureText: () => ({ width: 0 }),
  };
}

interface FakeDocument {
  createElement: () => {
    width: number;
    height: number;
    getContext: () => FakeContext;
  };
}

const globalWithDocument = globalThis as { document?: unknown };
const originalDocument = globalWithDocument.document;

beforeAll(() => {
  const fake: FakeDocument = {
    createElement: () => ({ width: 0, height: 0, getContext: () => makeFakeContext() }),
  };
  if (originalDocument === undefined) globalWithDocument.document = fake;
});

afterAll(() => {
  if (originalDocument === undefined) delete globalWithDocument.document;
  else globalWithDocument.document = originalDocument;
});

function business(overrides: Partial<BusinessState> = {}): BusinessState {
  return makeBusiness('cafe', overrides);
}

function makeState(plots: Record<string, PlotState>, overrides: Partial<GameStore> = {}): GameStore {
  return {
    cycle: 7,
    cycleTime: 0,
    plots,
    boards: emptyBoards(),
    villageScore: 0,
    player: makeTestPlayer({ x: 0, z: -55 }),
    inviteTrip: null,
    ...overrides,
  } as unknown as GameStore;
}

interface PitchCall {
  npcId: string;
  plotId: string;
  willGo: boolean;
  at: number;
}

/** Все 27 жителей стоят в одной точке — детерминированная заглушка VillageLife. */
function residentsAtSpot(x = 0, z = -55): Array<{ id: string; x: number; z: number }> {
  return RESIDENTS.map((resident) => ({ id: resident.id, x, z }));
}

function makeStubLife(
  positions: () => Array<{ id: string; x: number; z: number }>,
  accept: boolean | ((npcId: string, plotId: string, willGo: boolean) => boolean),
  state: GameStore,
): { life: VillageLife; calls: PitchCall[] } {
  const calls: PitchCall[] = [];
  const life = {
    getResidentPositions: positions,
    pitchResident: (npcId: string, plotId: string, willGo: boolean): boolean => {
      const ok = typeof accept === 'function' ? accept(npcId, plotId, willGo) : accept;
      calls.push({ npcId, plotId, willGo, at: state.cycleTime });
      return ok;
    },
  } as unknown as VillageLife;
  return { life, calls };
}

describe('выбор видимых промоутеров (чистый помощник)', () => {
  it('отбирает только своих, открытых, не строящихся и с промоутером, по порядку PLOT_DEFS', () => {
    const plots: Record<string, PlotState> = {
      p10: makeOwnedPlot('p10', business({ promoter: 'salary' })),
      p33: makeOwnedPlot('p33', business({ promoter: null })),
      p9: makeOwnedPlot('p9', business({ promoter: 'salary' })),
      p0: makeOwnedPlot('p0', business({ promoter: 'share' })),
      p31: makeOwnedPlot('p31', business({ promoter: 'salary', constructionEndsCycle: 8 })),
      p30: makeOwnedPlot('p30', business({ promoter: 'salary', open: false })),
      p4: makeOwnedPlot('p4', business({ promoter: 'salary' })),
      p8: makeOwnedPlot('p8', business({ promoter: 'salary' })),
      p5: makeOwnedPlot('p5', business({ promoter: 'share' })),
      p3: makeOwnedPlot('p3', business({ promoter: 'salary' })),
      p32: { ...makeOwnedPlot('p32', business({ promoter: 'salary' })), ownerId: 'other' },
      p34: makeOwnedPlot('p34', null),
      p35: makeOwnedPlot('p35', business({ promoter: null })),
      p36: makeFreePlot('p36'),
    };
    // Валидны p0, p3, p4, p5, p8, p9, p10 — 7 бизнесов; видимы первые 6 по PLOT_DEFS.
    const result = selectVisiblePromoterPlots(plots, 'player');
    expect(result).toEqual({
      visible: ['p0', 'p3', 'p4', 'p5', 'p8', 'p9'],
      total: 7,
    });
    expect(result.visible).toHaveLength(MAX_VISIBLE_PROMOTERS);

    // Другой игрок видит только свой участок.
    expect(selectVisiblePromoterPlots(plots, 'other')).toEqual({ visible: ['p32'], total: 1 });

    // Лимит моделей не влияет на общее число бизнесов с промоутером.
    expect(selectVisiblePromoterPlots(plots, 'player', 2)).toEqual({
      visible: ['p0', 'p3'],
      total: 7,
    });

    expect(selectVisiblePromoterPlots({}, 'player')).toEqual({ visible: [], total: 0 });
    expect(selectVisiblePromoterPlots(null, 'player')).toEqual({ visible: [], total: 0 });
  });

  it('при смене слота (более ранний бизнес появился/исчез) порядок детерминирован', () => {
    const late: Record<string, PlotState> = {
      p20: makeOwnedPlot('p20', business({ promoter: 'salary' })),
      p21: makeOwnedPlot('p21', business({ promoter: 'share' })),
    };
    expect(selectVisiblePromoterPlots(late, 'player', 1)).toEqual({
      visible: ['p20'],
      total: 2,
    });
    const early: Record<string, PlotState> = {
      ...late,
      p1: makeOwnedPlot('p1', business({ promoter: 'salary' })),
    };
    expect(selectVisiblePromoterPlots(early, 'player', 1)).toEqual({
      visible: ['p1'],
      total: 3,
    });
  });
});

describe('план целей промоутера (чистый помощник)', () => {
  const base = {
    cycle: 7,
    cycleTime: 0,
    plotId: 'p30',
    business: business({ promoter: 'salary' as const }),
    boards: emptyBoards(),
    villageScore: 0,
  };

  it('полный месяц: цели совпадают с promoterTargets, время равномерно и детерминировано', () => {
    const expected = promoterTargets({
      cycle: base.cycle,
      plotId: base.plotId,
      business: base.business,
      boards: base.boards,
      villageScore: base.villageScore,
    });
    const plan = planPromoterTargets(base);
    expect(expected.length).toBe(6);
    expect(plan).toHaveLength(expected.length);
    expect(plan.map((p) => p.index)).toEqual(expected.map((_, i) => i));
    expect(plan.map((p) => p.npcId)).toEqual(expected.map((t) => t.npcId));
    expect(plan.map((p) => p.willGo)).toEqual(expected.map((t) => t.willGo));
    expect(plan.some((p) => p.willGo)).toBe(true);

    for (let i = 0; i < plan.length; i += 1) {
      expect(plan[i].due).toBeGreaterThanOrEqual(0);
      expect(plan[i].due).toBeLessThan(CYCLE_SECONDS);
      if (i > 0) expect(plan[i].due).toBeGreaterThan(plan[i - 1].due);
    }
    // Равномерная сетка: соседние слоты отличаются примерно на месяц / 6.
    const step = CYCLE_SECONDS / plan.length;
    for (let i = 1; i < plan.length; i += 1) {
      expect(plan[i].due - plan[i - 1].due).toBeGreaterThan(step * 0.7);
      expect(plan[i].due - plan[i - 1].due).toBeLessThan(step * 1.3);
    }
    expect(planPromoterTargets(base)).toEqual(plan);
    expect(planPromoterTargets({ ...base, cycle: 8 }).map((p) => p.npcId)).not.toEqual(
      plan.map((p) => p.npcId),
    );
  });

  it('найм в середине месяца: оставшиеся цели распределяются по остатку', () => {
    const expected = promoterTargets({
      cycle: base.cycle,
      plotId: base.plotId,
      business: base.business,
      boards: base.boards,
      villageScore: base.villageScore,
    });
    const plan = planPromoterTargets({ ...base, cycleTime: 240, fromIndex: 2 });
    expect(plan.map((p) => p.index)).toEqual([2, 3, 4, 5]);
    expect(plan.map((p) => p.npcId)).toEqual(expected.slice(2).map((t) => t.npcId));
    expect(plan.map((p) => p.willGo)).toEqual(expected.slice(2).map((t) => t.willGo));
    for (let i = 0; i < plan.length; i += 1) {
      expect(plan[i].due).toBeGreaterThanOrEqual(240);
      expect(plan[i].due).toBeLessThan(CYCLE_SECONDS);
      if (i > 0) expect(plan[i].due).toBeGreaterThan(plan[i - 1].due);
    }
    // Четыре цели на 240 с остатка: последняя заметно позже первой.
    expect(plan[3].due - plan[0].due).toBeGreaterThan(100);

    const late = planPromoterTargets({ ...base, cycleTime: 470 });
    expect(late).toHaveLength(6);
    for (const entry of late) {
      expect(entry.due).toBeGreaterThanOrEqual(470);
      expect(entry.due).toBeLessThan(CYCLE_SECONDS);
    }
  });

  it('без промоутера, у закрытого/строящегося бизнеса и после последней цели — пусто', () => {
    expect(planPromoterTargets({ ...base, business: business({ promoter: null }) })).toEqual([]);
    expect(planPromoterTargets({ ...base, business: business({ promoter: 'salary', open: false }) })).toEqual([]);
    expect(
      planPromoterTargets({
        ...base,
        business: business({ promoter: 'salary', constructionEndsCycle: 8 }),
      }),
    ).toEqual([]);
    expect(planPromoterTargets({ ...base, fromIndex: 6 })).toEqual([]);
    expect(planPromoterTargets({ ...base, fromIndex: 99 })).toEqual([]);
  });
});

describe('Promoters: видимость, лимит и синхронизация', () => {
  it('создаёт модели для видимых бизнесов, скрывает при увольнении/закрытии и соблюдает лимит 6', () => {
    const state = makeState({
      p30: makeOwnedPlot('p30', business({ promoter: 'salary' })),
      p31: makeOwnedPlot('p31', makeBusiness('shop', { promoter: 'share' })),
    });
    const life = new VillageLife();
    const promoters = new Promoters();
    life.update(0.016, true, state);
    promoters.update(0.016, true, state, life);
    expect(promoters.getStats()).toEqual({ visible: 2, total: 2, pitching: 0, walking: 0 });
    // На каждого промоутера: группа модели + спрайт таблички.
    expect(promoters.group.children).toHaveLength(4);

    // Уволили промоутера у p30.
    state.plots = {
      ...state.plots,
      p30: makeOwnedPlot('p30', business({ promoter: null })),
    };
    promoters.update(0.016, true, state, life);
    expect(promoters.getStats()).toEqual({ visible: 1, total: 1, pitching: 0, walking: 0 });
    expect(promoters.group.children).toHaveLength(2);

    // Закрыли p31.
    state.plots = {
      ...state.plots,
      p31: makeOwnedPlot('p31', makeBusiness('shop', { promoter: 'share', open: false })),
    };
    promoters.update(0.016, true, state, life);
    expect(promoters.getStats()).toEqual({ visible: 0, total: 0, pitching: 0, walking: 0 });
    expect(promoters.group.children).toHaveLength(0);

    // Продали участок другому владельцу.
    state.plots = {
      p30: makeOwnedPlot('p30', business({ promoter: 'salary' })),
      p31: {
        ...makeOwnedPlot('31', makeBusiness('shop', { promoter: 'share' })),
        id: 'p31',
        ownerId: 'other',
      },
    };
    promoters.update(0.016, true, state, life);
    expect(promoters.getStats()).toEqual({ visible: 1, total: 1, pitching: 0, walking: 0 });

    life.dispose();
    promoters.dispose();
    expect(promoters.group.children).toHaveLength(0);
  });

  it('больше 6 бизнесов: видны первые 6 по PLOT_DEFS, total считает всех', () => {
    const ids = ['p10', 'p9', 'p0', 'p8', 'p3', 'p5', 'p4'];
    const plots: Record<string, PlotState> = {};
    for (const id of ids) plots[id] = makeOwnedPlot(id, business({ promoter: 'salary' }));
    const state = makeState(plots);
    const life = new VillageLife();
    const promoters = new Promoters();
    life.update(0.016, true, state);
    promoters.update(0.016, true, state, life);
    expect(promoters.getStats()).toEqual({ visible: 6, total: 7, pitching: 0, walking: 0 });
    const names = promoters.group.children.filter((c) => c.name.startsWith('promoter-p')).map((c) => c.name);
    expect(names).toEqual(['promoter-p0', 'promoter-p3', 'promoter-p4', 'promoter-p5', 'promoter-p8', 'promoter-p9']);

    // Убрали самый ранний — слот занимает седьмой бизнес (p10).
    delete plots.p0;
    state.plots = { ...plots };
    promoters.update(0.016, true, state, life);
    expect(promoters.getStats()).toEqual({ visible: 6, total: 6, pitching: 0, walking: 0 });
    const nextNames = promoters.group.children.filter((c) => c.name.startsWith('promoter-p')).map((c) => c.name);
    expect(nextNames).toEqual(['promoter-p3', 'promoter-p4', 'promoter-p5', 'promoter-p8', 'promoter-p9', 'promoter-p10']);

    life.dispose();
    promoters.dispose();
  });
});

describe('Promoters: поведение, попытки и сброс месяца', () => {
  it('stub-житель всегда свободен и согласен: промоутер обходит все 6 целей за месяц', () => {
    const state = makeState({
      p30: makeOwnedPlot('p30', business({ promoter: 'salary' })),
    });
    const { life, calls } = makeStubLife(() => residentsAtSpot(), true, state);
    const promoters = new Promoters();
    const plan = planPromoterTargets({
      cycle: 7,
      cycleTime: 0,
      plotId: 'p30',
      business: state.plots.p30.business!,
      boards: state.boards,
      villageScore: 0,
    });

    const dt = 0.2;
    let sawWalking = false;
    for (let i = 0; i < 2500; i += 1) {
      state.cycleTime += dt;
      promoters.update(dt, true, state, life);
      const stats = promoters.getStats();
      if (stats.walking > 0) sawWalking = true;
      expect(stats.visible).toBe(1);
      expect(stats.pitching).toBeLessThanOrEqual(1);
    }
    expect(sawWalking).toBe(true);
    expect(calls.map((c) => c.npcId)).toEqual(plan.map((p) => p.npcId));
    expect(calls.map((c) => c.willGo)).toEqual(plan.map((p) => p.willGo));
    expect(calls.every((c) => c.plotId === 'p30')).toBe(true);
    // Каждая цель агитируется не раньше назначенного времени (с точностью до шага dt).
    for (let i = 0; i < calls.length; i += 1) {
      expect(calls[i].at).toBeGreaterThanOrEqual(plan[i].due - 0.001);
    }
    // После всех целей промоутер отдыхает, новых вызовов нет.
    expect(promoters.getStats()).toEqual({ visible: 1, total: 1, pitching: 0, walking: 0 });
    promoters.dispose();
  });

  it('занятый житель: 3 попытки с паузой ~5 с, затем цель пропускается', () => {
    const state = makeState({
      p30: makeOwnedPlot('p30', business({ promoter: 'salary' })),
    });
    const { life, calls } = makeStubLife(() => residentsAtSpot(), false, state);
    const promoters = new Promoters();
    const plan = planPromoterTargets({
      cycle: 7,
      cycleTime: 0,
      plotId: 'p30',
      business: state.plots.p30.business!,
      boards: state.boards,
      villageScore: 0,
    });

    // Первый кадр в начале месяца создаёт расписание, затем прыгаем к первой цели.
    promoters.update(0.016, true, state, life);
    state.cycleTime = plan[0].due;

    const dt = 0.1;
    let sawPitch = false;
    for (let i = 0; i < 1600 && calls.length < 3; i += 1) {
      state.cycleTime += dt;
      promoters.update(dt, true, state, life);
      if (promoters.getStats().pitching > 0) sawPitch = true;
    }
    expect(sawPitch).toBe(true);
    expect(calls).toHaveLength(3);
    expect(calls.every((c) => c.npcId === plan[0].npcId && c.willGo === plan[0].willGo)).toBe(true);
    // Между попытками: ~5 с паузы + 2 с агитации.
    expect(calls[1].at - calls[0].at).toBeGreaterThanOrEqual(6.8);
    expect(calls[1].at - calls[0].at).toBeLessThanOrEqual(8.5);
    expect(calls[2].at - calls[1].at).toBeGreaterThanOrEqual(6.8);
    expect(calls[2].at - calls[1].at).toBeLessThanOrEqual(8.5);

    // После третьей неудачи цель пропущена: следующая — вторая цель плана.
    state.cycleTime = plan[1].due;
    for (let i = 0; i < 600 && calls.length < 4; i += 1) {
      state.cycleTime += dt;
      promoters.update(dt, true, state, life);
    }
    expect(calls).toHaveLength(4);
    expect(calls[3].npcId).toBe(plan[1].npcId);
    promoters.dispose();
  });

  it('житель внутри/отсутствует в момент цели: ждёт 4–6 с до 3 попыток и пропускает без агитации', () => {
    const state = makeState({
      p30: makeOwnedPlot('p30', business({ promoter: 'salary' })),
    });
    const visible: Array<{ id: string; x: number; z: number }> = [];
    const { life, calls } = makeStubLife(() => visible, true, state);
    const promoters = new Promoters();
    const plan = planPromoterTargets({
      cycle: 7,
      cycleTime: 0,
      plotId: 'p30',
      business: state.plots.p30.business!,
      boards: state.boards,
      villageScore: 0,
    });

    promoters.update(0.016, true, state, life);
    state.cycleTime = plan[0].due;
    const dt = 0.1;
    for (let i = 0; i < 250; i += 1) {
      state.cycleTime += dt;
      promoters.update(dt, true, state, life);
    }
    expect(calls).toHaveLength(0);
    expect(promoters.getStats()).toEqual({ visible: 1, total: 1, pitching: 0, walking: 0 });

    // Житель появился — на следующей цели промоутер успешно агитирует.
    visible.push(...residentsAtSpot());
    state.cycleTime = plan[1].due;
    for (let i = 0; i < 600 && calls.length === 0; i += 1) {
      state.cycleTime += dt;
      promoters.update(dt, true, state, life);
    }
    expect(calls).toHaveLength(1);
    expect(calls[0].npcId).toBe(plan[1].npcId);
    promoters.dispose();
  });

  it('active=false замораживает промоутеров, смена cycle сбрасывает расписание и позицию', () => {
    const state = makeState({
      p30: makeOwnedPlot('p30', business({ promoter: 'salary' })),
    });
    const { life, calls } = makeStubLife(() => residentsAtSpot(), true, state);
    const promoters = new Promoters();
    const plan7 = planPromoterTargets({
      cycle: 7,
      cycleTime: 0,
      plotId: 'p30',
      business: state.plots.p30.business!,
      boards: state.boards,
      villageScore: 0,
    });
    const plan8 = planPromoterTargets({
      cycle: 8,
      cycleTime: 0,
      plotId: 'p30',
      business: state.plots.p30.business!,
      boards: state.boards,
      villageScore: 0,
    });

    // Первый кадр в начале месяца создаёт расписание.
    promoters.update(0.016, true, state, life);
    expect(promoters.getStats()).toEqual({ visible: 1, total: 1, pitching: 0, walking: 0 });

    // Пауза: время цели наступило, но active=false — движение не стартует.
    state.cycleTime = plan7[0].due;
    for (let i = 0; i < 20; i += 1) {
      state.cycleTime += 0.1;
      promoters.update(0.1, false, state, life);
    }
    expect(promoters.getStats()).toEqual({ visible: 1, total: 1, pitching: 0, walking: 0 });
    // Снимаем паузу — промоутер сразу выходит к цели.
    promoters.update(0.1, true, state, life);
    expect(promoters.getStats().walking).toBe(1);

    // Дожидаемся первой агитации (маршрут по графу дорог может быть длинным).
    const dt = 0.1;
    for (let i = 0; i < 900 && calls.length === 0; i += 1) {
      state.cycleTime += dt;
      promoters.update(dt, true, state, life);
    }
    expect(calls).toHaveLength(1);
    expect(calls[0].npcId).toBe(plan7[0].npcId);

    // Новый месяц: расписание, прогресс и позиция сбрасываются.
    state.cycle = 8;
    state.cycleTime = 0;
    promoters.update(0.016, true, state, life);
    expect(promoters.getStats()).toEqual({ visible: 1, total: 1, pitching: 0, walking: 0 });
    // До первой цели нового месяца вызовов нет.
    for (let i = 0; i < 200; i += 1) {
      state.cycleTime += dt;
      promoters.update(dt, true, state, life);
    }
    expect(calls).toHaveLength(1);

    // Дожидаемся первой цели нового цикла — она из плана cycle 8.
    for (let i = 0; i < 1600 && calls.length < 2; i += 1) {
      state.cycleTime += dt;
      promoters.update(dt, true, state, life);
    }
    expect(calls).toHaveLength(2);
    expect(calls[1].npcId).toBe(plan8[0].npcId);
    expect(calls[1].at).toBeGreaterThanOrEqual(plan8[0].due - 0.001);
    promoters.dispose();
  });

  it('с реальным VillageLife: промоутер подходит к жителю, агитирует и запускает раздумье/поход', () => {
    const state = makeState({
      p30: makeOwnedPlot('p30', business({ promoter: 'salary' })),
    });
    const life = new VillageLife();
    const promoters = new Promoters();
    life.update(0.016, true, state);
    promoters.update(0.016, true, state, life);
    expect(promoters.getStats().visible).toBe(1);
    expect(promoters.getStats().total).toBe(1);

    const dt = 0.2;
    let sawWalking = false;
    let sawPitching = false;
    let sawThinking = false;
    let closeToTarget = false;
    const plan = planPromoterTargets({
      cycle: 7,
      cycleTime: 0,
      plotId: 'p30',
      business: state.plots.p30.business!,
      boards: state.boards,
      villageScore: 0,
    });
    const root = promoters.group.children.find((c) => c.name === 'promoter-p30');
    expect(root).toBeDefined();
    const startX = root!.position.x;
    const startZ = root!.position.z;
    let moved = false;
    for (let i = 0; i < 2400; i += 1) {
      state.cycleTime += dt;
      life.update(dt, true, state);
      promoters.update(dt, true, state, life);
      const ps = promoters.getStats();
      if (ps.walking > 0) sawWalking = true;
      if (ps.pitching > 0) {
        sawPitching = true;
        const resident = life.getResidentPositions().find((r) => r.id === plan[0].npcId);
        if (resident) {
          const distance = Math.hypot(resident.x - root!.position.x, resident.z - root!.position.z);
          if (distance <= 2.6) closeToTarget = true;
        }
      }
      if (Math.hypot(root!.position.x - startX, root!.position.z - startZ) > 5) moved = true;
      // «Раздумье» жителя (thinking) запускается только после успешной агитации.
      if (life.getStats().thinking > 0) {
        sawThinking = true;
        break;
      }
    }
    expect(sawWalking).toBe(true);
    expect(moved).toBe(true);
    expect(sawPitching).toBe(true);
    expect(closeToTarget).toBe(true);
    expect(sawThinking).toBe(true);

    life.dispose();
    promoters.dispose();
  });
});
