import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { emptyBoards } from '../src/data/boards';
import type {
  BoardsState,
  BusinessState,
  ClientsBreakdown,
  GameSnapshot,
  PlayerState,
  PlotState,
} from '../src/data/types';
import { hydratePlayer, useGame } from '../src/store/gameStore';
import { makeBusiness, makeTestPlayer } from './fixtures';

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
    boards: emptyBoards(),
    inviteNpcId: null,
    inviteResult: null,
    activeBoardId: null,
    inviteTrip: null,
    settings: { ...state.settings, cutscenes: true },
    player: makeTestPlayer(),
    plots: {},
  });
}

function baseSnapshot(overrides: Partial<GameSnapshot> = {}): GameSnapshot {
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

function writeSnapshot(snapshot: GameSnapshot): void {
  storage.set(
    SAVE_KEY,
    JSON.stringify({ id: 'main', savedAt: 1, label: 'тест', snapshot }),
  );
}

/** Бизнес старого снимка без полей 1.2. */
function legacyBusiness(): BusinessState {
  return {
    type: 'cafe',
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
  } as unknown as BusinessState;
}

function ownedPlot(id: string, business: BusinessState): PlotState {
  return { id, ownerId: 'player', business, listedPrice: null };
}

const LAST_CLIENTS: ClientsBreakdown = {
  passBys: 10,
  base: 2,
  invited: 1,
  promoter: 0,
  raw: 3,
  adBoost: 1,
  villageBonus: 0,
  priceTraffic: 1,
  wanted: 3,
  extra: 0,
  capacity: 8,
  served: 3,
  lost: 0,
  servedBase: 2,
  servedInvited: 1,
  servedPromoter: 0,
  servedExtra: 0,
};

describe('гидратация 1.2: игрок, бизнес, доски', () => {
  beforeEach(() => {
    installStorage();
    resetStore();
  });

  afterEach(restoreStorage);

  it('hydratePlayer добивает invites для старого игрока и чистит мусор', () => {
    const legacy = {
      id: 'player',
      name: 'Старый',
      character: 'male',
      cash: 5000,
      ap: 3,
      health: 80,
      hunger: 70,
      energy: 60,
      x: 0,
      z: -84,
      yaw: Math.PI,
      questStage: 4,
      questFlags: {},
      freeLicense: false,
      freeRoom: false,
      repairDiscount: false,
      workedCycle: null,
      deaths: 1,
    } as unknown as PlayerState;
    expect(hydratePlayer(legacy).invites).toEqual({ cycle: -1, npcIds: [] });

    const malformed = hydratePlayer({
      ...legacy,
      invites: { cycle: 'x', npcIds: [1, 'a', null] },
    } as unknown as PlayerState);
    expect(malformed.invites).toEqual({ cycle: -1, npcIds: ['a'] });
  });

  it('старый бизнес без полей 1.2 получает дефолты, валидные значения сохраняются', async () => {
    writeSnapshot(
      baseSnapshot({
        plots: {
          p0: ownedPlot('p0', legacyBusiness()),
          p1: ownedPlot(
            'p1',
            makeBusiness('cafe', {
              promoter: 'share',
              invitedVisits: 2,
              invitedNames: ['Клава'],
              lastClients: LAST_CLIENTS,
            }),
          ),
          p2: ownedPlot(
            'p2',
            {
              ...legacyBusiness(),
              lastClients: [] as unknown as ClientsBreakdown,
            } as BusinessState,
          ),
        },
      }),
    );
    await useGame.getState().continueGame();

    const plots = useGame.getState().plots;
    expect(plots.p0.business).toMatchObject({
      promoter: null,
      invitedVisits: 0,
      invitedNames: [],
      lastClients: null,
    });
    expect(plots.p1.business).toMatchObject({
      promoter: 'share',
      invitedVisits: 2,
      invitedNames: ['Клава'],
      lastClients: LAST_CLIENTS,
    });
    expect(plots.p2.business?.lastClients).toBeNull();
  });

  it('снимок без boards получает пустые доски, мусорные доски чистятся', async () => {
    writeSnapshot(baseSnapshot());
    await useGame.getState().continueGame();
    expect(useGame.getState().boards).toEqual(emptyBoards());

    writeSnapshot(
      baseSnapshot({
        boards: {
          square: {
            current: { plotId: 'p0', type: 'toString', name: 'X', bonus: 0.2 },
            next: null,
          },
          west: null,
          river: {
            current: { plotId: 'p2', type: 'cafe' } as unknown as BoardsState['river']['current'],
            next: {
              plotId: 'p3',
              type: 'hotel',
              name: 'Отель',
              bonus: 'плохо',
            } as unknown as BoardsState['river']['next'],
          },
        } as unknown as BoardsState,
      }),
    );
    await useGame.getState().continueGame();

    expect(useGame.getState().boards).toEqual({
      square: { current: null, next: null },
      west: { current: null, next: null },
      river: {
        current: { plotId: 'p2', type: 'cafe', name: 'Кофейня', bonus: 0 },
        next: { plotId: 'p3', type: 'hotel', name: 'Отель', bonus: 0 },
      },
    });
  });

  it('битый lastClients и отрицательный бонус плаката очищаются', async () => {
    writeSnapshot(
      baseSnapshot({
        plots: {
          p0: ownedPlot(
            'p0',
            makeBusiness('cafe', {
              lastClients: { ...LAST_CLIENTS, served: NaN } as ClientsBreakdown,
            }),
          ),
          p1: ownedPlot(
            'p1',
            makeBusiness('cafe', {
              lastClients: { served: 3 } as unknown as ClientsBreakdown,
            }),
          ),
          p2: ownedPlot(
            'p2',
            makeBusiness('cafe', {
              lastClients: { ...LAST_CLIENTS, served: '3' } as unknown as ClientsBreakdown,
            }),
          ),
          p3: ownedPlot(
            'p3',
            makeBusiness('cafe', {
              lastClients: { ...LAST_CLIENTS, served: 7, extra: 2 },
            }),
          ),
        },
        boards: {
          ...emptyBoards(),
          square: {
            current: { plotId: 'p0', type: 'cafe', name: 'Кофейня', bonus: -0.5 },
            next: null,
          },
        },
      }),
    );
    await useGame.getState().continueGame();
    const state = useGame.getState();
    expect(state.plots.p0.business?.lastClients).toBeNull();
    expect(state.plots.p1.business?.lastClients).toBeNull();
    expect(state.plots.p2.business?.lastClients).toBeNull();
    expect(state.plots.p3.business?.lastClients).toEqual({
      ...LAST_CLIENTS,
      served: 7,
      extra: 2,
    });
    expect(state.boards.square.current?.bonus).toBe(0);
  });

  it('валидные boards проходят круговорот snapshotOf → сохранение → continueGame', async () => {
    useGame.setState({
      screen: 'game',
      cycle: 7,
      boards: {
        ...emptyBoards(),
        square: {
          current: null,
          next: { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 },
        },
      },
      inviteTrip: { id: 1, npcId: 'res-0', plotId: 'p30' },
    });
    await useGame.getState().saveNow();

    const raw = storage.get(SAVE_KEY);
    expect(raw).toBeTruthy();
    const record = JSON.parse(raw as string) as { snapshot: GameSnapshot };
    expect(record.snapshot.boards?.square.next).toEqual({
      plotId: 'p30',
      type: 'cafe',
      name: 'Кофейня',
      bonus: 0.35,
    });

    useGame.setState({ boards: emptyBoards() });
    await useGame.getState().continueGame();

    const state = useGame.getState();
    expect(state.boards.square.next).toEqual({
      plotId: 'p30',
      type: 'cafe',
      name: 'Кофейня',
      bonus: 0.35,
    });
    expect(state.boards.square.current).toBeNull();
    expect(state.boards.west).toEqual({ current: null, next: null });
    expect(state.boards.river).toEqual({ current: null, next: null });
    expect(state.inviteTrip).toBeNull();
  });

  it('deleteCompletedParty сбрасывает доски и transient-поля', async () => {
    useGame.setState({
      screen: 'game',
      overlay: 'finale',
      partyCompleted: true,
      boards: {
        ...emptyBoards(),
        square: {
          current: null,
          next: { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 },
        },
      },
      inviteTrip: { id: 1, npcId: 'res-0', plotId: 'p30' },
    });
    await useGame.getState().deleteCompletedParty();
    const state = useGame.getState();
    expect(state.boards).toEqual(emptyBoards());
    expect(state.inviteTrip).toBeNull();
  });

  it('restartAfterDeath сбрасывает доски и transient-поля', () => {
    useGame.setState({
      screen: 'death',
      deathMode: 'hard',
      player: { ...makeTestPlayer(), health: 0 },
      boards: {
        ...emptyBoards(),
        square: {
          current: { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 },
          next: { plotId: 'p31', type: 'cafe', name: 'Кофейня', bonus: 0.35 },
        },
      },
      inviteNpcId: 'res-0',
      inviteResult: { npcId: 'res-0', plotId: 'p30', accepted: true, counted: true },
      activeBoardId: 'square',
      inviteTrip: { id: 1, npcId: 'res-0', plotId: 'p30' },
    });
    useGame.getState().restartAfterDeath('ПОТЕРЯТЬ');
    const state = useGame.getState();
    expect(state.screen).toBe('game');
    expect(state.boards).toEqual(emptyBoards());
    expect(state.inviteNpcId).toBeNull();
    expect(state.inviteResult).toBeNull();
    expect(state.activeBoardId).toBeNull();
    expect(state.inviteTrip).toBeNull();
  });

  it('leaveToMenu сбрасывает inviteTrip и сохраняет доски', () => {
    const boards: BoardsState = {
      ...emptyBoards(),
      river: {
        current: { plotId: 'p4', type: 'bar', name: 'Бар', bonus: 0.2 },
        next: null,
      },
    };
    useGame.setState({
      screen: 'game',
      boards,
      inviteTrip: { id: 2, npcId: 'res-1', plotId: 'p4' },
    });
    useGame.getState().leaveToMenu();
    const state = useGame.getState();
    expect(state.screen).toBe('menu');
    expect(state.inviteTrip).toBeNull();
    expect(state.boards).toEqual(boards);
  });
});
