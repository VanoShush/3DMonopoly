import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LocalStubPlatform,
  createPlatform,
  platform,
  YandexPlatform,
} from '../src/platform';
import type {
  LeaderboardEntriesResponse,
  YaGamesLike,
  YandexAdvCallbacks,
  YsdkLike,
} from '../src/platform/yandexSdk';

function makeFakeSdk() {
  const calls: string[] = [];
  const eventHandlers = new Map<string, Array<(...args: unknown[]) => void>>();
  const state = {
    calls,
    eventHandlers,
    fullscreenCallbacks: null as YandexAdvCallbacks | null,
    rewardedCallbacks: null as YandexAdvCallbacks | null,
    available: {
      'leaderboards.setScore': true,
      'leaderboards.getEntries': true,
    } as Record<string, boolean>,
    entriesResponse: {
      userRank: 2,
      entries: [
        {
          rank: 1,
          score: 15000,
          player: { publicName: 'Алиса', getAvatarSrc: (size?: string) => `https://avatar/${size}` },
        },
        { rank: 2, score: 9800, player: { publicName: 'Иван' } },
      ],
    } as LeaderboardEntriesResponse,
    playerName: '  Иван  ',
    initCount: 0,
    throwOnFullscreen: false,
    throwOnRewarded: false,
    fail: null as
      | null
      | 'init'
      | 'available'
      | 'setScore'
      | 'getEntries'
      | 'getPlayer'
      | 'getName',
    lastGetEntriesArgs: null as null | { name: string; options: unknown },
    lastSetScore: null as null | { name: string; score: number },
    lastGetPlayerOptions: undefined as unknown,
  };

  const ysdk: YsdkLike = {
    on(event, handler) {
      const list = eventHandlers.get(event) ?? [];
      list.push(handler);
      eventHandlers.set(event, list);
    },
    features: {
      LoadingAPI: { ready: () => calls.push('LoadingAPI.ready') },
      GameplayAPI: {
        start: () => calls.push('GameplayAPI.start'),
        stop: () => calls.push('GameplayAPI.stop'),
      },
    },
    adv: {
      showFullscreenAdv({ callbacks }) {
        calls.push('adv.showFullscreenAdv');
        if (state.throwOnFullscreen) throw new Error('fullscreen boom');
        state.fullscreenCallbacks = callbacks ?? null;
      },
      showRewardedVideo({ callbacks }) {
        calls.push('adv.showRewardedVideo');
        if (state.throwOnRewarded) throw new Error('rewarded boom');
        state.rewardedCallbacks = callbacks ?? null;
      },
    },
    leaderboards: {
      async setScore(name, score) {
        calls.push('setScore');
        if (state.fail === 'setScore') throw new Error('setScore failed');
        state.lastSetScore = { name, score };
      },
      async getEntries(name, options) {
        calls.push('getEntries');
        state.lastGetEntriesArgs = { name, options: options ?? null };
        if (state.fail === 'getEntries') throw new Error('getEntries failed');
        return state.entriesResponse;
      },
    },
    async isAvailableMethod(method) {
      calls.push(`isAvailableMethod:${method}`);
      if (state.fail === 'available') throw new Error('available failed');
      return state.available[method] ?? false;
    },
    async getPlayer(options) {
      calls.push('getPlayer');
      state.lastGetPlayerOptions = options;
      if (state.fail === 'getPlayer') throw new Error('getPlayer failed');
      return {
        async getName() {
          if (state.fail === 'getName') throw new Error('getName failed');
          return state.playerName;
        },
      };
    },
  };

  const yaGames: YaGamesLike = {
    async init() {
      state.initCount += 1;
      calls.push('YaGames.init');
      if (state.fail === 'init') throw new Error('init failed');
      return ysdk;
    },
  };

  return { yaGames, ysdk, state };
}

function emitEvent(
  state: ReturnType<typeof makeFakeSdk>['state'],
  event: string,
): void {
  for (const handler of state.eventHandlers.get(event) ?? []) handler();
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('LocalStubPlatform', () => {
  it('эмулирует рекламу, rewarded и журнал вызовов', async () => {
    const stub = new LocalStubPlatform();
    expect(stub.kind).toBe('local');
    expect(stub.isRewardedAvailable()).toBe(true);

    await expect(stub.showFullscreenAdv()).resolves.toEqual({ shown: true });
    await expect(stub.showRewardedVideo()).resolves.toEqual({
      rewarded: true,
      outcome: 'rewarded',
    });
    await expect(stub.submitScore(1234)).resolves.toBe(true);

    const methods = stub.getCalls().map((call) => call.method);
    expect(methods).toEqual(['showFullscreenAdv', 'showRewardedVideo', 'submitScore']);
    expect(stub.getCalls()[2].args).toBe(1234);

    stub.clearCalls();
    expect(stub.getCalls()).toEqual([]);
  });

  it('лидерборд и имя игрока недоступны офлайн', async () => {
    const stub = new LocalStubPlatform();
    expect(stub.isLeaderboardSupported()).toBe(false);
    await expect(stub.fetchLeaderboard()).resolves.toBeNull();
    await expect(stub.getPlayerName()).resolves.toBeNull();
    expect(stub.getCalls().map((call) => call.method)).toEqual([
      'fetchLeaderboard',
      'getPlayerName',
    ]);
  });

  it('журналирует lifecycle-вызовы и доставляет события паузы и возобновления', async () => {
    const stub = new LocalStubPlatform();
    await stub.init();
    stub.ready();
    stub.gameplayStart();
    stub.gameplayStop();
    expect(stub.getCalls().map((call) => call.method)).toEqual([
      'init',
      'ready',
      'gameplayStart',
      'gameplayStop',
    ]);

    const pauses: string[] = [];
    const resumes: string[] = [];
    const offPause = stub.onPause(() => pauses.push('pause'));
    const offResume = stub.onResume(() => resumes.push('resume'));
    stub.simulatePause();
    stub.simulateResume();
    expect(pauses).toEqual(['pause']);
    expect(resumes).toEqual(['resume']);

    offPause();
    offResume();
    stub.simulatePause();
    stub.simulateResume();
    expect(pauses).toEqual(['pause']);
    expect(resumes).toEqual(['resume']);
  });
});

describe('YandexPlatform: инициализация и lifecycle', () => {
  it('вызывает YaGames.init один раз и подписывается на события SDK', async () => {
    const { yaGames, state } = makeFakeSdk();
    const adapter = new YandexPlatform({ yaGames, warn: () => {} });
    expect(adapter.kind).toBe('yandex');
    expect(adapter.isRewardedAvailable()).toBe(false);

    await adapter.init();
    await adapter.init();
    expect(state.initCount).toBe(1);
    expect(adapter.isRewardedAvailable()).toBe(true);
    expect(adapter.isLeaderboardSupported()).toBe(true);

    const pauses: string[] = [];
    const resumes: string[] = [];
    const offPause = adapter.onPause(() => pauses.push('p'));
    const offResume = adapter.onResume(() => resumes.push('r'));
    emitEvent(state, 'game_api_pause');
    emitEvent(state, 'game_api_resume');
    expect(pauses).toEqual(['p']);
    expect(resumes).toEqual(['r']);

    offPause();
    offResume();
    emitEvent(state, 'game_api_pause');
    emitEvent(state, 'game_api_resume');
    expect(pauses).toEqual(['p']);
    expect(resumes).toEqual(['r']);
  });

  it('LoadingAPI.ready вызывается строго один раз, GameplayAPI — без дублей', async () => {
    const { yaGames, state } = makeFakeSdk();
    const adapter = new YandexPlatform({ yaGames, warn: () => {} });
    await adapter.init();

    adapter.ready();
    adapter.ready();
    adapter.gameplayStart();
    adapter.gameplayStart();
    adapter.gameplayStop();
    adapter.gameplayStop();
    adapter.gameplayStart();

    expect(state.calls.filter((call) => call === 'LoadingAPI.ready')).toHaveLength(1);
    expect(state.calls.filter((call) => call === 'GameplayAPI.start')).toHaveLength(2);
    expect(state.calls.filter((call) => call === 'GameplayAPI.stop')).toHaveLength(1);
  });

  it('без YaGames не падает и переходит в недоступное состояние', async () => {
    const warn = vi.fn();
    const adapter = new YandexPlatform({ yaGames: null, warn });
    await expect(adapter.init()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    expect(adapter.isRewardedAvailable()).toBe(false);
    expect(adapter.isLeaderboardSupported()).toBe(false);
    expect(() => adapter.ready()).not.toThrow();
    expect(() => adapter.gameplayStart()).not.toThrow();
    expect(() => adapter.gameplayStop()).not.toThrow();
    await expect(adapter.showFullscreenAdv()).resolves.toEqual({ shown: false });
    await expect(adapter.showRewardedVideo()).resolves.toEqual({
      rewarded: false,
      outcome: 'unavailable',
    });
    await expect(adapter.submitScore(100)).resolves.toBe(false);
    await expect(adapter.fetchLeaderboard()).resolves.toBeNull();
    await expect(adapter.getPlayerName()).resolves.toBeNull();
  });

  it('ошибка init проглатывается с console.warn и без console.error', async () => {
    const { yaGames, state } = makeFakeSdk();
    state.fail = 'init';
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const adapter = new YandexPlatform({ yaGames });
    await expect(adapter.init()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(adapter.isRewardedAvailable()).toBe(false);
  });

  it('берёт SDK из globalThis.YaGames, если опция не передана', async () => {
    const { yaGames, state } = makeFakeSdk();
    const scope = globalThis as { YaGames?: YaGamesLike };
    const previous = scope.YaGames;
    scope.YaGames = yaGames;
    try {
      const adapter = new YandexPlatform({ warn: () => {} });
      await adapter.init();
      expect(state.initCount).toBe(1);
      expect(adapter.isLeaderboardSupported()).toBe(true);
    } finally {
      scope.YaGames = previous;
    }
  });
});

describe('YandexPlatform: реклама', () => {
  it('fullscreen: onClose(true/false) и onError', async () => {
    const { yaGames, state } = makeFakeSdk();
    const warn = vi.fn();
    const adapter = new YandexPlatform({ yaGames, warn });
    await adapter.init();

    const first = adapter.showFullscreenAdv();
    state.fullscreenCallbacks?.onClose?.(true);
    await expect(first).resolves.toEqual({ shown: true });

    const second = adapter.showFullscreenAdv();
    state.fullscreenCallbacks?.onClose?.(false);
    await expect(second).resolves.toEqual({ shown: false });

    const third = adapter.showFullscreenAdv();
    state.fullscreenCallbacks?.onError?.(new Error('ad error'));
    await expect(third).resolves.toEqual({ shown: false });
    expect(warn).toHaveBeenCalled();
  });

  it('fullscreen: синхронное исключение не роняет игру', async () => {
    const { yaGames, state } = makeFakeSdk();
    const warn = vi.fn();
    const adapter = new YandexPlatform({ yaGames, warn });
    await adapter.init();
    state.throwOnFullscreen = true;
    await expect(adapter.showFullscreenAdv()).resolves.toEqual({ shown: false });
    expect(warn).toHaveBeenCalled();
  });

  it('rewarded: награда только после onRewarded', async () => {
    const { yaGames, state } = makeFakeSdk();
    const adapter = new YandexPlatform({ yaGames, warn: () => {} });
    await adapter.init();

    const rewarded = adapter.showRewardedVideo();
    state.rewardedCallbacks?.onRewarded?.();
    state.rewardedCallbacks?.onClose?.(true);
    await expect(rewarded).resolves.toEqual({ rewarded: true, outcome: 'rewarded' });

    const closed = adapter.showRewardedVideo();
    state.rewardedCallbacks?.onClose?.(true);
    await expect(closed).resolves.toEqual({ rewarded: false, outcome: 'closed' });

    const errorWarn = vi.fn();
    const adapter2 = new YandexPlatform({ yaGames, warn: errorWarn });
    await adapter2.init();
    const errored = adapter2.showRewardedVideo();
    state.rewardedCallbacks?.onError?.(new Error('reward error'));
    await expect(errored).resolves.toEqual({ rewarded: false, outcome: 'error' });
    expect(errorWarn).toHaveBeenCalled();
  });

  it('rewarded: синхронное исключение даёт outcome error', async () => {
    const { yaGames, state } = makeFakeSdk();
    const warn = vi.fn();
    const adapter = new YandexPlatform({ yaGames, warn });
    await adapter.init();
    state.throwOnRewarded = true;
    await expect(adapter.showRewardedVideo()).resolves.toEqual({
      rewarded: false,
      outcome: 'error',
    });
    expect(warn).toHaveBeenCalled();
  });

  it('rewarded: повторный onClose после onError игнорируется', async () => {
    const { yaGames, state } = makeFakeSdk();
    const adapter = new YandexPlatform({ yaGames, warn: () => {} });
    await adapter.init();
    const promise = adapter.showRewardedVideo();
    state.rewardedCallbacks?.onError?.(new Error('x'));
    state.rewardedCallbacks?.onRewarded?.();
    state.rewardedCallbacks?.onClose?.(true);
    await expect(promise).resolves.toEqual({ rewarded: false, outcome: 'error' });
  });
});

describe('YandexPlatform: лидерборд', () => {
  it('submitScore проверяет доступность и отправляет округлённый неотрицательный капитал', async () => {
    const { yaGames, state } = makeFakeSdk();
    const adapter = new YandexPlatform({ yaGames, warn: () => {} });
    await adapter.init();

    await expect(adapter.submitScore(1234.6)).resolves.toBe(true);
    expect(state.calls).toContain('isAvailableMethod:leaderboards.setScore');
    expect(state.lastSetScore).toEqual({ name: 'capital', score: 1235 });

    await expect(adapter.submitScore(-50)).resolves.toBe(true);
    expect(state.lastSetScore).toEqual({ name: 'capital', score: 0 });
  });

  it('submitScore возвращает false, если метод недоступен', async () => {
    const { yaGames, state } = makeFakeSdk();
    state.available['leaderboards.setScore'] = false;
    const adapter = new YandexPlatform({ yaGames, warn: () => {} });
    await adapter.init();
    await expect(adapter.submitScore(500)).resolves.toBe(false);
    expect(state.lastSetScore).toBeNull();
  });

  it('submitScore и fetchLeaderboard перехватывают ошибки с warn', async () => {
    const { yaGames, state } = makeFakeSdk();
    const warn = vi.fn();
    const adapter = new YandexPlatform({ yaGames, warn });
    await adapter.init();

    state.fail = 'setScore';
    await expect(adapter.submitScore(500)).resolves.toBe(false);
    state.fail = 'getEntries';
    await expect(adapter.fetchLeaderboard()).resolves.toBeNull();
    state.fail = 'available';
    await expect(adapter.submitScore(500)).resolves.toBe(false);
    await expect(adapter.fetchLeaderboard()).resolves.toBeNull();
    expect(warn).toHaveBeenCalled();
  });

  it('fetchLeaderboard запрашивает capital, маппит записи и подсвечивает игрока по userRank', async () => {
    const { yaGames, state } = makeFakeSdk();
    const adapter = new YandexPlatform({ yaGames, warn: () => {} });
    await adapter.init();

    const result = await adapter.fetchLeaderboard();
    expect(state.calls).toContain('isAvailableMethod:leaderboards.getEntries');
    expect(state.lastGetEntriesArgs).toEqual({
      name: 'capital',
      options: { quantityTop: 10, includeUser: true, quantityAround: 3 },
    });
    expect(result).toEqual({
      playerRank: 2,
      entries: [
        {
          rank: 1,
          name: 'Алиса',
          score: 15000,
          isPlayer: false,
          avatarUrl: 'https://avatar/small',
        },
        { rank: 2, name: 'Иван', score: 9800, isPlayer: true },
      ],
    });
  });

  it('fetchLeaderboard при userRank = 0 не подсвечивает игрока и даёт playerRank null', async () => {
    const { yaGames, state } = makeFakeSdk();
    state.entriesResponse = {
      userRank: 0,
      entries: [{ rank: 3, score: 100, player: { publicName: '  ' } }],
    };
    const adapter = new YandexPlatform({ yaGames, warn: () => {} });
    await adapter.init();
    const result = await adapter.fetchLeaderboard();
    expect(result).toEqual({
      playerRank: null,
      entries: [{ rank: 3, name: 'Игрок', score: 100, isPlayer: false }],
    });
  });

  it('fetchLeaderboard возвращает null, если метод недоступен', async () => {
    const { yaGames, state } = makeFakeSdk();
    state.available['leaderboards.getEntries'] = false;
    const adapter = new YandexPlatform({ yaGames, warn: () => {} });
    await adapter.init();
    await expect(adapter.fetchLeaderboard()).resolves.toBeNull();
    expect(state.lastGetEntriesArgs).toBeNull();
  });
});

describe('YandexPlatform: имя игрока', () => {
  it('возвращает обрезанное имя и передаёт scopes: false', async () => {
    const { yaGames, state } = makeFakeSdk();
    const adapter = new YandexPlatform({ yaGames, warn: () => {} });
    await adapter.init();
    await expect(adapter.getPlayerName()).resolves.toBe('Иван');
    expect(state.lastGetPlayerOptions).toEqual({ scopes: false });
  });

  it('пустое имя и ошибки дают null', async () => {
    const { yaGames, state } = makeFakeSdk();
    const warn = vi.fn();
    const adapter = new YandexPlatform({ yaGames, warn });
    await adapter.init();

    state.playerName = '   ';
    await expect(adapter.getPlayerName()).resolves.toBeNull();

    state.fail = 'getPlayer';
    await expect(adapter.getPlayerName()).resolves.toBeNull();
    state.fail = 'getName';
    await expect(adapter.getPlayerName()).resolves.toBeNull();
    expect(warn).toHaveBeenCalled();
  });
});

describe('createPlatform', () => {
  it('выбирает YandexPlatform только для yandex, иначе LocalStubPlatform', () => {
    expect(createPlatform('yandex')).toBeInstanceOf(YandexPlatform);
    expect(createPlatform('local')).toBeInstanceOf(LocalStubPlatform);
    expect(createPlatform('')).toBeInstanceOf(LocalStubPlatform);
    expect(createPlatform()).toBeInstanceOf(LocalStubPlatform);
    expect(platform).toBeInstanceOf(LocalStubPlatform);
  });
});
