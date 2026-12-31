import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { emptyBoards } from '../src/data/boards';
import { RESIDENTS } from '../src/data/residents';
import type { BusinessState, PlotState } from '../src/data/types';
import { buildBoardEvents, buildPassEvents } from '../src/systems/lifeSchedule';
import type { GameStore } from '../src/store/gameStore';
import { VillageLife } from '../src/game/scene/villageLife';
import { makeBusiness, makeOwnedPlot, makeTestPlayer } from './fixtures';

interface FakeDocument {
  createElement: () => {
    width: number;
    height: number;
    getContext: () => null;
  };
}

const globalWithDocument = globalThis as { document?: unknown };
const originalDocument = globalWithDocument.document;

beforeAll(() => {
  const fake: FakeDocument = {
    createElement: () => ({ width: 0, height: 0, getContext: () => null }),
  };
  if (originalDocument === undefined) globalWithDocument.document = fake;
});

afterAll(() => {
  if (originalDocument === undefined) delete globalWithDocument.document;
  else globalWithDocument.document = originalDocument;
});

function makeState(overrides: Partial<GameStore> = {}): GameStore {
  const plots: Record<string, PlotState> = {
    p30: makeOwnedPlot('p30', makeBusiness('cafe')),
  };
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

function step(
  life: VillageLife,
  state: GameStore,
  seconds: number,
  dt = 0.2,
  onStep?: () => void,
): void {
  const count = Math.round(seconds / dt);
  for (let i = 0; i < count; i += 1) {
    state.cycleTime += dt;
    life.update(dt, true, state);
    onStep?.();
  }
}

function positionMap(life: VillageLife): Map<string, { x: number; z: number }> {
  return new Map(life.getResidentPositions().map((p) => [p.id, { x: p.x, z: p.z }]));
}

describe('VillageLife: жители, прогулки и состояние', () => {
  it('27 жителей, распределение 11/8/8, все стартуют у дома и расходятся', () => {
    const life = new VillageLife();
    const state = makeState({ plots: {} });
    life.update(0.016, true, state);

    const stats = life.getStats();
    expect(stats.residents).toBe(27);
    expect(stats.byDistrict).toEqual({ square: 11, west: 8, river: 8 });

    const positions = life.getResidentPositions();
    expect(positions).toHaveLength(27);
    expect(positions.map((p) => p.id)).toEqual(RESIDENTS.map((r) => r.id));
    const start = positionMap(life);
    for (const def of RESIDENTS) {
      const pos = start.get(def.id)!;
      expect(Math.hypot(pos.x - def.home.x, pos.z - def.home.z), def.id).toBeLessThan(0.2);
    }

    step(life, state, 3, 0.1);
    const after = positionMap(life);
    let moved = 0;
    for (const def of RESIDENTS) {
      const a = start.get(def.id)!;
      const b = after.get(def.id)!;
      if (Math.hypot(b.x - a.x, b.z - a.z) > 0.5) moved += 1;
    }
    expect(moved).toBeGreaterThan(20);
    expect(life.getContactAnchors()).toHaveLength(27);
    life.dispose();
  });

  it('косметическое чтение доски: житель подходит, читает и возвращается', () => {
    const life = new VillageLife();
    const state = makeState({ plots: {} });
    life.update(0.016, true, state);
    const boardEvent = buildBoardEvents({ cycle: 7, cycleTime: 0 }).sort(
      (a, b) => a.due - b.due,
    )[0];
    state.cycleTime = boardEvent.due - 0.2;
    life.update(0.2, true, state);
    let maxReading = 0;
    let maxTrips = 0;
    let sawBoardReader = false;
    step(life, state, 70, 0.2, () => {
      const s = life.getStats();
      maxReading = Math.max(maxReading, s.readingBoard);
      maxTrips = Math.max(maxTrips, s.trips);
      if (s.readingBoard > 0) {
        sawBoardReader = true;
        const reader = life.getResidentPositions().find((p) => p.id === boardEvent.npcId);
        expect(reader).toBeDefined();
      }
      expect(life.getResidentPositions()).toHaveLength(27);
    });
    expect(maxReading).toBeGreaterThan(0);
    expect(maxTrips).toBeGreaterThan(0);
    expect(sawBoardReader).toBe(true);
    expect(life.getStats().trips).toBe(0);
    life.dispose();
  });

  it('проход мимо бизнеса: в план попадают успешные, житель заходит внутрь и скрывается', () => {
    const business = makeBusiness('cafe');
    const life = new VillageLife();
    const state = makeState({ plots: { p30: makeOwnedPlot('p30', business) } });
    life.update(0.016, true, state);

    const events = buildPassEvents({
      cycle: 7,
      plotId: 'p30',
      business,
      villageScore: 0,
      cycleTime: 0,
    });
    expect(events.length).toBeGreaterThan(0);
    const entering = events.find((e) => e.enter);
    expect(entering).toBeDefined();
    if (!entering) return;

    state.cycleTime = entering.due - 0.3;
    life.update(0.1, true, state);
    step(life, state, 0.4, 0.1);
    expect(life.getStats().trips).toBeGreaterThanOrEqual(1);

    let maxInside = 0;
    let maxTrips = 0;
    let exclusionHeld = true;
    const until = entering.due + 150;
    const dt = 0.2;
    while (state.cycleTime < until) {
      state.cycleTime += dt;
      life.update(dt, true, state);
      const s = life.getStats();
      maxInside = Math.max(maxInside, s.inside);
      maxTrips = Math.max(maxTrips, s.trips);
      if (life.getResidentPositions().length !== 27 - s.inside) exclusionHeld = false;
      if (maxInside > 0 && s.trips > 0) {
        expect(s.walking + s.readingBoard + s.thinking + s.inside).toBeLessThanOrEqual(27);
      }
    }
    expect(maxTrips).toBeGreaterThan(0);
    expect(maxInside).toBeGreaterThan(0);
    expect(exclusionHeld).toBe(true);
    life.dispose();
  });
});

describe('VillageLife: раздумье, агитация и приглашения', () => {
  it('pitchResident: занятый житель получает отказ, отказ ведёт к пожиманию плечами', () => {
    const life = new VillageLife();
    const state = makeState();
    life.update(0.016, true, state);

    expect(life.pitchResident('unknown', 'p30', true)).toBe(false);
    expect(life.pitchResident('res-0', 'p30', true)).toBe(true);
    expect(life.getStats().thinking).toBeGreaterThanOrEqual(1);
    // Пока житель думает, повторная агитация невозможна.
    expect(life.pitchResident('res-0', 'p30', true)).toBe(false);

    // Отказ: другой свободный житель думает, пожимает плечами и снова свободен.
    expect(life.pitchResident('res-5', 'p30', false)).toBe(true);
    step(life, state, 2.8, 0.1);
    // res-5 отказался и снова свободен (res-0 в это время уже идёт в бизнес).
    expect(life.pitchResident('res-5', 'p30', false)).toBe(true);

    // Закрытый бизнес: согласие невозможно.
    const closed = makeState({
      plots: { p30: makeOwnedPlot('p30', makeBusiness('cafe', { open: false })) as PlotState },
    });
    const closedLife = new VillageLife();
    closedLife.update(0.016, true, closed);
    expect(closedLife.pitchResident('res-0', 'p30', true)).toBe(false);

    // Открытый бизнес чужого владельца: согласие тоже невозможно.
    const foreign = makeState({
      plots: {
        p30: { ...makeOwnedPlot('p30', makeBusiness('cafe')), ownerId: 'other' },
      },
    });
    const foreignLife = new VillageLife();
    foreignLife.update(0.016, true, foreign);
    expect(foreignLife.pitchResident('res-0', 'p30', true)).toBe(false);

    life.dispose();
    closedLife.dispose();
    foreignLife.dispose();
  });

  it('pitchResident(willGo=true): думает «?», затем идёт в бизнес и заходит внутрь', () => {
    const life = new VillageLife();
    const state = makeState();
    life.update(0.016, true, state);
    expect(life.pitchResident('res-0', 'p30', true)).toBe(true);
    let sawThink = false;
    step(life, state, 2.2, 0.1, () => {
      if (life.getStats().thinking > 0) sawThink = true;
    });
    expect(sawThink).toBe(true);
    expect(life.getStats().trips).toBe(1);

    let maxInside = 0;
    const dt = 0.2;
    for (let i = 0; i < 900 && maxInside === 0; i += 1) {
      state.cycleTime += dt;
      life.update(dt, true, state);
      maxInside = Math.max(maxInside, life.getStats().inside);
    }
    expect(maxInside).toBeGreaterThan(0);
    life.dispose();
  });

  it('inviteTrip: фоновый житель по приглашению думает, идёт и заходит; именной игнорируется', () => {
    const life = new VillageLife();
    const state = makeState();
    life.update(0.016, true, state);

    // Именной NPC не фоновый житель — поход не запускается.
    state.inviteTrip = { id: 1, npcId: 'klava', plotId: 'p30' };
    life.update(0.1, true, state);
    expect(life.getStats().thinking).toBe(0);
    expect(life.getStats().trips).toBe(0);

    state.inviteTrip = { id: 2, npcId: 'res-12', plotId: 'p30' };
    life.update(0.1, true, state);
    expect(life.getStats().thinking).toBeGreaterThanOrEqual(1);

    let maxInside = 0;
    const dt = 0.2;
    for (let i = 0; i < 1200 && maxInside === 0; i += 1) {
      state.cycleTime += dt;
      life.update(dt, true, state);
      maxInside = Math.max(maxInside, life.getStats().inside);
    }
    expect(maxInside).toBeGreaterThan(0);
    life.dispose();
  });

  it('занятый житель ставит приглашение в очередь и выполняет после текущего похода', () => {
    const life = new VillageLife();
    const state = makeState();
    life.update(0.016, true, state);
    expect(life.pitchResident('res-0', 'p30', true)).toBe(true);
    // Житель уже думает/в походе — приглашение встаёт в очередь.
    state.inviteTrip = { id: 1, npcId: 'res-0', plotId: 'p30' };
    life.update(0.1, true, state);

    let thinkCount = 0;
    let previousThinking = 0;
    const dt = 0.2;
    for (let i = 0; i < 1500; i += 1) {
      state.cycleTime += dt;
      life.update(dt, true, state);
      const s = life.getStats();
      if (s.thinking > previousThinking) thinkCount += 1;
      previousThinking = s.thinking;
      // Дождались возвращения после второго похода — выходим.
      if (thinkCount >= 2 && s.trips === 0 && s.thinking === 0) break;
    }
    // Первое раздумье промоутера + второе по приглашению (после возвращения).
    expect(thinkCount).toBeGreaterThanOrEqual(2);
    life.dispose();
  });
});

describe('VillageLife: смена месяца и пауза', () => {
  it('при смене cycle походы сбрасываются, жители возвращаются домой видимыми', () => {
    const life = new VillageLife();
    const state = makeState();
    life.update(0.016, true, state);
    expect(life.pitchResident('res-0', 'p30', true)).toBe(true);
    let sawInside = false;
    const dt = 0.2;
    for (let i = 0; i < 900 && !sawInside; i += 1) {
      state.cycleTime += dt;
      life.update(dt, true, state);
      sawInside = life.getStats().inside > 0;
    }
    expect(sawInside).toBe(true);
    expect(life.getResidentPositions().length).toBeLessThan(27);

    state.cycle = 8;
    state.cycleTime = 0;
    state.inviteTrip = null;
    life.update(0.016, true, state);
    const stats = life.getStats();
    expect(stats.inside).toBe(0);
    expect(stats.trips).toBe(0);
    expect(stats.thinking).toBe(0);
    expect(stats.readingBoard).toBe(0);
    const positions = life.getResidentPositions();
    expect(positions).toHaveLength(27);
    const map = positionMap(life);
    for (const def of RESIDENTS) {
      const pos = map.get(def.id)!;
      expect(Math.hypot(pos.x - def.home.x, pos.z - def.home.z), def.id).toBeLessThan(0.2);
    }
    life.dispose();
  });

  it('resetSession сбрасывает походы, очередь и спрайты в том же цикле', () => {
    const life = new VillageLife();
    const state = makeState();
    life.update(0.016, true, state);
    expect(life.pitchResident('res-0', 'p30', true)).toBe(true);
    state.inviteTrip = { id: 1, npcId: 'res-1', plotId: 'p30' };
    let sawActivity = false;
    const dt = 0.2;
    for (let i = 0; i < 900 && !sawActivity; i += 1) {
      state.cycleTime += dt;
      life.update(dt, true, state);
      const stats = life.getStats();
      sawActivity = stats.inside > 0 || stats.trips > 0 || stats.thinking > 0;
    }
    expect(sawActivity).toBe(true);

    // Новая партия с тем же cycle = 7 и пустыми участками.
    const fresh = makeState({ plots: {}, inviteTrip: null, cycleTime: 0 });
    life.resetSession(fresh);
    const stats = life.getStats();
    expect(stats.trips).toBe(0);
    expect(stats.thinking).toBe(0);
    expect(stats.readingBoard).toBe(0);
    expect(stats.inside).toBe(0);
    expect(life.getResidentPositions()).toHaveLength(27);
    const map = positionMap(life);
    for (const def of RESIDENTS) {
      const pos = map.get(def.id)!;
      expect(Math.hypot(pos.x - def.home.x, pos.z - def.home.z), def.id).toBeLessThan(0.2);
    }
    life.dispose();
  });

  it('active=false замораживает движение и таймеры', () => {
    const life = new VillageLife();
    const state = makeState();
    life.update(0.016, true, state);
    expect(life.pitchResident('res-0', 'p30', true)).toBe(true);
    const before = life.getResidentPositions();
    const thinkingBefore = life.getStats().thinking;
    for (let i = 0; i < 50; i += 1) {
      life.update(0.2, false, state);
    }
    expect(life.getStats().thinking).toBe(thinkingBefore);
    expect(life.getResidentPositions()).toEqual(before);
    life.dispose();
  });
});
