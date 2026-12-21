import type {
  LeaderboardResult,
  PlatformAdapter,
  PlatformKind,
} from '../platform/types';

export const LEADERBOARD_CACHE_TTL_MS = 60_000;

interface CacheEntry {
  result: LeaderboardResult | null;
  at: number;
}

const cache = new Map<PlatformKind, CacheEntry>();

/**
 * Возвращает свежий кэш или `undefined`, если кэша нет либо он устарел.
 * `null` — закэшированный результат «онлайн-данных нет».
 */
export function getCachedLeaderboard(
  kind: PlatformKind,
  now: number = Date.now(),
): LeaderboardResult | null | undefined {
  const entry = cache.get(kind);
  if (!entry) return undefined;
  if (now - entry.at >= LEADERBOARD_CACHE_TTL_MS) {
    cache.delete(kind);
    return undefined;
  }
  return entry.result;
}

export function setCachedLeaderboard(
  kind: PlatformKind,
  result: LeaderboardResult | null,
  now: number = Date.now(),
): void {
  cache.set(kind, { result, at: now });
}

export function invalidateLeaderboardCache(kind?: PlatformKind): void {
  if (kind) {
    cache.delete(kind);
  } else {
    cache.clear();
  }
}

export async function loadLeaderboard(
  adapter: PlatformAdapter,
  now: number = Date.now(),
): Promise<LeaderboardResult | null> {
  const cached = getCachedLeaderboard(adapter.kind, now);
  if (cached !== undefined) return cached;
  if (!adapter.isLeaderboardSupported()) return null;
  let result: LeaderboardResult | null;
  try {
    result = await adapter.fetchLeaderboard();
  } catch {
    result = null;
  }
  setCachedLeaderboard(adapter.kind, result, now);
  return result;
}
