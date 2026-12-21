/**
 * Минимальные локальные типы подмножества Yandex Games SDK,
 * которое использует игра. Внешний пакет SDK не подключается.
 */

export interface YandexPlayerLike {
  getName?(): Promise<string>;
  getMode?(): Promise<string>;
}

export interface YandexLeaderboardPlayerLike {
  publicName?: string;
  uniqueID?: string;
  getAvatarSrc?(size?: 'small' | 'medium' | 'large'): string;
}

export interface YandexLeaderboardEntryLike {
  rank: number;
  score: number;
  extraData?: string;
  player?: YandexLeaderboardPlayerLike;
}

export interface LeaderboardEntriesResponse {
  userRank?: number;
  entries: YandexLeaderboardEntryLike[];
}

export interface YandexLeaderboardOptions {
  quantityTop?: number;
  includeUser?: boolean;
  quantityAround?: number;
}

export interface YandexLeaderboardsLike {
  setScore(name: string, score: number, extraData?: string): Promise<unknown>;
  getEntries(
    name: string,
    options?: YandexLeaderboardOptions,
  ): Promise<LeaderboardEntriesResponse>;
}

export interface YandexAdvCallbacks {
  onOpen?: () => void;
  onClose?: (wasShown?: boolean) => void;
  onError?: (error: unknown) => void;
  onRewarded?: () => void;
}

export interface YandexAdvLike {
  showFullscreenAdv(options: { callbacks?: YandexAdvCallbacks }): void;
  showRewardedVideo(options: { callbacks?: YandexAdvCallbacks }): void;
}

export interface YandexFeaturesLike {
  LoadingAPI?: { ready?: () => void };
  GameplayAPI?: { start?: () => void; stop?: () => void };
}

export interface YsdkLike {
  on?(event: string, handler: (...args: unknown[]) => void): void;
  off?(event: string, handler: (...args: unknown[]) => void): void;
  features?: YandexFeaturesLike;
  adv?: Partial<YandexAdvLike>;
  leaderboards?: Partial<YandexLeaderboardsLike>;
  isAvailableMethod?(method: string): Promise<boolean> | boolean;
  getPlayer?(options?: { scopes?: boolean; signed?: boolean }): Promise<YandexPlayerLike>;
}

export interface YaGamesLike {
  init(options?: Record<string, unknown>): Promise<YsdkLike>;
}
