import type { PlayerState } from '../data/types';

export interface FullscreenAdHistory {
  lastShownCycle: number | null;
  lastShownAt: number | null;
}

export const FULLSCREEN_MIN_CYCLE = 3;
export const FULLSCREEN_CYCLE_INTERVAL = 3;
export const FULLSCREEN_COOLDOWN_MS = 120_000;
export const AD_HISTORY_KEY = 'valley-of-tycoons-ads';

export function emptyAdHistory(): FullscreenAdHistory {
  return { lastShownCycle: null, lastShownAt: null };
}

export function shouldShowFullscreenAd(
  history: FullscreenAdHistory,
  ctx: { summaryCycle: number; final: boolean; now: number },
): boolean {
  if (ctx.final) return false;
  if (ctx.summaryCycle < FULLSCREEN_MIN_CYCLE) return false;
  if (
    history.lastShownCycle !== null &&
    ctx.summaryCycle - history.lastShownCycle < FULLSCREEN_CYCLE_INTERVAL
  ) {
    return false;
  }
  if (
    history.lastShownAt !== null &&
    ctx.now - history.lastShownAt < FULLSCREEN_COOLDOWN_MS
  ) {
    return false;
  }
  return true;
}

export function recordFullscreenShown(
  history: FullscreenAdHistory,
  summaryCycle: number,
  now: number,
): FullscreenAdHistory {
  return {
    lastShownCycle: summaryCycle,
    lastShownAt: now,
  };
}

export function canClaimRewardedAd(
  player: Pick<PlayerState, 'rewardedAdCycle'>,
  cycle: number,
): boolean {
  return player.rewardedAdCycle !== cycle;
}

export function applyRewardedAp(player: PlayerState, cycle: number): PlayerState {
  if (!canClaimRewardedAd(player, cycle)) return player;
  return {
    ...player,
    ap: player.ap + 1,
    rewardedAdCycle: cycle,
  };
}

export function readAdHistory(): FullscreenAdHistory {
  if (typeof localStorage === 'undefined') return emptyAdHistory();
  try {
    const raw = localStorage.getItem(AD_HISTORY_KEY);
    if (!raw) return emptyAdHistory();
    const parsed = JSON.parse(raw) as Partial<FullscreenAdHistory> | null;
    if (!parsed || typeof parsed !== 'object') return emptyAdHistory();
    const cycle =
      typeof parsed.lastShownCycle === 'number' &&
      Number.isFinite(parsed.lastShownCycle)
        ? Math.round(parsed.lastShownCycle)
        : null;
    const at =
      typeof parsed.lastShownAt === 'number' && Number.isFinite(parsed.lastShownAt)
        ? parsed.lastShownAt
        : null;
    return { lastShownCycle: cycle, lastShownAt: at };
  } catch {
    return emptyAdHistory();
  }
}

export function saveAdHistory(history: FullscreenAdHistory): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(AD_HISTORY_KEY, JSON.stringify(history));
  } catch {
    // История рекламы не критична для игры.
  }
}

export function resetAdHistory(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(AD_HISTORY_KEY);
  } catch {
    // Хранилище недоступно.
  }
}
