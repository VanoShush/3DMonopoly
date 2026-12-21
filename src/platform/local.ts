import type {
  FullscreenAdResult,
  LeaderboardResult,
  PlatformAdapter,
  PlatformKind,
  RewardedAdResult,
} from './types';

export interface PlatformCall {
  method: string;
  at: number;
  args?: unknown;
}

/**
 * Локальная заглушка платформы для dev, e2e и itch.io:
 * реклама и rewarded эмулируются, лидерборд недоступен (UI показывает офлайн-рейтинг).
 */
export class LocalStubPlatform implements PlatformAdapter {
  readonly kind: PlatformKind = 'local';

  private calls: PlatformCall[] = [];
  private pauseHandlers = new Set<() => void>();
  private resumeHandlers = new Set<() => void>();

  private record(method: string, args?: unknown): void {
    const call: PlatformCall = { method, at: Date.now() };
    if (args !== undefined) call.args = args;
    this.calls.push(call);
  }

  getCalls(): PlatformCall[] {
    return this.calls.map((call) => ({ ...call }));
  }

  clearCalls(): void {
    this.calls = [];
  }

  async init(): Promise<void> {
    this.record('init');
  }

  ready(): void {
    this.record('ready');
  }

  gameplayStart(): void {
    this.record('gameplayStart');
  }

  gameplayStop(): void {
    this.record('gameplayStop');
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

  simulatePause(): void {
    this.record('simulatePause');
    for (const handler of [...this.pauseHandlers]) handler();
  }

  simulateResume(): void {
    this.record('simulateResume');
    for (const handler of [...this.resumeHandlers]) handler();
  }

  isRewardedAvailable(): boolean {
    return true;
  }

  async showFullscreenAdv(): Promise<FullscreenAdResult> {
    this.record('showFullscreenAdv');
    return { shown: true };
  }

  async showRewardedVideo(): Promise<RewardedAdResult> {
    this.record('showRewardedVideo');
    return { rewarded: true, outcome: 'rewarded' };
  }

  isLeaderboardSupported(): boolean {
    return false;
  }

  async submitScore(score: number): Promise<boolean> {
    this.record('submitScore', score);
    return true;
  }

  async fetchLeaderboard(): Promise<LeaderboardResult | null> {
    this.record('fetchLeaderboard');
    return null;
  }

  async getPlayerName(): Promise<string | null> {
    this.record('getPlayerName');
    return null;
  }
}
