import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useGame } from '../src/store/gameStore';
import { makeBusiness, makeOwnedPlot } from './fixtures';

const storage = new Map<string, string>();
const holder = globalThis as { localStorage?: unknown };
let originalStorage: unknown;

function installStorage() {
  storage.clear();
  originalStorage = holder.localStorage;
  holder.localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  };
}

function restoreStorage() {
  if (originalStorage === undefined) delete holder.localStorage;
  else holder.localStorage = originalStorage;
}

const SAVE_KEY = 'valley-of-tycoons-save-v1';

interface StoredRecord {
  snapshot: {
    cycle: number;
    player: { cash: number; hunger: number };
    plots: Record<string, { business?: { pendingRevenue?: number } | null }>;
    settings: Record<string, unknown>;
  };
}

function readSaveRecord(): StoredRecord {
  const raw = storage.get(SAVE_KEY);
  expect(raw).toBeTruthy();
  return JSON.parse(raw as string) as StoredRecord;
}

function reset() {
  const state = useGame.getState();
  useGame.setState({
    screen: 'game',
    overlay: null,
    cutscene: null,
    dialogue: null,
    ambientSpeech: null,
    nearby: null,
    selectedPlotId: null,
    summary: null,
    summaryFinal: false,
    toasts: [],
    cycle: 1,
    cycleTime: 0,
    villageScore: 0,
    settings: { ...state.settings, cutscenes: true },
    player: {
      ...state.player,
      cash: 500,
      ap: 2,
      health: 100,
      hunger: 40,
      energy: 40,
      workedCycle: null,
      tutorialStep: 7,
      questFlags: { workshop: 'restore' },
    },
    plots: { p0: makeOwnedPlot('p0', makeBusiness('cafe')) },
  });
}

beforeEach(installStorage);
afterEach(restoreStorage);

describe('сценки в сторе', () => {
  it('еда при включённых сценках закрывает панель, эффект применяется сразу', () => {
    reset();
    useGame.setState({ overlay: 'cafe', nearby: { kind: 'npc_cafe', label: 'Кафе' } });
    useGame.getState().eatNpc('meal');
    const state = useGame.getState();
    expect(state.overlay).toBeNull();
    expect(state.nearby).toBeNull();
    expect(state.cutscene).toMatchObject({
      kind: 'eat',
      place: 'npc-cafe',
      variant: 'meal',
      sleepEnergy: null,
    });
    expect(state.player.hunger).toBe(100);
    expect(state.player.cash).toBe(460);
    useGame.getState().finishCutscene();
    expect(useGame.getState().cutscene).toBeNull();
    expect(useGame.getState().cycle).toBe(1);
    expect(useGame.getState().summary).toBeNull();
  });

  it('при выключенных сценках еда оставляет панель открытой', () => {
    reset();
    useGame.setState({
      overlay: 'cafe',
      settings: { ...useGame.getState().settings, cutscenes: false },
    });
    useGame.getState().eatNpc('snack');
    const state = useGame.getState();
    expect(state.cutscene).toBeNull();
    expect(state.overlay).toBe('cafe');
    expect(state.player.hunger).toBe(90);
  });

  it('своя кофейня и мастерская запускают свои сценки', () => {
    reset();
    useGame.setState({ overlay: 'plot' });
    useGame.getState().eatAtCafe('p0', 'snack');
    expect(useGame.getState().cutscene).toMatchObject({
      kind: 'eat',
      place: 'own-cafe',
      variant: 'snack',
      plotId: 'p0',
    });
    expect(useGame.getState().plots.p0.business?.pendingRevenue).toBe(15);
    useGame.getState().finishCutscene();

    useGame.setState({ overlay: 'workshop' });
    useGame.getState().eatWorkshopSnack();
    expect(useGame.getState().cutscene).toMatchObject({
      kind: 'eat',
      place: 'workshop',
      variant: 'tea',
    });
    expect(useGame.getState().overlay).toBeNull();
    expect(useGame.getState().player.hunger).toBe(100);
    expect(useGame.getState().player.cash).toBe(490);
    useGame.getState().finishCutscene();
    useGame.setState({ overlay: 'workshop' });
    useGame.getState().eatWorkshopSnack();
    expect(useGame.getState().cutscene).toBeNull();
  });

  it('сон в отеле откладывает finishMonth до finishCutscene', () => {
    reset();
    useGame.setState({ overlay: 'hotel' });
    useGame.getState().sleepNpcHotel();
    let state = useGame.getState();
    expect(state.cutscene).toMatchObject({
      kind: 'sleep',
      place: 'npc-hotel',
      variant: 'bed',
      sleepEnergy: 100,
    });
    expect(state.overlay).toBeNull();
    expect(state.player.cash).toBe(440);
    expect(state.cycle).toBe(1);
    expect(state.summary).toBeNull();
    useGame.getState().finishCutscene();
    state = useGame.getState();
    expect(state.cutscene).toBeNull();
    expect(state.overlay).toBe('summary');
    expect(state.cycle).toBe(2);
    expect(state.summary?.cycle).toBe(1);
    expect(state.player.ap).toBe(2);
    expect(state.player.energy).toBe(100);
  });

  it('сон в своём отеле и в мастерской передают свою энергию', () => {
    reset();
    useGame.setState({
      overlay: 'plot',
      plots: { p0: makeOwnedPlot('p0', makeBusiness('hotel')) },
    });
    useGame.getState().sleepAtHotel('p0');
    expect(useGame.getState().cutscene).toMatchObject({
      kind: 'sleep',
      place: 'own-hotel',
      plotId: 'p0',
      sleepEnergy: 100,
    });
    expect(useGame.getState().plots.p0.business?.pendingRevenue).toBe(60);
    useGame.getState().finishCutscene();
    expect(useGame.getState().cycle).toBe(2);

    reset();
    useGame.setState({
      player: { ...useGame.getState().player, energy: 30 },
    });
    useGame.getState().sleepWorkshop();
    expect(useGame.getState().cutscene).toMatchObject({
      kind: 'sleep',
      place: 'workshop',
      variant: 'bunk',
      sleepEnergy: 90,
    });
    expect(useGame.getState().overlay).toBeNull();
    useGame.getState().finishCutscene();
    expect(useGame.getState().overlay).toBe('summary');
    expect(useGame.getState().player.energy).toBe(90);
  });

  it('при выключенных сценках сон сразу открывает сводку', () => {
    reset();
    useGame.setState({
      overlay: 'hotel',
      settings: { ...useGame.getState().settings, cutscenes: false },
    });
    useGame.getState().sleepNpcHotel();
    const state = useGame.getState();
    expect(state.cutscene).toBeNull();
    expect(state.overlay).toBe('summary');
    expect(state.cycle).toBe(2);
  });

  it('advance не тикает во время сценки, а выход в меню и finishMonth её сбрасывают', () => {
    reset();
    useGame.setState({ overlay: 'cafe' });
    useGame.getState().eatNpc('snack');
    const before = useGame.getState().cycleTime;
    useGame.getState().advance(1, { moving: true, running: false, x: 0, z: -84, yaw: 0 });
    expect(useGame.getState().cycleTime).toBe(before);

    useGame.getState().finishMonth(false, 0);
    expect(useGame.getState().cutscene).toBeNull();

    reset();
    useGame.setState({ overlay: 'cafe' });
    useGame.getState().eatNpc('snack');
    useGame.getState().leaveToMenu();
    expect(useGame.getState().cutscene).toBeNull();
    expect(useGame.getState().screen).toBe('menu');
  });

  it('saveNow не пишет настройку cutscenes в снапшот сохранения', async () => {
    reset();
    useGame.getState().updateSettings({ sensitivity: 1.1 });
    await useGame.getState().saveNow();
    const record = readSaveRecord();
    expect(record.snapshot.settings).not.toHaveProperty('cutscenes');
    expect(record.snapshot.settings.sensitivity).toBe(1.1);
    expect(storage.get(SAVE_KEY)).not.toContain('"cutscenes"');
  });

  it('«Продолжить» сохраняет текущий тумблер сценок, даже если в записи есть старое значение', async () => {
    reset();
    useGame.getState().updateSettings({ sensitivity: 1.3 });
    await useGame.getState().saveNow();
    useGame.getState().updateSettings({ cutscenes: false });
    await useGame.getState().continueGame();
    let state = useGame.getState();
    expect(state.screen).toBe('game');
    expect(state.settings.cutscenes).toBe(false);
    expect(state.settings.sensitivity).toBe(1.3);

    const raw = storage.get(SAVE_KEY);
    expect(raw).toBeTruthy();
    const record = JSON.parse(raw as string) as {
      snapshot: { settings: Record<string, unknown> };
    };
    record.snapshot.settings.cutscenes = true;
    storage.set(SAVE_KEY, JSON.stringify(record));
    await useGame.getState().continueGame();
    state = useGame.getState();
    expect(state.screen).toBe('game');
    expect(state.settings.cutscenes).toBe(false);
    expect(state.settings.sensitivity).toBe(1.3);
  });

  it('saveNow не сохраняет полусонное состояние, пока идёт сценка сна', async () => {
    reset();
    await useGame.getState().saveNow();
    expect(readSaveRecord().snapshot.player.cash).toBe(500);
    expect(readSaveRecord().snapshot.cycle).toBe(1);

    useGame.setState({ overlay: 'hotel' });
    useGame.getState().sleepNpcHotel();
    expect(useGame.getState().player.cash).toBe(440);
    expect(useGame.getState().cutscene?.kind).toBe('sleep');
    expect(useGame.getState().cycle).toBe(1);

    await useGame.getState().saveNow();
    expect(readSaveRecord().snapshot.player.cash).toBe(500);
    expect(readSaveRecord().snapshot.cycle).toBe(1);

    useGame.getState().finishCutscene();
    const state = useGame.getState();
    expect(state.cycle).toBe(2);
    expect(state.cutscene).toBeNull();
    const stored = readSaveRecord();
    expect(stored.snapshot.cycle).toBe(2);
    expect(stored.snapshot.player.cash).toBe(state.player.cash);
  });

  it('сон в своём отеле не пишет pendingRevenue в сохранение до конца сценки', async () => {
    reset();
    useGame.setState({
      overlay: 'plot',
      plots: { p0: makeOwnedPlot('p0', makeBusiness('hotel')) },
    });
    await useGame.getState().saveNow();
    useGame.getState().sleepAtHotel('p0');
    expect(useGame.getState().cutscene?.kind).toBe('sleep');
    expect(useGame.getState().plots.p0.business?.pendingRevenue).toBe(60);

    await useGame.getState().saveNow();
    expect(readSaveRecord().snapshot.plots.p0.business?.pendingRevenue).toBe(0);
    expect(readSaveRecord().snapshot.cycle).toBe(1);

    useGame.getState().finishCutscene();
    expect(useGame.getState().cycle).toBe(2);
    expect(readSaveRecord().snapshot.cycle).toBe(2);
    expect(readSaveRecord().snapshot.plots.p0.business?.pendingRevenue).toBe(0);
  });

  it('еда сохраняет эффект до старта сценки', async () => {
    reset();
    await useGame.getState().saveNow();
    expect(readSaveRecord().snapshot.player.cash).toBe(500);
    expect(readSaveRecord().snapshot.player.hunger).toBe(40);

    useGame.setState({ overlay: 'cafe' });
    useGame.getState().eatNpc('snack');
    expect(useGame.getState().cutscene?.kind).toBe('eat');
    expect(useGame.getState().player.cash).toBe(475);
    expect(useGame.getState().player.hunger).toBe(90);
    const stored = readSaveRecord();
    expect(stored.snapshot.player.cash).toBe(475);
    expect(stored.snapshot.player.hunger).toBe(90);
  });
});
