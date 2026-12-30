import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyExtension, extensionOptions, isPartyFinal } from '../src/systems/party';
import { makeSaveLabel } from '../src/systems/save';
import type { GameSnapshot } from '../src/data/types';
import { useGame } from '../src/store/gameStore';
import { makeTestPlayer } from './fixtures';

describe('финал партии и продление', () => {
  it('определяет финал по сроку и бессрочному режиму', () => {
    expect(isPartyFinal({ cycle: 24, maxCycles: 24, durationYears: 2, endless: false })).toBe(true);
    expect(isPartyFinal({ cycle: 23, maxCycles: 24, durationYears: 2, endless: false })).toBe(false);
    expect(isPartyFinal({ cycle: 25, maxCycles: 24, durationYears: 2, endless: true })).toBe(false);
  });

  it('предлагает продление по текущему сроку', () => {
    const twoYears = extensionOptions({ cycle: 24, maxCycles: 24, durationYears: 2, endless: false });
    expect(twoYears.map((option) => option.choice)).toEqual(['to5', 'to10', 'endless']);
    expect(twoYears[0].label).toBe('До 5 лет');
    expect(twoYears[0].hint).toBe('ещё 36 месяцев');
    expect(twoYears[1].hint).toBe('ещё 96 месяцев');

    const fiveYears = extensionOptions({ cycle: 60, maxCycles: 60, durationYears: 5, endless: false });
    expect(fiveYears.map((option) => option.choice)).toEqual(['to10', 'endless']);
    expect(fiveYears[0].hint).toBe('ещё 60 месяцев');

    const tenYears = extensionOptions({ cycle: 120, maxCycles: 120, durationYears: 10, endless: false });
    expect(tenYears.map((option) => option.choice)).toEqual(['endless']);
    expect(extensionOptions({ cycle: 121, maxCycles: 120, durationYears: 10, endless: true })).toEqual([]);
  });

  it('применяет выбранное продление', () => {
    const start = { cycle: 24, maxCycles: 24, durationYears: 2 as const, endless: false };
    expect(applyExtension(start, 'to5')).toEqual({
      cycle: 24, maxCycles: 60, durationYears: 5, endless: false,
    });
    expect(applyExtension(start, 'to10')).toEqual({
      cycle: 24, maxCycles: 120, durationYears: 10, endless: false,
    });
    expect(applyExtension({ ...start, durationYears: 10, maxCycles: 120 }, 'endless')).toEqual({
      cycle: 24, maxCycles: 120, durationYears: 10, endless: true,
    });
  });

  it('помечает завершённую партию в метке сохранения', () => {
    const snapshot: GameSnapshot = {
      version: 1,
      cycle: 24,
      time: 0,
      player: makeTestPlayer({ cash: 1234 }),
      plots: {},
      deathMode: 'soft',
      villageScore: 0,
      durationYears: 2,
      maxCycles: 24,
      settings: {
        sensitivity: 1,
        volume: 0.45,
        musicVolume: 0.4,
        quality: 'medium',
        tutorialEnabled: true,
      },
      savedAt: 0,
      partyCompleted: true,
    };
    expect(makeSaveLabel(snapshot)).toContain('Партия завершена');
    expect(makeSaveLabel({ ...snapshot, partyCompleted: false })).not.toContain('Партия завершена');
  });
});

const SAVE_KEY = 'valley-of-tycoons-save-v1';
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

function resetStore() {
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
    partyCompleted: false,
    endless: false,
    toasts: [],
    cycle: 1,
    cycleTime: 0,
    durationYears: 2,
    maxCycles: 24,
    villageScore: 0,
    saveExists: false,
    saveLabel: '',
    lastSavedAt: null,
    adBusy: false,
    settings: { ...state.settings, cutscenes: true },
    player: {
      ...state.player,
      cash: 1500,
      ap: 2,
      health: 100,
      hunger: 100,
      energy: 100,
      questStage: 0,
      tutorialStep: 7,
      questFlags: {},
    },
    plots: {},
  });
}

function storedRecord(): { label: string; snapshot: GameSnapshot } {
  const raw = storage.get(SAVE_KEY);
  expect(raw).toBeTruthy();
  return JSON.parse(raw as string) as { label: string; snapshot: GameSnapshot };
}

function legacySnapshot(overrides: Partial<GameSnapshot> = {}): GameSnapshot {
  const state = useGame.getState();
  return {
    version: 1,
    cycle: 5,
    time: 60,
    player: makeTestPlayer(),
    plots: {},
    deathMode: 'soft',
    villageScore: 0,
    durationYears: 2,
    maxCycles: 24,
    settings: {
      sensitivity: state.settings.sensitivity,
      volume: state.settings.volume,
      musicVolume: state.settings.musicVolume,
      quality: state.settings.quality,
      tutorialEnabled: state.settings.tutorialEnabled,
    },
    savedAt: 0,
    ...overrides,
  };
}

describe('финал партии в сторе', () => {
  beforeEach(() => {
    installStorage();
    resetStore();
  });

  afterEach(restoreStorage);

  it('финальный месяц помечает партию завершённой и не удаляет сохранение', () => {
    useGame.setState({ cycle: 24, maxCycles: 24, durationYears: 2, partyCompleted: false, endless: false });
    useGame.getState().finishMonth(false, 0);

    let state = useGame.getState();
    expect(state.cycle).toBe(24);
    expect(state.overlay).toBe('summary');
    expect(state.summaryFinal).toBe(true);
    expect(state.partyCompleted).toBe(true);
    const record = storedRecord();
    expect(record.snapshot.partyCompleted).toBe(true);
    expect(record.label).toContain('Партия завершена');

    useGame.getState().closeOverlay();
    state = useGame.getState();
    expect(state.screen).toBe('game');
    expect(state.overlay).toBe('finale');
    expect(state.summary).toBeNull();
    expect(state.summaryFinal).toBe(false);
    expect(state.partyCompleted).toBe(true);
    expect(state.adBusy).toBe(false);
    expect(storedRecord().snapshot.partyCompleted).toBe(true);
  });

  it('продление на 5 лет продолжает игру и снимает отметку о завершении', () => {
    useGame.setState({
      cycle: 24,
      maxCycles: 24,
      durationYears: 2,
      overlay: 'finale',
      partyCompleted: true,
      nearby: { kind: 'npc_cafe', label: 'Кафе' },
      selectedPlotId: 'p0',
    });
    useGame.getState().extendParty('to5');

    const state = useGame.getState();
    expect(state.cycle).toBe(25);
    expect(state.maxCycles).toBe(60);
    expect(state.durationYears).toBe(5);
    expect(state.endless).toBe(false);
    expect(state.partyCompleted).toBe(false);
    expect(state.overlay).toBeNull();
    expect(state.cycleTime).toBe(0);
    expect(state.nearby).toBeNull();
    expect(state.selectedPlotId).toBeNull();
    const record = storedRecord();
    expect(record.snapshot.partyCompleted).toBe(false);
    expect(record.snapshot.maxCycles).toBe(60);
    expect(record.label).not.toContain('Партия завершена');
  });

  it('в бессрочном режиме месяц не завершает партию повторно', () => {
    useGame.setState({
      cycle: 24,
      maxCycles: 24,
      durationYears: 2,
      overlay: 'finale',
      partyCompleted: true,
    });
    useGame.getState().extendParty('endless');
    let state = useGame.getState();
    expect(state.endless).toBe(true);
    expect(state.maxCycles).toBe(24);
    expect(state.cycle).toBe(25);
    expect(state.partyCompleted).toBe(false);
    expect(state.overlay).toBeNull();
    expect(storedRecord().snapshot.endless).toBe(true);

    useGame.getState().finishMonth(false, 0);
    state = useGame.getState();
    expect(state.summaryFinal).toBe(false);
    expect(state.partyCompleted).toBe(false);
    expect(state.cycle).toBe(26);
    expect(state.overlay).toBe('summary');
  });

  it('continueGame открывает финал для завершённой партии без тоста загрузки', async () => {
    const snapshot = legacySnapshot({ cycle: 24, maxCycles: 24, time: 120, partyCompleted: true });
    storage.set(
      SAVE_KEY,
      JSON.stringify({ id: 'main', savedAt: 1, label: makeSaveLabel(snapshot), snapshot }),
    );
    await useGame.getState().continueGame();

    let state = useGame.getState();
    expect(state.screen).toBe('game');
    expect(state.overlay).toBe('finale');
    expect(state.partyCompleted).toBe(true);
    expect(state.cycleTime).toBe(0);
    expect(state.toasts).toEqual([]);

    // Старое сохранение без новых полей читается с дефолтами false.
    storage.set(
      SAVE_KEY,
      JSON.stringify({ id: 'main', savedAt: 1, label: 'старое', snapshot: legacySnapshot() }),
    );
    await useGame.getState().continueGame();
    state = useGame.getState();
    expect(state.screen).toBe('game');
    expect(state.overlay).toBeNull();
    expect(state.partyCompleted).toBe(false);
    expect(state.endless).toBe(false);
    expect(state.cycleTime).toBe(60);
    expect(state.toasts).toHaveLength(1);
  });

  it('extendParty отклоняется, если оверлей финала не открыт', () => {
    useGame.setState({
      cycle: 24,
      maxCycles: 24,
      durationYears: 2,
      overlay: 'summary',
      partyCompleted: true,
      endless: false,
    });
    useGame.getState().extendParty('to5');
    let state = useGame.getState();
    expect(state.cycle).toBe(24);
    expect(state.maxCycles).toBe(24);
    expect(state.durationYears).toBe(2);
    expect(state.overlay).toBe('summary');
    expect(state.partyCompleted).toBe(true);

    useGame.setState({
      cycle: 24,
      maxCycles: 24,
      durationYears: 2,
      overlay: null,
      partyCompleted: true,
      endless: false,
    });
    useGame.getState().extendParty('to5');
    state = useGame.getState();
    expect(state.cycle).toBe(24);
    expect(state.maxCycles).toBe(24);
    expect(state.durationYears).toBe(2);
    expect(state.overlay).toBeNull();
    expect(state.partyCompleted).toBe(true);
  });

  it('closeOverlay не закрывает финал', () => {
    useGame.setState({ overlay: 'finale', partyCompleted: true });
    useGame.getState().closeOverlay();
    const state = useGame.getState();
    expect(state.overlay).toBe('finale');
    expect(state.partyCompleted).toBe(true);
  });

  it('togglePause ничего не делает при открытом финале', () => {
    useGame.setState({ screen: 'game', overlay: 'finale', partyCompleted: true });
    useGame.getState().togglePause();
    const state = useGame.getState();
    expect(state.overlay).toBe('finale');
    expect(state.partyCompleted).toBe(true);
  });

  it('deleteCompletedParty удаляет сохранение и выходит в меню', async () => {
    const snapshot = legacySnapshot({ cycle: 24, maxCycles: 24, partyCompleted: true });
    storage.set(SAVE_KEY, JSON.stringify({ id: 'main', savedAt: 1, label: 'x', snapshot }));
    useGame.setState({
      screen: 'game',
      overlay: 'finale',
      partyCompleted: true,
      saveExists: true,
      saveLabel: makeSaveLabel(snapshot),
      lastSavedAt: 1,
    });

    const pending = useGame.getState().deleteCompletedParty();
    // До завершения удаления экран ещё не сброшен.
    expect(useGame.getState().screen).toBe('game');
    await pending;
    const state = useGame.getState();
    expect(state.screen).toBe('menu');
    expect(state.overlay).toBeNull();
    expect(state.partyCompleted).toBe(false);
    expect(state.endless).toBe(false);
    expect(state.saveExists).toBe(false);
    expect(state.saveLabel).toBe('');
    expect(state.lastSavedAt).toBeNull();
    expect(state.toasts).toHaveLength(1);
    expect(storage.has(SAVE_KEY)).toBe(false);
  });
});
