import type {
  FullscreenAdResult,
  LeaderboardEntry,
  LeaderboardResult,
  PlatformAdapter,
  PlatformKind,
  RewardedAdResult,
} from './types';
import type {
  LeaderboardEntriesResponse,
  YaGamesLike,
  YsdkLike,
} from './yandexSdk';

export interface YandexPlatformOptions {
  /** Внедрение SDK для тестов. `undefined` — взять `window.YaGames` при init. */
  yaGames?: YaGamesLike | null;
  warn?: (message: string, error?: unknown) => void;
}

const LEADERBOARD_NAME = 'capital';

function defaultWarn(message: string, error?: unknown): void {
  if (error === undefined) {
    console.warn(`[YandexPlatform] ${message}`);
  } else {
    console.warn(`[YandexPlatform] ${message}`, error);
  }
}

function readGlobalYaGames(): YaGamesLike | null {
  const scope = globalThis as { YaGames?: YaGamesLike };
  return scope.YaGames ?? null;
}

/**
 * Боевой адаптер Yandex Games SDK. Все вызовы SDK безопасны:
 * ошибки перехватываются, пишутся только в console.warn и не роняют игру.
 */
export class YandexPlatform implements PlatformAdapter {
  readonly kind: PlatformKind = 'yandex';

  private readonly yaGamesOption: YaGamesLike | null | undefined;
  private readonly warn: (message: string, error?: unknown) => void;
  private ysdk: YsdkLike | null = null;
  private initPromise: Promise<void> | null = null;
  private readyCalled = false;
  private gameplayActive = false;
  private pauseHandlers = new Set<() => void>();
  private resumeHandlers = new Set<() => void>();

  constructor(options: YandexPlatformOptions = {}) {
    this.yaGamesOption = options.yaGames;
    this.warn = options.warn ?? defaultWarn;
  }

  init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.doInit();
    }
    return this.initPromise;
  }

  private async doInit(): Promise<void> {
    const yaGames =
      this.yaGamesOption !== undefined ? this.yaGamesOption : readGlobalYaGames();
    if (!yaGames) {
      this.warn('Yandex Games SDK не найден — платформа недоступна.');
      return;
    }
    try {
      const ysdk = await yaGames.init();
      if (!ysdk) {
        this.warn('Yandex Games SDK вернул пустой объект инициализации.');
        return;
      }
      this.ysdk = ysdk;
      this.subscribeEvents(ysdk);
    } catch (error) {
      this.warn('Не удалось инициализировать Yandex Games SDK.', error);
    }
  }

  private subscribeEvents(ysdk: YsdkLike): void {
    try {
      ysdk.on?.('game_api_pause', this.handleSdkPause);
      ysdk.on?.('game_api_resume', this.handleSdkResume);
    } catch (error) {
      this.warn('Не удалось подписаться на события платформы.', error);
    }
  }

  private handleSdkPause = (): void => {
    this.emit(this.pauseHandlers);
  };

  private handleSdkResume = (): void => {
    this.emit(this.resumeHandlers);
  };

  private emit(handlers: Set<() => void>): void {
    for (const handler of [...handlers]) {
      try {
        handler();
      } catch (error) {
        this.warn('Обработчик события платформы завершился с ошибкой.', error);
      }
    }
  }

  ready(): void {
    if (this.readyCalled || !this.ysdk) return;
    this.readyCalled = true;
    try {
      this.ysdk.features?.LoadingAPI?.ready?.();
    } catch (error) {
      this.warn('Не удалось вызвать LoadingAPI.ready().', error);
    }
  }

  gameplayStart(): void {
    if (!this.ysdk || this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      this.ysdk.features?.GameplayAPI?.start?.();
    } catch (error) {
      this.warn('Не удалось вызвать GameplayAPI.start().', error);
    }
  }

  gameplayStop(): void {
    if (!this.ysdk || !this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      this.ysdk.features?.GameplayAPI?.stop?.();
    } catch (error) {
      this.warn('Не удалось вызвать GameplayAPI.stop().', error);
    }
  }

  onPause(handler: () => void): () => void {
    this.pauseHandlers.add(handler);
    return () => {
      this.pauseHandlers.delete(handler);
    };
  }

  onResume(handler: () => void): () => void {
    this.resumeHandlers.add(handler);
    return () => {
      this.resumeHandlers.delete(handler);
    };
  }

  isRewardedAvailable(): boolean {
    return this.ysdk !== null;
  }

  async showFullscreenAdv(): Promise<FullscreenAdResult> {
    const adv = this.ysdk?.adv;
    if (!adv?.showFullscreenAdv) return { shown: false };
    const showFullscreenAdv = adv.showFullscreenAdv.bind(adv);
    return new Promise<FullscreenAdResult>((resolve) => {
      let settled = false;
      const finish = (result: FullscreenAdResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      try {
        showFullscreenAdv({
          callbacks: {
            onClose: (wasShown?: boolean) => finish({ shown: Boolean(wasShown) }),
            onError: (error: unknown) => {
              this.warn('Ошибка показа полноэкранной рекламы.', error);
              finish({ shown: false });
            },
          },
        });
      } catch (error) {
        this.warn('Не удалось вызвать полноэкранную рекламу.', error);
        finish({ shown: false });
      }
    });
  }

  async showRewardedVideo(): Promise<RewardedAdResult> {
    const adv = this.ysdk?.adv;
    if (!adv?.showRewardedVideo) {
      return { rewarded: false, outcome: 'unavailable' };
    }
    const showRewardedVideo = adv.showRewardedVideo.bind(adv);
    return new Promise<RewardedAdResult>((resolve) => {
      let settled = false;
      let rewarded = false;
      const finish = (result: RewardedAdResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      try {
        showRewardedVideo({
          callbacks: {
            onRewarded: () => {
              rewarded = true;
            },
            onClose: () => {
              finish(
                rewarded
                  ? { rewarded: true, outcome: 'rewarded' }
                  : { rewarded: false, outcome: 'closed' },
              );
            },
            onError: (error: unknown) => {
              this.warn('Ошибка показа рекламы с наградой.', error);
              finish({ rewarded: false, outcome: 'error' });
            },
          },
        });
      } catch (error) {
        this.warn('Не удалось вызвать рекламу с наградой.', error);
        finish({ rewarded: false, outcome: 'error' });
      }
    });
  }

  isLeaderboardSupported(): boolean {
    return this.ysdk !== null;
  }

  private async isMethodAvailable(name: string): Promise<boolean> {
    const isAvailableMethod = this.ysdk?.isAvailableMethod;
    if (!isAvailableMethod) return false;
    try {
      return Boolean(await isAvailableMethod.call(this.ysdk, name));
    } catch (error) {
      this.warn(`Не удалось проверить доступность метода ${name}.`, error);
      return false;
    }
  }

  async submitScore(score: number): Promise<boolean> {
    const leaderboards = this.ysdk?.leaderboards;
    if (!leaderboards?.setScore) return false;
    try {
      const available = await this.isMethodAvailable('leaderboards.setScore');
      if (!available) return false;
      const numeric = Number.isFinite(score) ? score : 0;
      const value = Math.max(0, Math.round(numeric));
      await leaderboards.setScore.call(leaderboards, LEADERBOARD_NAME, value);
      return true;
    } catch (error) {
      this.warn('Не удалось отправить результат в лидерборд.', error);
      return false;
    }
  }

  async fetchLeaderboard(): Promise<LeaderboardResult | null> {
    const leaderboards = this.ysdk?.leaderboards;
    if (!leaderboards?.getEntries) return null;
    try {
      const available = await this.isMethodAvailable('leaderboards.getEntries');
      if (!available) return null;
      const response: LeaderboardEntriesResponse = await leaderboards.getEntries.call(
        leaderboards,
        LEADERBOARD_NAME,
        { quantityTop: 10, includeUser: true, quantityAround: 3 },
      );
      if (!response || !Array.isArray(response.entries)) return null;
      const userRank =
        typeof response.userRank === 'number' && response.userRank > 0
          ? response.userRank
          : null;
      const entries: LeaderboardEntry[] = response.entries.map((entry) => {
        const rank = typeof entry.rank === 'number' ? entry.rank : 0;
        const scoreValue = typeof entry.score === 'number' ? entry.score : 0;
        const player = entry.player ?? {};
        const rawName = typeof player.publicName === 'string' ? player.publicName.trim() : '';
        let avatarUrl: string | undefined;
        try {
          avatarUrl = player.getAvatarSrc?.('small') || undefined;
        } catch {
          avatarUrl = undefined;
        }
        const mapped: LeaderboardEntry = {
          rank,
          name: rawName || 'Игрок',
          score: scoreValue,
          isPlayer: userRank !== null && rank === userRank,
        };
        if (avatarUrl) mapped.avatarUrl = avatarUrl;
        return mapped;
      });
      return { entries, playerRank: userRank };
    } catch (error) {
      this.warn('Не удалось получить таблицу лидеров.', error);
      return null;
    }
  }

  async getPlayerName(): Promise<string | null> {
    const getPlayer = this.ysdk?.getPlayer;
    if (!getPlayer) return null;
    try {
      const player = await getPlayer.call(this.ysdk, { scopes: false });
      const name = await player?.getName?.();
      if (typeof name !== 'string') return null;
      const trimmed = name.trim();
      return trimmed ? trimmed : null;
    } catch (error) {
      this.warn('Не удалось получить имя игрока.', error);
      return null;
    }
  }
}
