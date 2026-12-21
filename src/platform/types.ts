export type PlatformKind = 'local' | 'yandex';

export interface FullscreenAdResult {
  shown: boolean;
}

export type RewardedAdOutcome = 'rewarded' | 'closed' | 'error' | 'unavailable';

export interface RewardedAdResult {
  rewarded: boolean;
  outcome: RewardedAdOutcome;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  isPlayer: boolean;
  avatarUrl?: string;
}

export interface LeaderboardResult {
  entries: LeaderboardEntry[];
  playerRank: number | null;
}

export interface PlatformAdapter {
  readonly kind: PlatformKind;

  init(): Promise<void>;
  ready(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  onPause(handler: () => void): () => void;
  onResume(handler: () => void): () => void;

  isRewardedAvailable(): boolean;
  showFullscreenAdv(): Promise<FullscreenAdResult>;
  showRewardedVideo(): Promise<RewardedAdResult>;

  isLeaderboardSupported(): boolean;
  submitScore(score: number): Promise<boolean>;
  fetchLeaderboard(): Promise<LeaderboardResult | null>;

  getPlayerName(): Promise<string | null>;
}
